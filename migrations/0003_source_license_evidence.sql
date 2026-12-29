ALTER TABLE sources ADD COLUMN license_evidence TEXT;
ALTER TABLE sources ADD COLUMN license_reviewed_at TEXT;
ALTER TABLE sources ADD COLUMN license_reviewed_by TEXT REFERENCES users(id);
