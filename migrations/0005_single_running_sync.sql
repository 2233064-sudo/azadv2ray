CREATE UNIQUE INDEX IF NOT EXISTS idx_source_sync_single_running
ON source_sync_history(source_id)
WHERE status = 'running';
