package middleware

import (
	"errors"
	"net/http"
	"strings"

	"tempmail/model"
	"tempmail/store"

	"github.com/gin-gonic/gin"
)

const (
	AccountKey       = "account"
	APIKeyContextKey = "api_key_meta"
)

// Auth API Key 认证中间件（支持多密钥、过期检查、冻结拦截与只读作用域校验）
func Auth(s *store.Store) gin.HandlerFunc {
	return func(c *gin.Context) {
		apiKey := c.GetHeader("Authorization")
		if apiKey == "" {
			apiKey = c.Query("api_key")
		}

		apiKey = strings.TrimPrefix(apiKey, "Bearer ")
		apiKey = strings.TrimSpace(apiKey)

		if apiKey == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "missing api_key: use Authorization header or ?api_key= query param",
			})
			return
		}

		account, keyMeta, err := s.AuthenticateAPIKey(c.Request.Context(), apiKey)
		if err != nil {
			switch {
			case errors.Is(err, store.ErrAccountFrozen):
				c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "该账号已被冻结，请联系管理员"})
			case errors.Is(err, store.ErrAccountExpired):
				c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "该账号已过有效期"})
			case errors.Is(err, store.ErrKeyExpired):
				c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "该 API Key 已过期"})
			default:
				c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid api_key"})
			}
			return
		}

		// Read-only key blocks all mutating API requests
		if keyMeta != nil && keyMeta.Scope == "read_only" {
			method := c.Request.Method
			if method != http.MethodGet && method != http.MethodHead && method != http.MethodOptions {
				c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
					"error": "当前 API Key 仅限只读访问，无法执行写入或删除操作",
				})
				return
			}
		}

		c.Set(AccountKey, account)
		c.Set(APIKeyContextKey, keyMeta)
		c.Next()
	}
}

// AdminOnly 管理员权限中间件
func AdminOnly() gin.HandlerFunc {
	return func(c *gin.Context) {
		account := GetAccount(c)
		if account == nil || !account.IsAdmin {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
				"error": "admin access required",
			})
			return
		}
		c.Next()
	}
}

func GetAccount(c *gin.Context) *model.Account {
	val, exists := c.Get(AccountKey)
	if !exists {
		return nil
	}
	a, ok := val.(*model.Account)
	if !ok {
		return nil
	}
	return a
}

func GetAPIKeyMeta(c *gin.Context) *model.APIKey {
	val, exists := c.Get(APIKeyContextKey)
	if !exists {
		return nil
	}
	k, ok := val.(*model.APIKey)
	if !ok {
		return nil
	}
	return k
}
