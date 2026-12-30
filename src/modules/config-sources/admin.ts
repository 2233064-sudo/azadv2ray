import type { Env } from "../../types";
import { isVerifiableLicenseEvidence } from "./license-evidence";

interface SourceRow {
  id: string;
  name: string;
  repository: string;
  branch: string;
  enabled: number;
  license_status: string;
  license_evidence: string | null;
  license_reviewed_at: string | null;
  license_reviewed_by: string | null;
  priority: number;
  last_checked_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
}

export function canEnableSource(licenseStatus: string, evidence: string | null, reviewedAt: string | null, reviewedBy: string | null): boolean {
  return licenseStatus === "approved" && isVerifiableLicenseEvidence(evidence) &&
    typeof reviewedAt === "string" && reviewedAt.length > 0 &&
    typeof reviewedBy === "string" && reviewedBy.length > 0;
}

export async function listManagedSources(env: Env): Promise<SourceRow[]> {
  const result = await env.DB.prepare(
    "SELECT id, name, repository, branch, enabled, license_status, license_evidence, license_reviewed_at, license_reviewed_by, priority, last_checked_at, last_success_at, last_error FROM sources ORDER BY priority ASC, name ASC"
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
  if (!isVerifiableLicenseEvidence(cleanEvidence)) throw new Error("License evidence must be a verifiable HTTPS document URL");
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
    "SELECT id, license_status, license_evidence, license_reviewed_at, license_reviewed_by FROM sources WHERE id = ? LIMIT 1"
  ).bind(sourceId).first<{ id: string; license_status: string; license_evidence: string | null; license_reviewed_at: string | null; license_reviewed_by: string | null }>();
  if (!source) throw new Error("Source not found");
  if (enabled && !canEnableSource(source.license_status, source.license_evidence, source.license_reviewed_at, source.license_reviewed_by)) {
    throw new Error("Source cannot be enabled without approved license evidence");
  }
  const statements = [
    env.DB.prepare("UPDATE sources SET enabled = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .bind(enabled ? 1 : 0, sourceId)
  ];
  if (enabled) {
    // Re-enabling a source never republishes stale healthy flags without a fresh review.
    statements.push(env.DB.prepare(
      "UPDATE configs SET status = 'review', updated_at = CURRENT_TIMESTAMP WHERE source_id = ? AND status = 'healthy'"
    ).bind(sourceId));
  }
  statements.push(env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, ?, 'source', ?, ?)")
    .bind(crypto.randomUUID(), actorId, enabled ? "source.enabled" : "source.disabled", sourceId, JSON.stringify({ enabled })));
  await env.DB.batch(statements);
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
      canEnableSource(source.license_status, source.license_evidence, source.license_reviewed_at, source.license_reviewed_by)
  }));
  return {
    sources: safeSources,
    publishableCount: safeSources.filter(source => source.publishable).length
  };
}

export function normalizeFilePagination(limitInput: string | null, offsetInput: string | null): { limit: number; offset: number } {
  const parsedLimit = limitInput === null ? 100 : Number(limitInput);
  const parsedOffset = offsetInput === null ? 0 : Number(offsetInput);
  if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 200) {
    throw new Error("limit must be an integer between 1 and 200");
  }
  if (!Number.isInteger(parsedOffset) || parsedOffset < 0 || parsedOffset > 1000000) {
    throw new Error("offset must be a non-negative integer no greater than 1000000");
  }
  return { limit: parsedLimit, offset: parsedOffset };
}

export async function listSourceFiles(
  env: Env,
  sourceId: string,
  limit: number,
  offset: number
): Promise<{ total: number; files: Array<{
  path: string; content_sha: string | null; size_bytes: number; status: string;
  last_fetched_at: string | null; last_error: string | null;
}> }> {
  const source = await env.DB.prepare("SELECT id FROM sources WHERE id = ? LIMIT 1")
    .bind(sourceId).first<{ id: string }>();
  if (!source) throw new Error("Source not found");
  const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM source_files WHERE source_id = ?")
    .bind(sourceId).first<{ count: number }>();
  const result = await env.DB.prepare(
    "SELECT path, content_sha, size_bytes, status, last_fetched_at, last_error FROM source_files WHERE source_id = ? ORDER BY path LIMIT ? OFFSET ?"
  ).bind(sourceId, limit, offset).all();
  return { total: count?.count ?? 0, files: result.results as Array<{
    path: string; content_sha: string | null; size_bytes: number; status: string;
    last_fetched_at: string | null; last_error: string | null;
  }> };
}
