package model

import (
	"time"

	"github.com/google/uuid"
)

// ==================== 数据模型 ====================

type Account struct {
	ID                 uuid.UUID  `json:"id"`
	Username           string     `json:"username"`
	APIKey             string     `json:"api_key"`
	Remark             string     `json:"remark"`
	IsAdmin            bool       `json:"is_admin"`
	IsActive           bool       `json:"is_active"`
	ExpiresAt          *time.Time `json:"expires_at,omitempty"`
	MaxActiveMailboxes *int       `json:"max_active_mailboxes,omitempty"`
	MaxPinnedMailboxes *int       `json:"max_pinned_mailboxes,omitempty"`
	RateLimit          *int       `json:"rate_limit,omitempty"`
	CanSubmitDomain    bool       `json:"can_submit_domain"`
	CreatedAt          time.Time  `json:"created_at"`
	UpdatedAt          time.Time  `json:"updated_at"`

	// Computed / joined metadata (populated on list/detail/me responses)
	GroupIDs             []int `json:"group_ids,omitempty"`
	DomainIDs            []int `json:"domain_ids,omitempty"`
	ActiveMailboxesCount int   `json:"active_mailboxes_count"`
	PinnedMailboxesCount int   `json:"pinned_mailboxes_count"`
	KeysCount            int   `json:"keys_count"`
}

type APIKey struct {
	ID               uuid.UUID  `json:"id"`
	AccountID        uuid.UUID  `json:"account_id"`
	Name             string     `json:"name"`
	KeyValue         string     `json:"key_value"`
	Scope            string     `json:"scope"` // read_write | read_only
	AllowedDomainIDs []int      `json:"allowed_domain_ids"`
	ExpiresAt        *time.Time `json:"expires_at,omitempty"`
	CreatedAt        time.Time  `json:"created_at"`
}

type DomainGroup struct {
	ID          int       `json:"id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	IsDefault   bool      `json:"is_default"`
	DomainIDs   []int     `json:"domain_ids"`
	DomainCount int       `json:"domain_count"`
	CreatedAt   time.Time `json:"created_at"`
}

type Domain struct {
	ID             int        `json:"id"`
	Domain         string     `json:"domain"`
	Hostname       string     `json:"hostname"`
	IsActive       bool       `json:"is_active"`
	Status         string     `json:"status"` // active | pending | disabled
	OwnerAccountID string     `json:"owner_account_id,omitempty"`
	GroupIDs       []int      `json:"group_ids,omitempty"`
	CreatedAt      time.Time  `json:"created_at"`
	MxCheckedAt    *time.Time `json:"mx_checked_at,omitempty"`
}

type Stats struct {
	TotalMailboxes  int `json:"total_mailboxes"`
	ActiveMailboxes int `json:"active_mailboxes"`
	TotalEmails     int `json:"total_emails"`
	ActiveDomains   int `json:"active_domains"`
	PendingDomains  int `json:"pending_domains"`
	TotalAccounts   int `json:"total_accounts"`
}

type Mailbox struct {
	ID          uuid.UUID `json:"id"`
	AccountID   uuid.UUID `json:"account_id"`
	Address     string    `json:"address"`
	DomainID    int       `json:"domain_id"`
	FullAddress string    `json:"full_address"`
	Remark      string    `json:"remark"`
	CreatedAt   time.Time `json:"created_at"`
	ExpiresAt   time.Time `json:"expires_at"`
	IsPinned    bool      `json:"is_pinned"`
}

type Email struct {
	ID         uuid.UUID `json:"id"`
	MailboxID  uuid.UUID `json:"mailbox_id"`
	Sender     string    `json:"sender"`
	Subject    string    `json:"subject"`
	BodyText   string    `json:"body_text"`
	BodyHTML   string    `json:"body_html"`
	RawMessage string    `json:"raw_message,omitempty"`
	SizeBytes  int       `json:"size_bytes"`
	IsStarred  bool      `json:"is_starred"`
	ReceivedAt time.Time `json:"received_at"`
}

// ==================== 请求/响应 ====================

type CreateAccountReq struct {
	Username           string     `json:"username" binding:"required,min=2,max=64"`
	Remark             string     `json:"remark"`
	IsAdmin            bool       `json:"is_admin"`
	ExpiresAt          *time.Time `json:"expires_at"`
	MaxActiveMailboxes *int       `json:"max_active_mailboxes"`
	MaxPinnedMailboxes *int       `json:"max_pinned_mailboxes"`
	RateLimit          *int       `json:"rate_limit"`
	CanSubmitDomain    *bool      `json:"can_submit_domain"`
	GroupIDs           []int      `json:"group_ids"`
	DomainIDs          []int      `json:"domain_ids"`
}

type UpdateAccountReq struct {
	Remark             *string    `json:"remark"`
	IsAdmin            *bool      `json:"is_admin"`
	IsActive           *bool      `json:"is_active"`
	ClearExpiresAt     bool       `json:"clear_expires_at"`
	ExpiresAt          *time.Time `json:"expires_at"`
	ClearMaxActive     bool       `json:"clear_max_active_mailboxes"`
	MaxActiveMailboxes *int       `json:"max_active_mailboxes"`
	ClearMaxPinned     bool       `json:"clear_max_pinned_mailboxes"`
	MaxPinnedMailboxes *int       `json:"max_pinned_mailboxes"`
	ClearRateLimit     bool       `json:"clear_rate_limit"`
	RateLimit          *int       `json:"rate_limit"`
	CanSubmitDomain    *bool      `json:"can_submit_domain"`
	GroupIDs           *[]int     `json:"group_ids"`
	DomainIDs          *[]int     `json:"domain_ids"`
}

type CreateAPIKeyReq struct {
	Name             string     `json:"name"`
	Scope            string     `json:"scope"` // read_write | read_only
	AllowedDomainIDs []int      `json:"allowed_domain_ids"`
	ExpiresAt        *time.Time `json:"expires_at"`
}

type CreateDomainGroupReq struct {
	Name        string `json:"name" binding:"required,min=1,max=64"`
	Description string `json:"description"`
	DomainIDs   []int  `json:"domain_ids"`
}

type UpdateDomainGroupReq struct {
	Name        *string `json:"name"`
	Description *string `json:"description"`
	DomainIDs   *[]int  `json:"domain_ids"`
}

type CreateAccountResp struct {
	ID       uuid.UUID `json:"id"`
	Username string    `json:"username"`
	APIKey   string    `json:"api_key"`
}

type AddDomainReq struct {
	Domain string `json:"domain" binding:"required,fqdn"`
}

type DNSInstruction struct {
	Type     string `json:"type"`
	Host     string `json:"host"`
	Value    string `json:"value"`
	Priority int    `json:"priority,omitempty"`
}

type AddDomainResp struct {
	Domain       Domain           `json:"domain"`
	DNSRecords   []DNSInstruction `json:"dns_records"`
	Instructions string           `json:"instructions"`
}

type CreateMailboxReq struct {
	Address string `json:"address,omitempty"` // 可选，为空则随机生成
}

type CreateMailboxResp struct {
	Mailbox Mailbox `json:"mailbox"`
}

type RenewMailboxReq struct {
	Minutes int `json:"minutes"`
}

type RenewMailboxResp struct {
	Mailbox Mailbox `json:"mailbox"`
}

type UpdateMailboxRemarkReq struct {
	Remark string `json:"remark"`
}

type UpdateMailboxRemarkResp struct {
	Mailbox Mailbox `json:"mailbox"`
}

type ToggleEmailStarReq struct {
	Starred bool `json:"starred"`
}

type ListResp[T any] struct {
	Data  []T `json:"data"`
	Total int `json:"total"`
	Page  int `json:"page"`
	Size  int `json:"size"`
}

type EmailSummary struct {
	ID         uuid.UUID `json:"id"`
	Sender     string    `json:"sender"`
	Subject    string    `json:"subject"`
	SizeBytes  int       `json:"size_bytes"`
	IsStarred  bool      `json:"is_starred"`
	ReceivedAt time.Time `json:"received_at"`
}

type RetainedMail struct {
	ID               uuid.UUID `json:"id"`
	RecipientAddress string    `json:"recipient_address"`
	Sender           string    `json:"sender"`
	Subject          string    `json:"subject"`
	BodyText         string    `json:"body_text"`
	BodyHTML         string    `json:"body_html"`
	RawMessage       string    `json:"raw_message,omitempty"`
	SizeBytes        int       `json:"size_bytes"`
	IsStarred        bool      `json:"is_starred"`
	ReceivedAt       time.Time `json:"received_at"`
}

type RetainedMailSummary struct {
	ID               uuid.UUID `json:"id"`
	RecipientAddress string    `json:"recipient_address"`
	Sender           string    `json:"sender"`
	Subject          string    `json:"subject"`
	SizeBytes        int       `json:"size_bytes"`
	IsStarred        bool      `json:"is_starred"`
	ReceivedAt       time.Time `json:"received_at"`
}

type StarredEmailSummary struct {
	ID             uuid.UUID `json:"id"`
	SourceType     string    `json:"source_type"` // "mailbox" | "retained"
	MailboxID      string    `json:"mailbox_id,omitempty"`
	MailboxAddress string    `json:"mailbox_address"`
	MailboxRemark  string    `json:"mailbox_remark,omitempty"`
	MailboxDeleted bool      `json:"mailbox_deleted"`
	Sender         string    `json:"sender"`
	Subject        string    `json:"subject"`
	SizeBytes      int       `json:"size_bytes"`
	ReceivedAt     time.Time `json:"received_at"`
	StarredAt      time.Time `json:"starred_at"`
}

type StarredEmail struct {
	StarredEmailSummary
	BodyText   string `json:"body_text"`
	BodyHTML   string `json:"body_html"`
	RawMessage string `json:"raw_message,omitempty"`
}
