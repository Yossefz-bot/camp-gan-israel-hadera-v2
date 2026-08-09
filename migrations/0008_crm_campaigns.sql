-- V26 CRM + WhatsApp campaign preparation
CREATE TABLE IF NOT EXISTS crm_contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_key TEXT NOT NULL UNIQUE,
  parent_name TEXT NOT NULL DEFAULT '', child_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'interested', source TEXT NOT NULL DEFAULT 'ידני',
  camp_year TEXT NOT NULL DEFAULT '', grade TEXT NOT NULL DEFAULT '',
  whatsapp_opt_in INTEGER NOT NULL DEFAULT 0, email_opt_in INTEGER NOT NULL DEFAULT 0,
  tags TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', last_seen_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crm_campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL DEFAULT '',message TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',audience TEXT NOT NULL DEFAULT 'whatsapp',status TEXT NOT NULL DEFAULT 'draft',
  recipient_count INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_stage ON crm_contacts(stage,id);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_source ON crm_contacts(source,id);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_optin ON crm_contacts(whatsapp_opt_in,id);
