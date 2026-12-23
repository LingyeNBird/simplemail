package handler

import (
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"tempmail/middleware"
	"tempmail/model"
	"tempmail/store"

	"github.com/gin-gonic/gin"
)

type AccountHandler struct {
	store *store.Store
}

func NewAccountHandler(s *store.Store) *AccountHandler {
	return &AccountHandler{store: s}
}

// POST /api/admin/accounts - 创建账号（管理员，支持配置角色/备注/域名分组/配额）
func (h *AccountHandler) Create(c *gin.Context) {
	var req model.CreateAccountReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if req.MaxActiveMailboxes != nil && *req.MaxActiveMailboxes < 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "max_active_mailboxes must be >= 0"})
		return
	}
	if req.MaxPinnedMailboxes != nil && *req.MaxPinnedMailboxes < 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "max_pinned_mailboxes must be >= 0"})
		return
	}
	if req.RateLimit != nil && *req.RateLimit <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "rate_limit must be > 0"})
		return
	}

	account, err := h.store.CreateAccountWithOptions(c.Request.Context(), req)
	if err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": "username already exists or db error: " + err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"id":       account.ID,
		"username": account.Username,
		"api_key":  account.APIKey,
		"account":  account,
	})
}

// GET /api/admin/accounts - 列出所有账号（管理员）
func (h *AccountHandler) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("size", "50"))
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 100 {
		size = 50
	}

	accounts, total, err := h.store.ListAccounts(c.Request.Context(), page, size)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":  accounts,
		"total": total,
		"page":  page,
		"size":  size,
	})
}

// PUT /api/admin/accounts/:id - 更新账号信息、角色、冻结状态、域名授权与配额（管理员）
func (h *AccountHandler) Update(c *gin.Context) {
	actor := middleware.GetAccount(c)
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid account id"})
		return
	}

	var req model.UpdateAccountReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Self-lockout protection
	if actor != nil && actor.ID == id {
		if req.IsActive != nil && !*req.IsActive {
			c.JSON(http.StatusBadRequest, gin.H{"error": "不能冻结当前登录的账号"})
			return
		}
		if req.IsAdmin != nil && !*req.IsAdmin {
			c.JSON(http.StatusBadRequest, gin.H{"error": "不能降级当前登录的管理员账号"})
			return
		}
	}

	if req.MaxActiveMailboxes != nil && *req.MaxActiveMailboxes < 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "max_active_mailboxes must be >= 0"})
		return
	}
	if req.MaxPinnedMailboxes != nil && *req.MaxPinnedMailboxes < 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "max_pinned_mailboxes must be >= 0"})
		return
	}
	if req.RateLimit != nil && *req.RateLimit <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "rate_limit must be > 0"})
		return
	}

	updated, err := h.store.UpdateAccount(c.Request.Context(), id, req)
	if err != nil {
		switch {
		case errors.Is(err, store.ErrLastAdmin):
			c.JSON(http.StatusConflict, gin.H{"error": "系统至少需保留 1 个启用状态的管理员"})
		case errors.Is(err, sql.ErrNoRows):
			c.JSON(http.StatusNotFound, gin.H{"error": "account not found"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		}
		return
	}

	c.JSON(http.StatusOK, gin.H{"account": updated})
}

// DELETE /api/admin/accounts/:id - 删除账号（管理员）
func (h *AccountHandler) Delete(c *gin.Context) {
	actor := middleware.GetAccount(c)
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid account id"})
		return
	}

	if actor != nil && actor.ID == id {
		c.JSON(http.StatusBadRequest, gin.H{"error": "不能删除当前登录的账号"})
		return
	}

	target, err := h.store.GetAccountByID(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "account not found"})
		return
	}
	if target.IsAdmin && target.IsActive {
		if cnt, err := h.store.CountActiveAdmins(c.Request.Context()); err == nil && cnt <= 1 {
			c.JSON(http.StatusConflict, gin.H{"error": "系统至少需保留 1 个启用状态的管理员"})
			return
		}
	}

	if err := h.store.DeleteAccount(c.Request.Context(), id); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "account deleted"})
}

// GET /api/admin/accounts/:id/mailboxes - 查看指定账号名下邮箱（管理员）
func (h *AccountHandler) ListMailboxes(c *gin.Context) {
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid account id"})
		return
	}

	mailboxes, total, err := h.store.ListMailboxes(c.Request.Context(), id, 1, 100)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if mailboxes == nil {
		mailboxes = []model.Mailbox{}
	}

	c.JSON(http.StatusOK, gin.H{"data": mailboxes, "total": total})
}

// POST /api/admin/accounts/:id/mailboxes - 管理员为指定账号代建邮箱（不受该账号新建上限约束）
func (h *AccountHandler) CreateMailboxForAccount(c *gin.Context) {
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid account id"})
		return
	}
	if _, err := h.store.GetAccountByID(c.Request.Context(), id); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "account not found"})
		return
	}

	var req struct {
		Address    string `json:"address"`
		Domain     string `json:"domain"`
		Remark     string `json:"remark"`
		IsPinned   bool   `json:"is_pinned"`
		TTLMinutes int    `json:"ttl_minutes"`
	}
	_ = c.ShouldBindJSON(&req)

	customAddress := strings.ToLower(strings.TrimSpace(req.Address))
	isRandomAddress := customAddress == ""

	ttlMinutes := req.TTLMinutes
	if ttlMinutes <= 0 {
		ttlMinutes = 30
		if ttlStr, err := h.store.GetSetting(c.Request.Context(), "mailbox_ttl_minutes"); err == nil {
			if n, err := strconv.Atoi(ttlStr); err == nil && n > 0 {
				ttlMinutes = n
			}
		}
	}

	var domainRecord *model.Domain
	if d := strings.TrimSpace(strings.ToLower(req.Domain)); d != "" {
		found, err := h.store.GetDomainByName(c.Request.Context(), d)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "域名不存在或未激活：" + d})
			return
		}
		domainRecord = found
	} else {
		found, err := h.store.GetRandomActiveDomain(c.Request.Context())
		if err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "当前暂无可用的激活域名"})
			return
		}
		domainRecord = found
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
		mailbox, err = h.store.CreateMailbox(c.Request.Context(), id, address, domainRecord.ID, fullAddress, ttlMinutes, req.Remark)
		if err == nil {
			break
		}
		if strings.Contains(strings.ToLower(err.Error()), "unique") || strings.Contains(strings.ToLower(err.Error()), "duplicate") {
			if isRandomAddress && attempt < maxAttempts-1 {
				continue
			}
			c.JSON(http.StatusConflict, gin.H{"error": fmt.Sprintf("邮箱地址 %s 已被占用，请更换其他前缀或切换域名", fullAddress)})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	if req.IsPinned {
		if pinned, err := h.store.SetMailboxPinned(c.Request.Context(), mailbox.ID, id, true, ttlMinutes); err == nil {
			mailbox = pinned
		}
	}

	c.JSON(http.StatusCreated, gin.H{"mailbox": mailbox})
}

// DELETE /api/admin/accounts/:id/mailboxes/:mailbox_id - 管理员删除指定账号名下邮箱
func (h *AccountHandler) DeleteMailboxForAccount(c *gin.Context) {
	acctID, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid account id"})
		return
	}
	mbID, err := parseUUID(c.Param("mailbox_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid mailbox id"})
		return
	}
	if err := h.store.DeleteMailbox(c.Request.Context(), mbID, acctID); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "mailbox not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "mailbox deleted"})
}

// GET /api/me - 查看当前账号信息（含配额与当前 Key 元数据）
func (h *AccountHandler) Me(c *gin.Context) {
	account := middleware.GetAccount(c)
	keyMeta := middleware.GetAPIKeyMeta(c)

	resp := gin.H{
		"id":                     account.ID,
		"username":               account.Username,
		"remark":                 account.Remark,
		"is_admin":               account.IsAdmin,
		"is_active":              account.IsActive,
		"expires_at":             account.ExpiresAt,
		"max_active_mailboxes":   account.MaxActiveMailboxes,
		"max_pinned_mailboxes":   account.MaxPinnedMailboxes,
		"rate_limit":             account.RateLimit,
		"can_submit_domain":      account.CanSubmitDomain,
		"group_ids":              account.GroupIDs,
		"domain_ids":             account.DomainIDs,
		"active_mailboxes_count": account.ActiveMailboxesCount,
		"pinned_mailboxes_count": account.PinnedMailboxesCount,
		"keys_count":             account.KeysCount,
		"created_at":             account.CreatedAt,
	}
	if keyMeta != nil {
		resp["current_key"] = gin.H{
			"id":                 keyMeta.ID,
			"name":               keyMeta.Name,
			"scope":              keyMeta.Scope,
			"allowed_domain_ids": keyMeta.AllowedDomainIDs,
			"expires_at":         keyMeta.ExpiresAt,
		}
	}
	c.JSON(http.StatusOK, resp)
}
