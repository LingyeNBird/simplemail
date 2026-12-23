package model

import (
	"time"

	"github.com/google/uuid"
)

// ==================== 数据模型 ====================

type Account struct {
	ID        uuid.UUID `json:"id"`
	Username  string    `json:"username"`
	APIKey    string    `json:"api_key"`
	IsAdmin   bool      `json:"is_admin"`
	IsActive  bool      `json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type Domain struct {
	ID          int        `json:"id"`
	Domain      string     `json:"domain"`
	Hostname    string     `json:"hostname"`
	IsActive    bool       `json:"is_active"`
	Status      string     `json:"status"` // active | pending | disabled
	CreatedAt   time.Time  `json:"created_at"`
	MxCheckedAt *time.Time `json:"mx_checked_at,omitempty"`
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
	Username string `json:"username" binding:"required,min=2,max=64"`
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
	ReceivedAt       time.Time `json:"received_at"`
}

type RetainedMailSummary struct {
	ID               uuid.UUID `json:"id"`
	RecipientAddress string    `json:"recipient_address"`
	Sender           string    `json:"sender"`
	Subject          string    `json:"subject"`
	SizeBytes        int       `json:"size_bytes"`
	ReceivedAt       time.Time `json:"received_at"`
}
