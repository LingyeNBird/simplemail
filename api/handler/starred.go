package handler

import (
	"net/http"
	"strconv"

	"tempmail/middleware"
	"tempmail/store"

	"github.com/gin-gonic/gin"
)

type StarredHandler struct {
	store *store.Store
}

func NewStarredHandler(s *store.Store) *StarredHandler {
	return &StarredHandler{store: s}
}

func (h *StarredHandler) keyAllowedDomains(c *gin.Context) (map[int]bool, error) {
	account := middleware.GetAccount(c)
	keyMeta := middleware.GetAPIKeyMeta(c)
	if keyMeta == nil || len(keyMeta.AllowedDomainIDs) == 0 {
		return nil, nil
	}
	return h.store.ResolveEffectiveDomainSet(c.Request.Context(), account, keyMeta)
}

// GET /api/starred-emails - 汇总列出当前账号收藏的所有邮件（含原邮箱已删除的归档邮件）
func (h *StarredHandler) List(c *gin.Context) {
	account := middleware.GetAccount(c)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("size", "50"))
	if page < 1 {
		page = 1
	}
	if size < 1 || size > 100 {
		size = 50
	}

	allowedDomains, err := h.keyAllowedDomains(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	items, total, err := h.store.ListStarredEmails(c.Request.Context(), account.ID, account.IsAdmin, allowedDomains, page, size)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":  items,
		"total": total,
		"page":  page,
		"size":  size,
	})
}

// GET /api/starred-emails/:id - 获取单封收藏邮件完整详情
func (h *StarredHandler) Get(c *gin.Context) {
	account := middleware.GetAccount(c)
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid email id"})
		return
	}

	allowedDomains, err := h.keyAllowedDomains(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	mail, err := h.store.GetStarredEmail(c.Request.Context(), account.ID, account.IsAdmin, allowedDomains, id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "starred email not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"email": mail})
}

// DELETE /api/starred-emails/:id - 取消收藏（从收藏汇总移除，并同步取消原邮件星标）
func (h *StarredHandler) Remove(c *gin.Context) {
	account := middleware.GetAccount(c)
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid email id"})
		return
	}

	allowedDomains, err := h.keyAllowedDomains(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if _, err := h.store.GetStarredEmail(c.Request.Context(), account.ID, account.IsAdmin, allowedDomains, id); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "starred email not found"})
		return
	}

	if err := h.store.UnstarEmailByID(c.Request.Context(), account.ID, id); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "starred email not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "unstarred"})
}
