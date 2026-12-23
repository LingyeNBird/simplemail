package handler

import (
	"database/sql"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"tempmail/model"
	"tempmail/store"

	"github.com/gin-gonic/gin"
)

type DomainGroupHandler struct {
	store *store.Store
}

func NewDomainGroupHandler(s *store.Store) *DomainGroupHandler {
	return &DomainGroupHandler{store: s}
}

// GET /api/admin/domain-groups
func (h *DomainGroupHandler) List(c *gin.Context) {
	groups, err := h.store.ListDomainGroups(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": groups})
}

// POST /api/admin/domain-groups
func (h *DomainGroupHandler) Create(c *gin.Context) {
	var req model.CreateDomainGroupReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	group, err := h.store.CreateDomainGroup(c.Request.Context(), req)
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "unique") {
			c.JSON(http.StatusConflict, gin.H{"error": "分组名称已存在"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"group": group})
}

// PUT /api/admin/domain-groups/:id
func (h *DomainGroupHandler) Update(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid group id"})
		return
	}
	var req model.UpdateDomainGroupReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.store.UpdateDomainGroup(c.Request.Context(), id, req); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "domain group not found"})
			return
		}
		if strings.Contains(strings.ToLower(err.Error()), "unique") {
			c.JSON(http.StatusConflict, gin.H{"error": "分组名称已存在"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "domain group updated"})
}

// DELETE /api/admin/domain-groups/:id
func (h *DomainGroupHandler) Delete(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid group id"})
		return
	}
	if err := h.store.DeleteDomainGroup(c.Request.Context(), id); err != nil {
		switch {
		case errors.Is(err, store.ErrDefaultGroupDel):
			c.JSON(http.StatusBadRequest, gin.H{"error": "不能删除内置的默认「公共池」分组"})
		case errors.Is(err, sql.ErrNoRows):
			c.JSON(http.StatusNotFound, gin.H{"error": "domain group not found"})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		}
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "domain group deleted"})
}

// PUT /api/admin/domains/:id/groups
func (h *DomainGroupHandler) SetDomainGroups(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid domain id"})
		return
	}
	var req struct {
		GroupIDs []int `json:"group_ids"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.store.SetDomainGroups(c.Request.Context(), id, req.GroupIDs); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			c.JSON(http.StatusNotFound, gin.H{"error": "domain not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "domain groups updated"})
}
