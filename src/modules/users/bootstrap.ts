import type { Env } from "../../types";
import { hashPassword } from "../../security/password";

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

export async function bootstrapOwner(env: Env, input: BootstrapOwnerInput): Promise<{ userId: string }> {
  const configuredToken = env.ADMIN_BOOTSTRAP_TOKEN;
  if (!configuredToken || configuredToken.length < 32 || input.bootstrapToken.length > 1024 || !safeTokenMatch(configuredToken, input.bootstrapToken)) {
    throw new Error("Bootstrap authorization failed");
  }
  const email = input.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Invalid email");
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
