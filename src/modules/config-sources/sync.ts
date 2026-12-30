import type { Env, SourceDefinition } from "../../types";
import { sha256 } from "../config-engine/parse";
import { countryNameFromCode, discoverSourceData } from "./discover";
import { isVerifiableLicenseEvidence } from "./license-evidence";

interface SourceRow {
  id: string; name: string; repository: string; branch: string; enabled: number;
  license_status: SourceDefinition["licenseStatus"]; license_evidence: string | null;
  license_reviewed_at: string | null; license_reviewed_by: string | null; priority: number;
}
interface FileRow {
  path: string;
  content_sha: string | null;
  status: string;
  last_fetched_at: string | null;
}

export interface SyncResult {
  sourceId: string;
  discovered: number;
  inserted: number;
  filesInventoried: number;
  filesFetched: number;
  filesFailed: number;
  status: "completed" | "partial";
}

async function runBatches(env: Env, statements: D1PreparedStatement[], chunkSize = 100): Promise<number> {
  let changes = 0;
  for (let index = 0; index < statements.length; index += chunkSize) {
    const results = await env.DB.batch(statements.slice(index, index + chunkSize));
    changes += results.reduce((sum, result) => sum + (result.meta.changes ?? 0), 0);
  }
  return changes;
}

export async function syncApprovedSource(env: Env, sourceId: string): Promise<SyncResult> {
  const row = await env.DB.prepare(
    "SELECT id, name, repository, branch, enabled, license_status, license_evidence, license_reviewed_at, license_reviewed_by, priority FROM sources WHERE id = ? LIMIT 1"
  ).bind(sourceId).first<SourceRow>();
  if (!row) throw new Error("Source not found");
  const source: SourceDefinition = {
    id: row.id, name: row.name, repository: row.repository, branch: row.branch,
    enabled: row.enabled === 1, licenseStatus: row.license_status, priority: row.priority
  };
  if (!source.enabled || source.licenseStatus !== "approved" ||
      !isVerifiableLicenseEvidence(row.license_evidence) ||
      !row.license_reviewed_at || !row.license_reviewed_by) {
    throw new Error("Source is disabled or its license is not approved");
  }

  const syncId = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  await env.DB.prepare(
    "UPDATE source_sync_history SET status = 'failed', finished_at = ?, error_count = 1, summary = 'اجرای قبلی بیش از ۳۰ دقیقه بدون پایان مانده بود و منقضی شد.' WHERE source_id = ? AND status = 'running' AND julianday(started_at) < julianday('now', '-30 minutes')"
  ).bind(startedAt, sourceId).run();
  // A partial unique index permits only one active sync per source. Concurrent clicks fail closed.
  await env.DB.prepare(
    "INSERT INTO source_sync_history (id, source_id, started_at, status, summary) VALUES (?, ?, ?, 'running', ?)"
  ).bind(syncId, sourceId, startedAt, "Source discovery started").run();

  try {
    const existing = await env.DB.prepare(
      "SELECT path, content_sha, status, last_fetched_at FROM source_files WHERE source_id = ?"
    ).bind(sourceId).all<FileRow>();
    const discovery = await discoverSourceData(source, env.GITHUB_TOKEN, existing.results);
    const currentPaths = new Set(discovery.inventory.map(file => file.sourcePath));
    const inventoryStatements: D1PreparedStatement[] = [];
    const countries = new Map<string, string>();

    const previousByPath = new Map(existing.results.map(file => [file.path, file]));
    for (const file of discovery.inventory) {
      const fileId = "sf_" + await sha256(sourceId + "|" + file.sourcePath);
      const previous = previousByPath.get(file.sourcePath);
      if (previous && previous.content_sha !== file.sourceFileSha) {
        // A changed upstream file invalidates every config derived from its old contents.
        inventoryStatements.push(env.DB.prepare(
          "UPDATE configs SET status = 'expired', updated_at = CURRENT_TIMESTAMP WHERE source_file_id = ? AND status IN ('review','healthy')"
        ).bind(fileId));
      }
      inventoryStatements.push(env.DB.prepare(`
        INSERT INTO source_files (id, source_id, path, raw_url, content_sha, size_bytes, status)
        VALUES (?, ?, ?, ?, ?, ?, 'discovered')
        ON CONFLICT(source_id, path) DO UPDATE SET
          raw_url = excluded.raw_url,
          content_sha = excluded.content_sha,
          size_bytes = excluded.size_bytes,
          status = CASE
            WHEN source_files.status = 'fetched' AND source_files.content_sha = excluded.content_sha THEN 'fetched'
            ELSE 'discovered'
          END,
          last_error = CASE
            WHEN source_files.content_sha = excluded.content_sha THEN source_files.last_error
            ELSE NULL
          END
      `).bind(fileId, sourceId, file.sourcePath, file.rawUrl, file.sourceFileSha, file.sourceFileSize));
      if (file.countryCode !== "ZZ") countries.set(file.countryCode, countryNameFromCode(file.countryCode));
    }
    for (const [code, name] of countries) {
      inventoryStatements.push(env.DB.prepare(
        "INSERT OR IGNORE INTO countries (code, name, enabled) VALUES (?, ?, 0)"
      ).bind(code, name));
    }
    for (const file of existing.results) {
      if (!currentPaths.has(file.path)) {
        inventoryStatements.push(env.DB.prepare(
          "UPDATE configs SET status = 'expired', updated_at = CURRENT_TIMESTAMP WHERE source_file_id = (SELECT id FROM source_files WHERE source_id = ? AND path = ?) AND status IN ('review','healthy')"
        ).bind(sourceId, file.path));
        inventoryStatements.push(env.DB.prepare(
          "UPDATE source_files SET status = 'missing', last_fetched_at = NULL WHERE source_id = ? AND path = ?"
        ).bind(sourceId, file.path));
      }
    }
    await runBatches(env, inventoryStatements);

    const fetchedAt = new Date().toISOString();
    const fetchedStatements = discovery.files.map(file => env.DB.prepare(
      "UPDATE source_files SET status = 'fetched', last_fetched_at = ?, raw_url = ?, content_sha = ?, size_bytes = ?, last_error = NULL WHERE source_id = ? AND path = ?"
    ).bind(fetchedAt, file.rawUrl, file.sourceFileSha, file.sourceFileSize, sourceId, file.sourcePath));
    await runBatches(env, fetchedStatements);

    const storedFiles = await env.DB.prepare(
      "SELECT id, path FROM source_files WHERE source_id = ?"
    ).bind(sourceId).all<{ id: string; path: string }>();
    const fileIds = new Map(storedFiles.results.map(file => [file.path, file.id]));
    const configStatements: D1PreparedStatement[] = [];
    for (const item of discovery.configs.slice(0, 400)) {
      const fileId = fileIds.get(item.sourcePath);
      const hash = await sha256(item.uri);
      configStatements.push(env.DB.prepare(
        "INSERT OR IGNORE INTO configs (id, config_hash, protocol, uri, country_code, tier, source_id, source_file_id, status) VALUES (?, ?, ?, ?, ?, 'public', ?, ?, 'review')"
      ).bind(crypto.randomUUID(), hash, item.protocol, item.uri, item.countryCode, sourceId, fileId ?? null));
    }
    const failedStatements = discovery.failures.map(failure => env.DB.prepare(
      "UPDATE source_files SET status = 'error', last_error = ? WHERE source_id = ? AND path = ?"
    ).bind(failure.reason, sourceId, failure.path));
    await runBatches(env, failedStatements);

    const inserted = await runBatches(env, configStatements);
    const finishedAt = new Date().toISOString();
    const partial = discovery.failures.length > 0;
    const summary = partial
      ? `فهرست کامل شد؛ ${discovery.files.length} فایل دریافت و ${discovery.failures.length} فایل با خطا/محدودیت مواجه شد. کانفیگ‌ها فقط در وضعیت review هستند.`
      : "Full file tree inventoried; selected files fetched; country is source-path-derived; configs remain review-only";
    await env.DB.prepare(
      "UPDATE source_sync_history SET finished_at = ?, status = ?, discovered_count = ?, fetched_count = ?, error_count = ?, summary = ? WHERE id = ?"
    ).bind(
      finishedAt, partial ? "partial" : "completed", discovery.configs.length,
      discovery.files.length, discovery.failures.length, summary, syncId
    ).run();
    await env.DB.prepare(
      "UPDATE sources SET last_checked_at = ?, last_success_at = CASE WHEN ? = 0 THEN ? ELSE last_success_at END, last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(
      finishedAt, discovery.failures.length, finishedAt,
      partial ? `${discovery.failures.length} فایل در این نوبت دریافت نشد.` : null, sourceId
    ).run();
    return {
      sourceId, discovered: discovery.configs.length, inserted,
      filesInventoried: discovery.inventory.length, filesFetched: discovery.files.length,
      filesFailed: discovery.failures.length,
      status: partial ? "partial" : "completed"
    };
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
