import type { Env } from "../../types";

const CONFIG_STATUSES = new Set(["quarantined", "review", "invalid", "expired", "healthy"]);

export function normalizeConfigStatus(value: string | null): string {
  if (!value) return "review";
  if (!CONFIG_STATUSES.has(value)) throw new Error("Invalid config status filter");
  return value;
}

export async function getAdminOverview(env: Env): Promise<Record<string, number>> {
  const queries = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS count FROM sources").first<{ count: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM sources WHERE enabled = 1 AND license_status = 'approved'").first<{ count: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM configs").first<{ count: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM configs WHERE status = 'review'").first<{ count: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM configs WHERE status = 'healthy'").first<{ count: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM users").first<{ count: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM source_sync_history WHERE status = 'failed'").first<{ count: number }>()
  ]);
  return {
    sources: queries[0]?.count ?? 0,
    enabledSources: queries[1]?.count ?? 0,
    configs: queries[2]?.count ?? 0,
    reviewConfigs: queries[3]?.count ?? 0,
    healthyConfigs: queries[4]?.count ?? 0,
    users: queries[5]?.count ?? 0,
    failedSyncs: queries[6]?.count ?? 0
  };
}

export async function listConfigReview(env: Env, statusInput: string | null): Promise<Array<{
  id: string; protocol: string; country_code: string; status: string; source_id: string | null; created_at: string;
}>> {
  const status = normalizeConfigStatus(statusInput);
  const result = await env.DB.prepare(
    "SELECT id, protocol, country_code, status, source_id, created_at FROM configs WHERE status = ? ORDER BY created_at DESC LIMIT 200"
  ).bind(status).all();
  return result.results as Array<{
    id: string; protocol: string; country_code: string; status: string; source_id: string | null; created_at: string;
  }>;
}

export async function listCountryStats(env: Env): Promise<Array<{
  code: string; name: string; enabled: number; config_count: number;
}>> {
  const result = await env.DB.prepare(
    "SELECT c.code, c.name, c.enabled, COUNT(cfg.id) AS config_count FROM countries c LEFT JOIN configs cfg ON cfg.country_code = c.code GROUP BY c.code, c.name, c.enabled ORDER BY c.name"
  ).all();
  return result.results as Array<{ code: string; name: string; enabled: number; config_count: number }>;
}

export async function setCountryEnabled(env: Env, code: string, enabled: boolean, actorId: string): Promise<void> {
  if (!/^[A-Z]{2}$/.test(code)) throw new Error("Invalid country code");
  const result = await env.DB.prepare("UPDATE countries SET enabled = ?, updated_at = CURRENT_TIMESTAMP WHERE code = ?")
    .bind(enabled ? 1 : 0, code).run();
  if ((result.meta.changes ?? 0) === 0) throw new Error("Country not found");
  await env.DB.prepare(
    "INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, ?, 'country', ?, ?)"
  ).bind(crypto.randomUUID(), actorId, enabled ? "country.enabled" : "country.disabled", code, JSON.stringify({ enabled })).run();
}

export async function setConfigReviewDisposition(
  env: Env,
  configId: string,
  disposition: "invalid" | "quarantined",
  actorId: string
): Promise<void> {
  if (disposition !== "invalid" && disposition !== "quarantined") {
    throw new Error("Only invalid or quarantined dispositions are allowed");
  }
  const existing = await env.DB.prepare("SELECT id, status FROM configs WHERE id = ? LIMIT 1")
    .bind(configId).first<{ id: string; status: string }>();
  if (!existing) throw new Error("Config not found");
  if (existing.status === "expired") throw new Error("Expired configs cannot be reactivated or reviewed");
  const now = new Date().toISOString();
  const result = await env.DB.prepare(
    "UPDATE configs SET status = ?, updated_at = ? WHERE id = ? AND status != 'expired'"
  ).bind(disposition, now, configId).run();
  if ((result.meta.changes ?? 0) === 0) throw new Error("Config not found or already expired");
  await env.DB.prepare(
    "INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json, created_at) VALUES (?, ?, 'config.review_disposition', 'config', ?, ?, ?)"
  ).bind(crypto.randomUUID(), actorId, configId, JSON.stringify({ disposition, previousStatus: existing.status }), now).run();
}
