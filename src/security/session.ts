import type { Env } from "../types";
import { sha256 } from "../modules/config-engine/parse";

const SESSION_TTL_SECONDS = 12 * 60 * 60;

export interface SessionUser { id: string; role: "owner" | "admin" | "user"; status: "pending" | "active" | "blocked"; }

export async function createSession(env: Env, userId: string): Promise<{ token: string; expiresAt: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)"
  ).bind(crypto.randomUUID(), userId, await sha256(token), expiresAt).run();
  return { token, expiresAt };
}

export async function getSessionUser(env: Env, token: string): Promise<SessionUser | null> {
  if (token.length < 32 || token.length > 128) return null;
  const row = await env.DB.prepare(
    "SELECT u.id, u.role, u.status FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ? LIMIT 1"
  ).bind(await sha256(token), new Date().toISOString()).first<SessionUser>();
  return row?.status === "active" ? row : null;
}

export async function revokeSession(env: Env, token: string): Promise<void> {
  if (token.length < 32 || token.length > 128) return;
  await env.DB.prepare(
    "UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL"
  ).bind(new Date().toISOString(), await sha256(token)).run();
}
