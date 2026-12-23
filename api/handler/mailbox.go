package handler

import (
	"database/sql"
	"fmt"
	"math/rand"
	"net/http"
	"strconv"
	"strings"
	"time"

	"tempmail/middleware"
	"tempmail/model"
	"tempmail/store"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type MailboxHandler struct {
	store *store.Store
}

func NewMailboxHandler(s *store.Store) *MailboxHandler {
	return &MailboxHandler{store: s}
}

func (h *MailboxHandler) ensureMailboxInKeyScope(c *gin.Context, mailboxID uuid.UUID, account *model.Account, keyMeta *model.APIKey) (*model.Mailbox, bool) {
	mb, err := h.store.GetMailbox(c.Request.Context(), mailboxID, account.ID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "mailbox not found"})
		return nil, false
	}
	if keyMeta != nil && len(keyMeta.AllowedDomainIDs) > 0 {
		allowed, err := h.store.ResolveEffectiveDomainSet(c.Request.Context(), account, keyMeta)
		if err != nil || (allowed != nil && !allowed[mb.DomainID]) {
			c.JSON(http.StatusNotFound, gin.H{"error": "mailbox not found"})
			return nil, false
		}
	}
	return mb, true
}

// POST /api/mailboxes - 创建临时邮箱（校验配额上限 + 账号/Key 域名访问权限）
func (h *MailboxHandler) Create(c *gin.Context) {
	account := middleware.GetAccount(c)
	keyMeta := middleware.GetAPIKeyMeta(c)

	// Quota enforcement for non-admin accounts
	if !account.IsAdmin && account.MaxActiveMailboxes != nil {
		limit := *account.MaxActiveMailboxes
		if limit == 0 {
			c.JSON(http.StatusForbidden, gin.H{"error": "该账号不允许自行新建邮箱，请使用管理员分配的邮箱"})
			return
		}
		activeCount, _, err := h.store.CountAccountMailboxUsage(c.Request.Context(), account.ID)
		if err == nil && activeCount >= limit {
			c.JSON(http.StatusForbidden, gin.H{"error": fmt.Sprintf("已达到活跃邮箱数量上限（%d/%d）", activeCount, limit)})
			return
		}
	}

	var req struct {
		Address string `json:"address"`
		Domain  string `json:"domain"`
		Remark  string `json:"remark"`
	}
	_ = c.ShouldBindJSON(&req)

	customAddress := strings.ToLower(strings.TrimSpace(req.Address))
	isRandomAddress := customAddress == ""

	ttlMinutes := 30
	if ttlStr, err := h.store.GetSetting(c.Request.Context(), "mailbox_ttl_minutes"); err == nil {
		if n, err := strconv.Atoi(ttlStr); err == nil && n > 0 {
			ttlMinutes = n
		}
	}

	// Resolve effective domain set for (account, key)
	allowedSet, err := h.store.ResolveEffectiveDomainSet(c.Request.Context(), account, keyMeta)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var domainRecord *model.Domain
	if d := strings.TrimSpace(strings.ToLower(req.Domain)); d != "" {
		found, err := h.store.GetDomainByName(c.Request.Context(), d)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "域名不存在或未激活：" + d})
			return
		}
		if allowedSet != nil && !allowedSet[found.ID] {
			c.JSON(http.StatusForbidden, gin.H{"error": "无权使用该域名创建邮箱"})
			return
		}
		domainRecord = found
	} else {
		if allowedSet == nil {
			found, err := h.store.GetRandomActiveDomain(c.Request.Context())
			if err != nil {
				c.JSON(http.StatusServiceUnavailable, gin.H{"error": "当前暂无可用的激活域名"})
				return
			}
			domainRecord = found
		} else {
			activeDomains, err := h.store.GetActiveDomains(c.Request.Context())
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
			var candidates []model.Domain
			for _, dom := range activeDomains {
				if allowedSet[dom.ID] {
					candidates = append(candidates, dom)
				}
			}
			if len(candidates) == 0 {
				c.JSON(http.StatusServiceUnavailable, gin.H{"error": "当前账号/密钥暂无可用的激活域名"})
				return
			}
			picked := candidates[rand.Intn(len(candidates))]
			domainRecord = &picked
		}
	}

	remark := strings.TrimSpace(req.Remark)
	if len([]rune(remark)) > 64 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "备注最多 64 个字符"})
		return
	}

	maxAttempts := 1
	if isRandomAddress {
		maxAttempts = 5
	}

	var mailbox *model.Mailbox
	var fullAddress string
	for attempt := 0; attempt < maxAttempts; attempt++ {
		address := customAddress
		if isRandomAddress {
			address = strings.ToLower(store.GenerateRandomAddress())
		}
		fullAddress = fmt.Sprintf("%s@%s", address, domainRecord.Domain)

		mailbox, err = h.store.CreateMailbox(c.Request.Context(), account.ID, address, domainRecord.ID, fullAddress, ttlMinutes, remark)
		if err == nil {
			break
		}
		if strings.Contains(strings.ToLower(err.Error()), "duplicate") || strings.Contains(strings.ToLower(err.Error()), "unique") {
			if isRandomAddress && attempt < maxAttempts-1 {
				continue
			}
			if isRandomAddress {
				c.JSON(http.StatusConflict, gin.H{"error": "随机生成的邮箱地址恰好冲突，请重新点击生成"})
			} else {
				c.JSON(http.StatusConflict, gin.H{"error": fmt.Sprintf("邮箱地址 %s 已被占用，请更换其他前缀或切换域名", fullAddress)})
			}
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"mailbox": mailbox})
}

// GET /api/mailboxes - 列出当前账号/Key 可见的邮箱
func (h *MailboxHandler) List(c *gin.Context) {
	account := middleware.GetAccount(c)
	keyMeta := middleware.GetAPIKeyMeta(c)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("size", "20"))
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 100 {
		size = 20
	}

	var allowedSet map[int]bool
	if keyMeta != nil && len(keyMeta.AllowedDomainIDs) > 0 {
		var err error
		allowedSet, err = h.store.ResolveEffectiveDomainSet(c.Request.Context(), account, keyMeta)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}

	mailboxes, total, err := h.store.ListMailboxesFiltered(c.Request.Context(), account.ID, allowedSet, page, size)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":  mailboxes,
		"total": total,
		"page":  page,
		"size":  size,
	})
}

// DELETE /api/mailboxes/:id - 删除邮箱
func (h *MailboxHandler) Delete(c *gin.Context) {
	account := middleware.GetAccount(c)
	keyMeta := middleware.GetAPIKeyMeta(c)
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid mailbox id"})
		return
	}

	if _, ok := h.ensureMailboxInKeyScope(c, id, account, keyMeta); !ok {
		return
	}

	if err := h.store.DeleteMailbox(c.Request.Context(), id, account.ID); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "mailbox not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "mailbox deleted"})
}

// PUT /api/mailboxes/:id/renew - 续期已过期邮箱
func (h *MailboxHandler) Renew(c *gin.Context) {
	account := middleware.GetAccount(c)
	keyMeta := middleware.GetAPIKeyMeta(c)
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid mailbox id"})
		return
	}

	var req model.RenewMailboxReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid renew payload"})
		return
	}
	if req.Minutes <= 0 || req.Minutes > 24*60 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "minutes must be between 1 and 1440"})
		return
	}

	mailbox, ok := h.ensureMailboxInKeyScope(c, id, account, keyMeta)
	if !ok {
		return
	}
	if mailbox.ExpiresAt.After(time.Now().UTC()) {
		c.JSON(http.StatusConflict, gin.H{"error": "mailbox is not expired yet"})
		return
	}

	renewed, err := h.store.RenewMailbox(c.Request.Context(), id, account.ID, req.Minutes)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, model.RenewMailboxResp{Mailbox: *renewed})
}

// PUT /api/mailboxes/:id/remark - 更新邮箱备注
func (h *MailboxHandler) UpdateRemark(c *gin.Context) {
	account := middleware.GetAccount(c)
	keyMeta := middleware.GetAPIKeyMeta(c)
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid mailbox id"})
		return
	}

	if _, ok := h.ensureMailboxInKeyScope(c, id, account, keyMeta); !ok {
		return
	}

	var req model.UpdateMailboxRemarkReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid remark payload"})
		return
	}

	remark := strings.TrimSpace(req.Remark)
	if len([]rune(remark)) > 64 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "remark must be at most 64 characters"})
		return
	}

	updated, err := h.store.UpdateMailboxRemark(c.Request.Context(), id, account.ID, remark)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "mailbox not found"})
		return
	}

	c.JSON(http.StatusOK, model.UpdateMailboxRemarkResp{Mailbox: *updated})
}

// PUT /api/mailboxes/:id/pin - 切换邮箱永久标记（校验固定配额上限）
func (h *MailboxHandler) Pin(c *gin.Context) {
	account := middleware.GetAccount(c)
	keyMeta := middleware.GetAPIKeyMeta(c)
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid mailbox id"})
		return
	}

	currentMb, ok := h.ensureMailboxInKeyScope(c, id, account, keyMeta)
	if !ok {
		return
	}

	var req struct {
		Pinned bool `json:"pinned"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid pin payload"})
		return
	}

	if req.Pinned && !currentMb.IsPinned && !account.IsAdmin && account.MaxPinnedMailboxes != nil {
		limit := *account.MaxPinnedMailboxes
		if limit == 0 {
			c.JSON(http.StatusForbidden, gin.H{"error": "该账号不允许永久固定邮箱"})
			return
		}
		_, pinnedCount, err := h.store.CountAccountMailboxUsage(c.Request.Context(), account.ID)
		if err == nil && pinnedCount >= limit {
			c.JSON(http.StatusForbidden, gin.H{"error": fmt.Sprintf("已达到永久固定邮箱上限（%d/%d）", pinnedCount, limit)})
			return
		}
	}

	ttlMinutes := 30
	if ttlStr, err := h.store.GetSetting(c.Request.Context(), "mailbox_ttl_minutes"); err == nil {
		if n, err := strconv.Atoi(ttlStr); err == nil && n > 0 {
			ttlMinutes = n
		}
	}

	mailbox, err := h.store.SetMailboxPinned(c.Request.Context(), id, account.ID, req.Pinned, ttlMinutes)
	if err != nil {
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "mailbox not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"mailbox": mailbox})
}
