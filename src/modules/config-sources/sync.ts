import type { Env, SourceDefinition } from "../../types";
import { sha256 } from "../config-engine/parse";
import { discoverConfigsFromSource } from "./discover";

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
  status: "completed";
}

export async function syncApprovedSource(
  env: Env,
  sourceId: string
): Promise<SyncResult> {
  const row = await env.DB.prepare(
    "SELECT id, name, repository, branch, enabled, license_status, priority FROM sources WHERE id = ? LIMIT 1"
  ).bind(sourceId).first<SourceRow>();
  if (!row) throw new Error("Source not found");
  const source: SourceDefinition = {
    id: row.id,
    name: row.name,
    repository: row.repository,
    branch: row.branch,
    enabled: row.enabled === 1,
    licenseStatus: row.license_status,
    priority: row.priority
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
    const discovered = (await discoverConfigsFromSource(source, env.GITHUB_TOKEN)).slice(0, 400);
    const statements: D1PreparedStatement[] = [];
    for (const item of discovered) {
      const hash = await sha256(item.uri);
      statements.push(env.DB.prepare(
        "INSERT OR IGNORE INTO configs (id, config_hash, protocol, uri, country_code, tier, source_id, status) VALUES (?, ?, ?, ?, 'ZZ', 'public', ?, 'review')"
      ).bind(crypto.randomUUID(), hash, item.protocol, item.uri, sourceId));
    }
    const finishedAt = new Date().toISOString();
    statements.push(env.DB.prepare(
      "UPDATE source_sync_history SET finished_at = ?, status = 'completed', discovered_count = ?, fetched_count = ?, summary = ? WHERE id = ?"
    ).bind(finishedAt, discovered.length, discovered.length, "Configs stored as review; no connection health asserted", syncId));
    const results = await env.DB.batch(statements);
    const inserted = results.slice(0, discovered.length).reduce((sum, result) => sum + (result.meta.changes ?? 0), 0);
    await env.DB.prepare(
      "UPDATE sources SET last_checked_at = ?, last_success_at = ?, last_error = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(finishedAt, finishedAt, sourceId).run();
    return { sourceId, discovered: discovered.length, inserted, status: "completed" };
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
