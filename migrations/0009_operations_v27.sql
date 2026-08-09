-- V27 Operations: call-center users, staff, campers, squads, shirts and budget
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'callcenter' CHECK(role IN ('callcenter','viewer','manager')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  last_login_at TEXT,
  last_seen_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_user_sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES app_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  user_name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS call_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  contact_id INTEGER,
  phone TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT 'called',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS staff_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  grades TEXT NOT NULL DEFAULT '',
  id_number TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  shirt_size TEXT NOT NULL DEFAULT '',
  shirt_color TEXT NOT NULL DEFAULT '',
  shirt_qty INTEGER NOT NULL DEFAULT 1,
  health_declaration INTEGER NOT NULL DEFAULT 0,
  shirt_received INTEGER NOT NULL DEFAULT 0,
  radio_received INTEGER NOT NULL DEFAULT 0,
  charger_received INTEGER NOT NULL DEFAULT 0,
  clip_received INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS squads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  grade_group TEXT NOT NULL DEFAULT '',
  commander_staff_id INTEGER,
  color TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(commander_staff_id) REFERENCES staff_members(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS campers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  child_name TEXT NOT NULL,
  parent_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  grade TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  shirt_size TEXT NOT NULL DEFAULT '',
  shirt_color TEXT NOT NULL DEFAULT '',
  shirt_qty INTEGER NOT NULL DEFAULT 1,
  allergies TEXT NOT NULL DEFAULT '',
  medical_notes TEXT NOT NULL DEFAULT '',
  health_declaration INTEGER NOT NULL DEFAULT 0,
  squad_id INTEGER,
  commander_staff_id INTEGER,
  registration_status TEXT NOT NULL DEFAULT 'registered',
  source TEXT NOT NULL DEFAULT 'ידני',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(squad_id) REFERENCES squads(id) ON DELETE SET NULL,
  FOREIGN KEY(commander_staff_id) REFERENCES staff_members(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS shirt_role_colors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_type TEXT NOT NULL CHECK(person_type IN ('camper','staff')),
  role TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  UNIQUE(person_type,role)
);

CREATE TABLE IF NOT EXISTS budget_settings (
  id INTEGER PRIMARY KEY CHECK(id=1),
  budget_cap REAL NOT NULL DEFAULT 0,
  warning_percent REAL NOT NULL DEFAULT 90,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO budget_settings(id,budget_cap,warning_percent) VALUES(1,0,90);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL DEFAULT 'כללי',
  description TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  expense_date TEXT NOT NULL DEFAULT '',
  paid_by TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'paid' CHECK(status IN ('planned','paid','cancelled')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON app_user_sessions(user_id,expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_user_created ON user_audit_log(user_id,created_at);
CREATE INDEX IF NOT EXISTS idx_calls_contact_created ON call_logs(contact_id,created_at);
CREATE INDEX IF NOT EXISTS idx_staff_role ON staff_members(role,id);
CREATE INDEX IF NOT EXISTS idx_campers_squad ON campers(squad_id,id);
CREATE INDEX IF NOT EXISTS idx_campers_allergies ON campers(id,allergies);
CREATE INDEX IF NOT EXISTS idx_expenses_status_date ON expenses(status,expense_date,id);
