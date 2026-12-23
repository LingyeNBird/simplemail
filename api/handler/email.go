package handler

import (
	"net/http"
	"strconv"

	"tempmail/middleware"
	"tempmail/model"
	"tempmail/store"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type EmailHandler struct {
	store *store.Store
}

func NewEmailHandler(s *store.Store) *EmailHandler {
	return &EmailHandler{store: s}
}

func (h *EmailHandler) verifyMailboxAccess(c *gin.Context, mailboxID uuid.UUID) bool {
	account := middleware.GetAccount(c)
	keyMeta := middleware.GetAPIKeyMeta(c)

	mb, err := h.store.GetMailbox(c.Request.Context(), mailboxID, account.ID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "mailbox not found"})
		return false
	}
	if keyMeta != nil && len(keyMeta.AllowedDomainIDs) > 0 {
		allowed, err := h.store.ResolveEffectiveDomainSet(c.Request.Context(), account, keyMeta)
		if err != nil || (allowed != nil && !allowed[mb.DomainID]) {
			c.JSON(http.StatusNotFound, gin.H{"error": "mailbox not found"})
			return false
		}
	}
	return true
}

// GET /api/mailboxes/:id/emails - 列出邮件
func (h *EmailHandler) List(c *gin.Context) {
	mailboxID, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid mailbox id"})
		return
	}
	if !h.verifyMailboxAccess(c, mailboxID) {
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("size", "20"))
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 100 {
		size = 20
	}

	emails, total, err := h.store.ListEmails(c.Request.Context(), mailboxID, page, size)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":  emails,
		"total": total,
		"page":  page,
		"size":  size,
	})
}

// GET /api/mailboxes/:id/emails/:email_id - 读取邮件内容
func (h *EmailHandler) Get(c *gin.Context) {
	mailboxID, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid mailbox id"})
		return
	}
	if !h.verifyMailboxAccess(c, mailboxID) {
		return
	}

	emailID, err := parseUUID(c.Param("email_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid email id"})
		return
	}

	email, err := h.store.GetEmail(c.Request.Context(), emailID, mailboxID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "email not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"email": email})
}

// DELETE /api/mailboxes/:id/emails/:email_id - 删除邮件
func (h *EmailHandler) Delete(c *gin.Context) {
	mailboxID, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid mailbox id"})
		return
	}
	if !h.verifyMailboxAccess(c, mailboxID) {
		return
	}

	emailID, err := parseUUID(c.Param("email_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid email id"})
		return
	}

	if err := h.store.DeleteEmail(c.Request.Context(), emailID, mailboxID); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "email not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "email deleted"})
}

// PUT /api/mailboxes/:id/emails/:email_id/star - 收藏 / 取消收藏邮件（同步写入独立收藏表，邮箱删除后不丢失）
func (h *EmailHandler) ToggleStar(c *gin.Context) {
	account := middleware.GetAccount(c)
	mailboxID, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid mailbox id"})
		return
	}
	if !h.verifyMailboxAccess(c, mailboxID) {
		return
	}

	emailID, err := parseUUID(c.Param("email_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid email id"})
		return
	}

	var req model.ToggleEmailStarReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid star payload"})
		return
	}

	updated, err := h.store.ToggleEmailStar(c.Request.Context(), emailID, mailboxID, req.Starred)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "email not found"})
		return
	}

	if req.Starred {
		if mb, err := h.store.GetMailbox(c.Request.Context(), mailboxID, account.ID); err == nil {
			_ = h.store.UpsertStarredFromEmail(c.Request.Context(), account.ID, mb, updated)
		}
	} else {
		_ = h.store.DeleteStarredByID(c.Request.Context(), account.ID, emailID)
	}

	c.JSON(http.StatusOK, gin.H{"email": updated})
}
