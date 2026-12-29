import type { Env } from "../../types";
import { sha256 } from "../config-engine/parse";

export type SubscriptionFormat = "txt" | "base64" | "json";

export interface IssueSubscriptionInput {
  userId: string;
  format: SubscriptionFormat;
  maxConfigs: number;
  expiresAt: string | null;
  actorId: string;
}

export function formatSubscription(uris: string[], format: SubscriptionFormat): { body: string; contentType: string } {
  if (format === "json") return { body: JSON.stringify({ configs: uris }), contentType: "application/json; charset=utf-8" };
  const joined = uris.join("\n");
  if (format === "base64") {
    const bytes = new TextEncoder().encode(joined);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return { body: btoa(binary), contentType: "text/plain; charset=utf-8" };
  }
  return { body: joined, contentType: "text/plain; charset=utf-8" };
}

export async function issueSubscription(env: Env, input: IssueSubscriptionInput): Promise<{ id: string; token: string; urlPath: string }> {
  if (!Number.isInteger(input.maxConfigs) || input.maxConfigs < 1 || input.maxConfigs > 500) {
    throw new Error("maxConfigs must be between 1 and 500");
  }
  if (!["txt", "base64", "json"].includes(input.format)) throw new Error("Unsupported subscription format");
  if (input.expiresAt && (!Number.isFinite(Date.parse(input.expiresAt)) || Date.parse(input.expiresAt) <= Date.now() || Date.parse(input.expiresAt) > Date.now() + 366 * 86400000)) {
    throw new Error("Invalid subscription expiry");
  }
  const user = await env.DB.prepare("SELECT id, status FROM users WHERE id = ? LIMIT 1")
    .bind(input.userId).first<{ id: string; status: string }>();
  if (!user || user.status !== "active") throw new Error("Active user not found");
  const random = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...random)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO subscriptions (id, user_id, token_hash, format, max_configs, expires_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, input.userId, await sha256(token), input.format, input.maxConfigs, input.expiresAt),
    env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, 'subscription.issued', 'subscription', ?, ?)")
      .bind(crypto.randomUUID(), input.actorId, id, JSON.stringify({ userId: input.userId, format: input.format, maxConfigs: input.maxConfigs, expiresAt: input.expiresAt }))
  ]);
  return { id, token, urlPath: "/sub/" + token };
}

export async function revokeSubscription(env: Env, subscriptionId: string, actorId: string): Promise<void> {
  const result = await env.DB.prepare("UPDATE subscriptions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL")
    .bind(new Date().toISOString(), subscriptionId).run();
  if ((result.meta.changes ?? 0) === 0) throw new Error("Subscription not found or already revoked");
  await env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id) VALUES (?, ?, 'subscription.revoked', 'subscription', ?)")
    .bind(crypto.randomUUID(), actorId, subscriptionId).run();
}

export async function renderSubscription(env: Env, token: string): Promise<{ body: string; contentType: string } | null> {
  if (token.length < 40 || token.length > 128) return null;
  const subscription = await env.DB.prepare(
    "SELECT s.id, s.user_id, s.format, s.max_configs, s.expires_at, s.revoked_at, u.status AS user_status FROM subscriptions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? LIMIT 1"
  ).bind(await sha256(token)).first<{
    id: string; user_id: string; format: SubscriptionFormat; max_configs: number;
    expires_at: string | null; revoked_at: string | null; user_status: string;
  }>();
  if (!subscription || subscription.revoked_at || subscription.user_status !== "active") return null;
  if (subscription.expires_at && Date.parse(subscription.expires_at) <= Date.now()) return null;
  const result = await env.DB.prepare(
    "SELECT cfg.uri FROM configs cfg JOIN countries c ON c.code = cfg.country_code JOIN sources src ON src.id = cfg.source_id AND src.enabled = 1 AND src.license_status = 'approved' WHERE cfg.status = 'healthy' AND cfg.tier = 'public' AND c.enabled = 1 ORDER BY cfg.created_at DESC LIMIT ?"
  ).bind(subscription.max_configs).all<{ uri: string }>();
  const uris = result.results.map(row => row.uri);
  if (!uris.length) return { body: "", contentType: "text/plain; charset=utf-8" };
  return formatSubscription(uris, subscription.format);
}

export async function listSubscriptions(env: Env): Promise<Array<{
  id: string; user_id: string; email: string; format: string; max_configs: number;
  expires_at: string | null; revoked_at: string | null; created_at: string;
}>> {
  const result = await env.DB.prepare(
    "SELECT s.id, s.user_id, u.email, s.format, s.max_configs, s.expires_at, s.revoked_at, s.created_at FROM subscriptions s JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC LIMIT 500"
  ).all();
  return result.results as Array<{
    id: string; user_id: string; email: string; format: string; max_configs: number;
    expires_at: string | null; revoked_at: string | null; created_at: string;
  }>;
}
