import type { Env } from "../../types";
import { hashPassword } from "../../security/password";
import { sha256 } from "../config-engine/parse";

export interface BootstrapOwnerInput {
  email: string;
  password: string;
  bootstrapToken: string;
}

function safeTokenMatch(expected: string, provided: string): boolean {
  const a = new TextEncoder().encode(expected);
  const b = new TextEncoder().encode(provided);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}

async function recordBootstrapFailure(env: Env, rateKey: string): Promise<void> {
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

export async function bootstrapOwner(
  env: Env,
  input: BootstrapOwnerInput,
  clientAddress: string
): Promise<{ userId: string }> {
  const configuredToken = env.ADMIN_BOOTSTRAP_TOKEN;
  if (!configuredToken || configuredToken.length < 32) {
    throw new Error("Bootstrap authorization failed");
  }

  const rateKey = await sha256("bootstrap|" + clientAddress.slice(0, 128));
  const rate = await env.DB.prepare(
    "SELECT blocked_until FROM auth_rate_limits WHERE key_hash = ? LIMIT 1"
  ).bind(rateKey).first<{ blocked_until: string | null }>();
  if (rate?.blocked_until && Date.parse(rate.blocked_until) > Date.now()) {
    throw new Error("Bootstrap temporarily blocked");
  }

  if (input.bootstrapToken.length > 1024 || !safeTokenMatch(configuredToken, input.bootstrapToken)) {
    await recordBootstrapFailure(env, rateKey);
    throw new Error("Bootstrap authorization failed");
  }
  await env.DB.prepare("DELETE FROM auth_rate_limits WHERE key_hash = ?").bind(rateKey).run();

  const email = input.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) throw new Error("Invalid email");
  const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM users").first<{ count: number }>();
  if ((count?.count ?? 0) !== 0) throw new Error("Bootstrap is already closed");
  const passwordHash = await hashPassword(input.password);
  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (id, email, password_hash, role, status) VALUES (?, ?, ?, 'owner', 'active')")
      .bind(userId, email, passwordHash),
    env.DB.prepare("INSERT INTO audit_logs (id, action, target_type, target_id, metadata_json, created_at) VALUES (?, 'owner.bootstrap', 'user', ?, ?, ?)")
      .bind(crypto.randomUUID(), userId, JSON.stringify({ email }), now)
  ]);
  return { userId };
}
