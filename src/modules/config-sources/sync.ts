import type { Env, SourceDefinition } from "../../types";
import { sha256 } from "../config-engine/parse";
import { countryNameFromCode, discoverSourceData } from "./discover";

interface SourceRow {
  id: string;
  name: string;
  repository: string;
  branch: string;
  enabled: number;
  license_status: SourceDefinition["licenseStatus"];
  priority: number;
}

export interface SyncResult {
  sourceId: string;
  discovered: number;
  inserted: number;
  filesFetched: number;
  status: "completed";
}

export async function syncApprovedSource(env: Env, sourceId: string): Promise<SyncResult> {
  const row = await env.DB.prepare(
    "SELECT id, name, repository, branch, enabled, license_status, priority FROM sources WHERE id = ? LIMIT 1"
  ).bind(sourceId).first<SourceRow>();
  if (!row) throw new Error("Source not found");
  const source: SourceDefinition = {
    id: row.id, name: row.name, repository: row.repository, branch: row.branch,
    enabled: row.enabled === 1, licenseStatus: row.license_status, priority: row.priority
  };
  if (!source.enabled || source.licenseStatus !== "approved") {
    throw new Error("Source is disabled or its license is not approved");
  }

  const syncId = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO source_sync_history (id, source_id, started_at, status, summary) VALUES (?, ?, ?, 'running', ?)"
  ).bind(syncId, sourceId, startedAt, "Source discovery started").run();

  try {
    const fileHistory = await env.DB.prepare(
      "SELECT path, last_fetched_at FROM source_files WHERE source_id = ?"
    ).bind(sourceId).all<{ path: string; last_fetched_at: string | null }>();
    const discovery = await discoverSourceData(source, env.GITHUB_TOKEN, fileHistory.results);
    const discovered = discovery.configs.slice(0, 400);
    const fileIds = new Map<string, string>();
    const countries = new Map<string, string>();
    for (const file of discovery.files) {
      if (fileIds.has(file.sourcePath)) continue;
      const fileId = "sf_" + await sha256(sourceId + "|" + file.sourcePath);
      const fetchedAt = new Date().toISOString();
      await env.DB.prepare(`
        INSERT INTO source_files (id, source_id, path, raw_url, content_sha, size_bytes, status, last_fetched_at)
        VALUES (?, ?, ?, ?, ?, ?, 'fetched', ?)
        ON CONFLICT(source_id, path) DO UPDATE SET
          raw_url = excluded.raw_url,
          content_sha = excluded.content_sha,
          size_bytes = excluded.size_bytes,
          status = 'fetched',
          last_fetched_at = excluded.last_fetched_at,
          last_error = NULL
      `).bind(fileId, sourceId, file.sourcePath, file.rawUrl, file.sourceFileSha, file.sourceFileSize, fetchedAt).run();
      const saved = await env.DB.prepare("SELECT id FROM source_files WHERE source_id = ? AND path = ? LIMIT 1")
        .bind(sourceId, file.sourcePath).first<{ id: string }>();
      if (!saved) throw new Error("Source file inventory could not be persisted");
      fileIds.set(file.sourcePath, saved.id);
    }
    for (const item of discovered) {
      if (item.countryCode !== "ZZ") countries.set(item.countryCode, countryNameFromCode(item.countryCode));
    }

    const statements: D1PreparedStatement[] = [];
    for (const [code, name] of countries) {
      statements.push(env.DB.prepare("INSERT OR IGNORE INTO countries (code, name, enabled) VALUES (?, ?, 0)").bind(code, name));
    }
    for (const item of discovered) {
      const hash = await sha256(item.uri);
      const fileId = fileIds.get(item.sourcePath);
      statements.push(env.DB.prepare(
        "INSERT OR IGNORE INTO configs (id, config_hash, protocol, uri, country_code, tier, source_id, source_file_id, status) VALUES (?, ?, ?, ?, ?, 'public', ?, ?, 'review')"
      ).bind(crypto.randomUUID(), hash, item.protocol, item.uri, item.countryCode, sourceId, fileId ?? null));
    }
    const finishedAt = new Date().toISOString();
    statements.push(env.DB.prepare(
      "UPDATE source_sync_history SET finished_at = ?, status = 'completed', discovered_count = ?, fetched_count = ?, summary = ? WHERE id = ?"
    ).bind(finishedAt, discovered.length, discovery.files.length, "Source file inventory persisted; configs stored as review; country metadata is source-path-derived; no connection health asserted", syncId));
    const results = await env.DB.batch(statements);
    const inserted = results.slice(countries.size, countries.size + discovered.length)
      .reduce((sum, result) => sum + (result.meta.changes ?? 0), 0);
    await env.DB.prepare(
      "UPDATE sources SET last_checked_at = ?, last_success_at = ?, last_error = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(finishedAt, finishedAt, sourceId).run();
    return { sourceId, discovered: discovered.length, inserted, filesFetched: discovery.files.length, status: "completed" };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "Unknown sync error";
    await env.DB.prepare(
      "UPDATE source_sync_history SET finished_at = ?, status = 'failed', error_count = 1, summary = ? WHERE id = ?"
    ).bind(new Date().toISOString(), message, syncId).run();
    await env.DB.prepare(
      "UPDATE sources SET last_checked_at = ?, last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(new Date().toISOString(), message, sourceId).run();
    throw error;
  }
}
