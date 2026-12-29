import type { Env } from "../../types";

interface SourceRow {
  id: string;
  name: string;
  repository: string;
  branch: string;
  enabled: number;
  license_status: string;
  license_evidence: string | null;
  license_reviewed_at: string | null;
  priority: number;
  last_checked_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
}

export function canEnableSource(licenseStatus: string, evidence: string | null): boolean {
  return licenseStatus === "approved" && typeof evidence === "string" && evidence.trim().length >= 10;
}

export async function listManagedSources(env: Env): Promise<SourceRow[]> {
  const result = await env.DB.prepare(
    "SELECT id, name, repository, branch, enabled, license_status, license_evidence, license_reviewed_at, priority, last_checked_at, last_success_at, last_error FROM sources ORDER BY priority ASC, name ASC"
  ).all<SourceRow>();
  return result.results;
}

export async function approveSourceLicense(
  env: Env,
  sourceId: string,
  evidence: string,
  reviewerId: string
): Promise<void> {
  const cleanEvidence = evidence.trim();
  if (cleanEvidence.length < 10 || cleanEvidence.length > 2000) throw new Error("License evidence must contain 10 to 2000 characters");
  const source = await env.DB.prepare("SELECT id FROM sources WHERE id = ? LIMIT 1")
    .bind(sourceId).first<{ id: string }>();
  if (!source) throw new Error("Source not found");
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE sources SET license_status = 'approved', license_evidence = ?, license_reviewed_at = ?, license_reviewed_by = ?, enabled = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .bind(cleanEvidence, now, reviewerId, sourceId),
    env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, 'source.license_approved', 'source', ?, ?)")
      .bind(crypto.randomUUID(), reviewerId, sourceId, JSON.stringify({ evidence: cleanEvidence }))
  ]);
}

export async function setSourceEnabled(env: Env, sourceId: string, enabled: boolean, actorId: string): Promise<void> {
  const source = await env.DB.prepare(
    "SELECT id, license_status, license_evidence FROM sources WHERE id = ? LIMIT 1"
  ).bind(sourceId).first<{ id: string; license_status: string; license_evidence: string | null }>();
  if (!source) throw new Error("Source not found");
  if (enabled && !canEnableSource(source.license_status, source.license_evidence)) {
    throw new Error("Source cannot be enabled without approved license evidence");
  }
  await env.DB.batch([
    env.DB.prepare("UPDATE sources SET enabled = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .bind(enabled ? 1 : 0, sourceId),
    env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, ?, 'source', ?, ?)")
      .bind(crypto.randomUUID(), actorId, enabled ? "source.enabled" : "source.disabled", sourceId, JSON.stringify({ enabled }))
  ]);
}

export function publicSourceSummary(sources: SourceRow[]): {
  sources: Array<{ id: string; name: string; repository: string; enabled: boolean; licenseStatus: string; publishable: boolean }>;
  publishableCount: number;
} {
  const safeSources = sources.map(source => ({
    id: source.id,
    name: source.name,
    repository: source.repository,
    enabled: source.enabled === 1,
    licenseStatus: source.license_status,
    publishable: source.enabled === 1 && source.license_status === "approved" &&
      typeof source.license_evidence === "string" && source.license_evidence.trim().length >= 10
  }));
  return {
    sources: safeSources,
    publishableCount: safeSources.filter(source => source.publishable).length
  };
}
