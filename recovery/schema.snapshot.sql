CREATE TABLE _cf_KV (
        key TEXT PRIMARY KEY,
        value BLOB
      ) WITHOUT ROWID;

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE auth_rate_limits (key_hash TEXT PRIMARY KEY, window_started_at TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, blocked_until TEXT);

CREATE TABLE backup_history (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  location TEXT,
  details_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE config_checks (
  id TEXT PRIMARY KEY,
  config_id TEXT NOT NULL REFERENCES configs(id) ON DELETE CASCADE,
  check_type TEXT NOT NULL,
  status TEXT NOT NULL,
  latency_ms INTEGER,
  details TEXT,
  checked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE configs (
  id TEXT PRIMARY KEY,
  config_hash TEXT NOT NULL UNIQUE,
  protocol TEXT NOT NULL,
  uri TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'ZZ' REFERENCES countries(code),
  tier TEXT NOT NULL DEFAULT 'public' CHECK (tier IN ('public','vip')),
  source_id TEXT REFERENCES sources(id),
  source_file_id TEXT REFERENCES source_files(id),
  status TEXT NOT NULL DEFAULT 'quarantined' CHECK (status IN ('quarantined','healthy','review','invalid','expired')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE countries (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL);

CREATE TABLE deployment_history (
  id TEXT PRIMARY KEY,
  environment TEXT NOT NULL,
  version TEXT NOT NULL,
  status TEXT NOT NULL,
  details_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE relays (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  authorization_status TEXT NOT NULL DEFAULT 'unverified',
  last_check_at TEXT,
  latency_ms INTEGER,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE source_files (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  raw_url TEXT NOT NULL,
  content_sha TEXT,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  content_type TEXT,
  upstream_commit TEXT,
  upstream_modified_at TEXT,
  status TEXT NOT NULL DEFAULT 'discovered',
  last_fetched_at TEXT,
  last_error TEXT,
  UNIQUE(source_id, path)
);

CREATE TABLE source_sync_history (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources(id),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL,
  discovered_count INTEGER NOT NULL DEFAULT 0,
  fetched_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  summary TEXT
);

CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  repository TEXT NOT NULL,
  branch TEXT NOT NULL DEFAULT 'main',
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  license_status TEXT NOT NULL CHECK (license_status IN ('approved','restricted','unknown','denied')),
  priority INTEGER NOT NULL DEFAULT 100,
  last_checked_at TEXT,
  last_success_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
, license_evidence TEXT, license_reviewed_at TEXT, license_reviewed_by TEXT REFERENCES users(id));

CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  format TEXT NOT NULL DEFAULT 'txt',
  max_configs INTEGER NOT NULL DEFAULT 50,
  expires_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE system_metrics (
  id TEXT PRIMARY KEY,
  metric_name TEXT NOT NULL,
  metric_value REAL NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('owner','admin','user')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','blocked')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_active_at TEXT
);

CREATE INDEX idx_audit_logs_created ON audit_logs(created_at);

CREATE INDEX idx_config_checks_config_time ON config_checks(config_id, checked_at);

CREATE INDEX idx_configs_country_protocol ON configs(country_code, protocol);

CREATE INDEX idx_configs_status ON configs(status);

CREATE INDEX idx_sessions_expiry ON sessions(expires_at, revoked_at);

CREATE INDEX idx_sessions_user_expiry ON sessions(user_id, expires_at);

CREATE INDEX idx_source_files_source_status ON source_files(source_id, status);

CREATE UNIQUE INDEX idx_source_sync_single_running ON source_sync_history(source_id) WHERE status = 'running';

CREATE INDEX idx_sources_enabled_priority ON sources(enabled, priority);

CREATE INDEX idx_system_metrics_name_time ON system_metrics(metric_name, recorded_at);

CREATE UNIQUE INDEX idx_users_single_owner ON users(role) WHERE role = 'owner';
