package middleware

import (
	"fmt"
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

type rateLimitEntry struct {
	count   int64
	resetAt time.Time
}

type InMemoryRateLimiter struct {
	mu      sync.Mutex
	entries map[string]*rateLimitEntry
	limit   int64
	window  time.Duration
}

func NewInMemoryRateLimiter(limit int, windowSeconds int) *InMemoryRateLimiter {
	rl := &InMemoryRateLimiter{
		entries: make(map[string]*rateLimitEntry),
		limit:   int64(limit),
		window:  time.Duration(windowSeconds) * time.Second,
	}
	go func() {
		ticker := time.NewTicker(5 * time.Minute)
		defer ticker.Stop()
		for range ticker.C {
			rl.cleanup()
		}
	}()
	return rl
}

// AllowWithLimit checks rate limit using a caller-specified limit (<=0 falls back to global default).
func (rl *InMemoryRateLimiter) AllowWithLimit(key string, customLimit int64) (allowed bool, effectiveLimit int64, remaining int64, resetAt time.Time) {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	effectiveLimit = rl.limit
	if customLimit > 0 {
		effectiveLimit = customLimit
	}

	now := time.Now()
	entry, exists := rl.entries[key]
	if !exists || now.After(entry.resetAt) {
		rl.entries[key] = &rateLimitEntry{
			count:   1,
			resetAt: now.Add(rl.window),
		}
		rem := effectiveLimit - 1
		if rem < 0 {
			rem = 0
		}
		return true, effectiveLimit, rem, now.Add(rl.window)
	}

	entry.count++
	remaining = effectiveLimit - entry.count
	if remaining < 0 {
		remaining = 0
	}
	return entry.count <= effectiveLimit, effectiveLimit, remaining, entry.resetAt
}

func (rl *InMemoryRateLimiter) cleanup() {
	rl.mu.Lock()
	defer rl.mu.Unlock()
	now := time.Now()
	for key, entry := range rl.entries {
		if now.After(entry.resetAt) {
			delete(rl.entries, key)
		}
	}
}

// RateLimit enforces per-account rate limits (falling back to global limit when unset).
func RateLimit(rl *InMemoryRateLimiter) gin.HandlerFunc {
	return func(c *gin.Context) {
		var customLimit int64
		key := ""

		if acct := GetAccount(c); acct != nil {
			key = "acct:" + acct.ID.String()
			if acct.RateLimit != nil && *acct.RateLimit > 0 {
				customLimit = int64(*acct.RateLimit)
			}
		} else {
			key = c.GetHeader("Authorization")
			if key == "" {
				key = c.Query("api_key")
			}
			if key == "" {
				key = c.ClientIP()
			}
		}

		allowed, limit, remaining, resetAt := rl.AllowWithLimit(key, customLimit)

		c.Header("X-RateLimit-Limit", fmt.Sprintf("%d", limit))
		c.Header("X-RateLimit-Remaining", fmt.Sprintf("%d", remaining))
		c.Header("X-RateLimit-Reset", fmt.Sprintf("%d", resetAt.Unix()))

		if !allowed {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error":       "rate limit exceeded",
				"limit":       limit,
				"retry_after": int(rl.window.Seconds()),
			})
			return
		}

		c.Next()
	}
}
