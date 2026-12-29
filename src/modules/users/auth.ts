import type { Env } from "../../types";
import { sha256 } from "../config-engine/parse";
import { verifyPassword, hashPassword } from "../../security/password";
import { createSession, getSessionUser, revokeSession, type SessionUser } from "../../security/session";

interface UserRow {
  id: string;
  password_hash: string | null;
  role: SessionUser["role"];
  status: SessionUser["status"];
}
const DUMMY_HASH = "pbkdf2-sha256$310000$AQEBAQEBAQEBAQEBAQEBAQ$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export async function login(
  env: Env,
  emailInput: string,
  password: string,
  clientAddress: string
): Promise<{ token: string; expiresAt: string }> {
  const email = emailInput.trim().toLowerCase();
  if (email.length > 254 || password.length > 256 || !email) throw new Error("Invalid credentials");
  const rateKeys = [
    await sha256("login-ip|" + clientAddress.slice(0, 128)),
    await sha256(clientAddress.slice(0, 128) + "|" + email)
  ];
  const rates = await Promise.all(rateKeys.map(rateKey => env.DB.prepare(
    "SELECT blocked_until FROM auth_rate_limits WHERE key_hash = ? LIMIT 1"
  ).bind(rateKey).first<{ blocked_until: string | null }>()));
  if (rates.some(rate => rate?.blocked_until && Date.parse(rate.blocked_until) > Date.now())) {
    throw new Error("Too many attempts. Try again later.");
  }

  const user = await env.DB.prepare(
    "SELECT id, password_hash, role, status FROM users WHERE email = ? LIMIT 1"
  ).bind(email).first<UserRow>();
  const hash = user?.password_hash ?? DUMMY_HASH;
  const passwordValid = await verifyPassword(password, hash);
  if (!user || !passwordValid || user.status !== "active" || !user.password_hash) {
    for (const rateKey of rateKeys) {
      await env.DB.prepare(`
        INSERT INTO auth_rate_limits (key_hash, window_started_at, attempts, blocked_until)
        VALUES (?, ?, 1, NULL)
        ON CONFLICT(key_hash) DO UPDATE SET
          attempts = CASE
            WHEN julianday(auth_rate_limits.window_started_at) < julianday('now', '-15 minutes') THEN 1
            ELSE auth_rate_limits.attempts + 1
          END,
          window_started_at = CASE
            WHEN julianday(auth_rate_limits.window_started_at) < julianday('now', '-15 minutes') THEN excluded.window_started_at
            ELSE auth_rate_limits.window_started_at
          END,
          blocked_until = CASE
            WHEN (CASE
              WHEN julianday(auth_rate_limits.window_started_at) < julianday('now', '-15 minutes') THEN 1
              ELSE auth_rate_limits.attempts + 1
            END) >= 5 THEN datetime('now', '+15 minutes')
            ELSE auth_rate_limits.blocked_until
          END
      `).bind(rateKey, new Date().toISOString()).run();
    }
    throw new Error("Invalid credentials");
  }

  for (const rateKey of rateKeys) {
    await env.DB.prepare("DELETE FROM auth_rate_limits WHERE key_hash = ?").bind(rateKey).run();
  }
  await env.DB.prepare("UPDATE users SET last_active_at = ? WHERE id = ?").bind(new Date().toISOString(), user.id).run();
  return createSession(env, user.id);
}

export async function changeOwnPassword(
  env: Env,
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ token: string; expiresAt: string }> {
  if (!currentPassword || currentPassword.length > 256) throw new Error("Current password is incorrect");
  const user = await env.DB.prepare("SELECT password_hash FROM users WHERE id = ? LIMIT 1")
    .bind(userId).first<{ password_hash: string | null }>();
  if (!user?.password_hash || !(await verifyPassword(currentPassword, user.password_hash))) {
    throw new Error("Current password is incorrect");
  }
  const nextHash = await hashPassword(newPassword);
  await env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(nextHash, userId).run();
  await env.DB.prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
    .bind(new Date().toISOString(), userId).run();
  return createSession(env, userId);
}

export async function currentUser(env: Env, token: string): Promise<SessionUser | null> {
  return getSessionUser(env, token);
}

export async function logout(env: Env, token: string): Promise<void> {
  return revokeSession(env, token);
}

const SESSION_COOKIE_NAME = "__Host-azadv2ray_session";

export function sessionCookie(token: string, maxAge = 43200): string {
  return `${SESSION_COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

export function readSessionCookie(request: Request): string {
  const cookie = request.headers.get("cookie") ?? "";
  const prefix = `${SESSION_COOKIE_NAME}=`;
  const pair = cookie.split(";").map(value => value.trim()).find(value => value.startsWith(prefix));
  return pair?.slice(prefix.length) ?? "";
}
