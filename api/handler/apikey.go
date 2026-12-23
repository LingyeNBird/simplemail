package handler

import (
	"database/sql"
	"net/http"

	"tempmail/middleware"
	"tempmail/model"
	"tempmail/store"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type APIKeyHandler struct {
	store *store.Store
}

func NewAPIKeyHandler(s *store.Store) *APIKeyHandler {
	return &APIKeyHandler{store: s}
}

// GET /api/keys - 列出当前账号的所有 API Key
func (h *APIKeyHandler) ListMine(c *gin.Context) {
	account := middleware.GetAccount(c)
	h.listForAccount(c, account.ID)
}

// POST /api/keys - 为当前账号创建新 API Key
func (h *APIKeyHandler) CreateMine(c *gin.Context) {
	account := middleware.GetAccount(c)
	h.createForAccount(c, account)
}

// DELETE /api/keys/:key_id - 吊销当前账号的某把 API Key
func (h *APIKeyHandler) DeleteMine(c *gin.Context) {
	account := middleware.GetAccount(c)
	h.deleteForAccount(c, account.ID, c.Param("key_id"))
}

// GET /api/admin/accounts/:id/keys - 管理员列出某账号的 API Key
func (h *APIKeyHandler) AdminList(c *gin.Context) {
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid account id"})
		return
	}
	h.listForAccount(c, id)
}

// POST /api/admin/accounts/:id/keys - 管理员为某账号创建 API Key
func (h *APIKeyHandler) AdminCreate(c *gin.Context) {
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid account id"})
		return
	}
	acct, err := h.store.GetAccountByID(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "account not found"})
		return
	}
	h.createForAccount(c, acct)
}

// DELETE /api/admin/accounts/:id/keys/:key_id - 管理员吊销某账号的 API Key
func (h *APIKeyHandler) AdminDelete(c *gin.Context) {
	id, err := parseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid account id"})
		return
	}
	h.deleteForAccount(c, id, c.Param("key_id"))
}

func (h *APIKeyHandler) listForAccount(c *gin.Context, accountID uuid.UUID) {
	keys, err := h.store.ListAPIKeys(c.Request.Context(), accountID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": keys})
}

func (h *APIKeyHandler) createForAccount(c *gin.Context, target *model.Account) {
	var req model.CreateAPIKeyReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Validate allowed_domain_ids is a subset of target account's allowed domains (non-admin)
	if len(req.AllowedDomainIDs) > 0 && !target.IsAdmin {
		acctSet, err := h.store.ResolveEffectiveDomainSet(c.Request.Context(), target, nil)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		if acctSet != nil {
			for _, did := range req.AllowedDomainIDs {
				if !acctSet[did] {
					c.JSON(http.StatusForbidden, gin.H{"error": "Key 限定的域名超出该账号的可用域名范围"})
					return
				}
			}
		}
	}

	key, err := h.store.CreateAPIKey(c.Request.Context(), target.ID, req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"key": key})
}

func (h *APIKeyHandler) deleteForAccount(c *gin.Context, accountID uuid.UUID, rawKeyID string) {
	keyID, err := parseUUID(rawKeyID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid key id"})
		return
	}
	if err := h.store.DeleteAPIKey(c.Request.Context(), accountID, keyID); err != nil {
		if err == sql.ErrNoRows {
			c.JSON(http.StatusNotFound, gin.H{"error": "api key not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "api key revoked"})
}
