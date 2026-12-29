import type { Env } from "../../types";
import { hashPassword } from "../../security/password";

export interface ManagedUser {
  id: string;
  email: string;
  role: "owner" | "admin" | "user";
  status: "pending" | "active" | "blocked";
  created_at: string;
  last_active_at: string | null;
}

export async function listManagedUsers(env: Env): Promise<ManagedUser[]> {
  const result = await env.DB.prepare(
    "SELECT id, email, role, status, created_at, last_active_at FROM users ORDER BY created_at DESC LIMIT 500"
  ).all<ManagedUser>();
  return result.results;
}

export async function createManagedUser(
  env: Env,
  emailInput: string,
  password: string,
  role: "admin" | "user",
  status: "pending" | "active",
  actorId: string
): Promise<{ id: string }> {
  const email = emailInput.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Invalid email");
  const passwordHash = await hashPassword(password);
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (id, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?)")
      .bind(id, email, passwordHash, role, status),
    env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, 'user.created', 'user', ?, ?)")
      .bind(crypto.randomUUID(), actorId, id, JSON.stringify({ email, role, status }))
  ]);
  return { id };
}

export async function setManagedUserStatus(
  env: Env,
  userId: string,
  status: "pending" | "active" | "blocked",
  actorId: string,
  actorRole: "owner" | "admin"
): Promise<void> {
  const target = await env.DB.prepare("SELECT id, role FROM users WHERE id = ? LIMIT 1")
    .bind(userId).first<{ id: string; role: string }>();
  if (!target) throw new Error("User not found");
  if (target.role === "owner") throw new Error("Owner status cannot be changed here");
  if (actorRole !== "owner" && target.role !== "user") throw new Error("Only the owner can change administrator status");
  if (target.id === actorId) throw new Error("Cannot change your own account status");
  const statements = [
    env.DB.prepare("UPDATE users SET status = ? WHERE id = ?").bind(status, userId)
  ];
  if (status !== "active") {
    statements.push(env.DB.prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
      .bind(new Date().toISOString(), userId));
  }
  statements.push(env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, 'user.status_changed', 'user', ?, ?)")
    .bind(crypto.randomUUID(), actorId, userId, JSON.stringify({ status, sessionsRevoked: status !== "active" })));
  await env.DB.batch(statements);
}
