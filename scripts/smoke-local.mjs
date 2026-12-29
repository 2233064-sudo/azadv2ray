import { spawn, spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tempDir = mkdtempSync(join(tmpdir(), "azadv2ray-ci-"));
const persistDir = join(tempDir, "d1-state");
const envFile = join(tempDir, ".dev.vars");
const bootstrapSecret = "ci-only-bootstrap-secret-not-for-production";
writeFileSync(envFile, "ADMIN_BOOTSTRAP_TOKEN=" + bootstrapSecret + "\n", { mode: 0o600 });

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let child;

try {
  const migration = spawnSync("npx", [
    "wrangler", "d1", "migrations", "apply", "azadv2ray-dev-db",
    "--local", "--force", "--persist-to", persistDir
  ], { stdio: "inherit" });
  if (migration.status !== 0) throw new Error("Local D1 migrations failed");

  child = spawn("npx", [
    "wrangler", "dev", "--local", "--persist-to", persistDir,
    "--env-file", envFile, "--ip", "127.0.0.1", "--port", "8787"
  ], { stdio: "inherit" });
  const base = "http://127.0.0.1:8787";

  async function request(path, init) {
    return fetch(base + path, init);
  }
  async function expectStatus(path, init, status) {
    const response = await request(path, init);
    assert.equal(response.status, status, path + " expected HTTP " + status + " but received " + response.status);
    return response;
  }

  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    if (child.exitCode !== null) throw new Error("wrangler dev exited before becoming ready");
    try {
      const response = await request("/api/v1/health");
      if (response.status === 200) { ready = true; break; }
    } catch { /* server is still starting */ }
    await pause(500);
  }
  assert.equal(ready, true, "local Worker did not become ready");

  const health = await (await expectStatus("/api/v1/health", undefined, 200)).json();
  assert.equal(health.status, "ok");
  assert.equal(health.database, "connected");

  const home = await expectStatus("/", undefined, 200);
  const html = await home.text();
  const csp = home.headers.get("content-security-policy") ?? "";
  const scriptNonce = /<script nonce="([^"]+)">/.exec(html)?.[1];
  const styleNonce = /<style nonce="([^"]+)">/.exec(html)?.[1];
  assert.ok(scriptNonce && styleNonce && scriptNonce === styleNonce);
  assert.ok(csp.includes("script-src 'nonce-" + scriptNonce + "'"));
  assert.ok(csp.includes("style-src 'nonce-" + styleNonce + "'"));
  assert.ok(!csp.includes("unsafe-inline"));

  const sources = await (await expectStatus("/api/v1/sources", undefined, 200)).json();
  assert.equal(sources.publishableCount, 0);
  assert.equal(sources.sources.length, 0);

  await expectStatus("/api/v1/auth/me", undefined, 401);
  await expectStatus("/api/v1/admin/overview", undefined, 401);
  await expectStatus("/api/v1/auth/login", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "{}"
  }, 415);
  await expectStatus("/api/v1/admin/users", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: "__Host-azadv2ray_session=fake-session-token",
      origin: "https://attacker.invalid"
    },
    body: "{}"
  }, 403);
  await expectStatus("/sub/invalid", undefined, 404);

  const bootstrapRequest = {
    method: "POST",
    headers: { "content-type": "application/json", "x-bootstrap-token": "wrong-ci-token", "cf-connecting-ip": "203.0.113.99" },
    body: JSON.stringify({ email: "ci-owner@example.invalid", password: "ci-only-password-never-used" })
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    await expectStatus("/api/v1/admin/bootstrap", bootstrapRequest, 401);
  }
  await expectStatus("/api/v1/admin/bootstrap", bootstrapRequest, 429);

  const bootstrapSuccess = await expectStatus("/api/v1/admin/bootstrap", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-bootstrap-token": bootstrapSecret
    },
    body: JSON.stringify({
      email: "ci-owner@example.invalid",
      password: "ci-only-owner-password-strong"
    })
  }, 201);
  assert.ok((await bootstrapSuccess.json()).userId);

  const ownerLogin = await expectStatus("/api/v1/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: "ci-owner@example.invalid",
      password: "ci-only-owner-password-strong"
    })
  }, 200);
  let ownerCookie = (ownerLogin.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  assert.ok(ownerCookie.startsWith("__Host-azadv2ray_session="));
  await expectStatus("/api/v1/auth/me", {
    headers: { cookie: ownerCookie }
  }, 200);

  await expectStatus("/api/v1/admin/users", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: ownerCookie,
      origin: "https://attacker.invalid"
    },
    body: JSON.stringify({
      email: "csrf-attack@example.invalid",
      password: "ci-only-user-password",
      role: "user",
      status: "pending"
    })
  }, 403);

  const createdUser = await expectStatus("/api/v1/admin/users", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: ownerCookie,
      origin: base
    },
    body: JSON.stringify({
      email: "csrf-allowed@example.invalid",
      password: "ci-only-user-password",
      role: "user",
      status: "pending"
    })
  }, 201);
  assert.ok((await createdUser.json()).userId);

  const changedPassword = await expectStatus("/api/v1/auth/change-password", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: ownerCookie,
      origin: base
    },
    body: JSON.stringify({
      currentPassword: "ci-only-owner-password-strong",
      newPassword: "ci-only-owner-password-rotated"
    })
  }, 200);
  ownerCookie = (changedPassword.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  assert.ok(ownerCookie.startsWith("__Host-azadv2ray_session="));
  await expectStatus("/api/v1/auth/me", {
    headers: { cookie: ownerCookie }
  }, 200);

  await expectStatus("/api/v1/auth/logout", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: ownerCookie,
      origin: base
    },
    body: "{}"
  }, 200);
  await expectStatus("/api/v1/auth/me", {
    headers: { cookie: ownerCookie }
  }, 401);

  const loginRequest = {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "ci-login@example.invalid", password: "wrong-ci-password" })
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    await expectStatus("/api/v1/auth/login", loginRequest, 401);
  }
  await expectStatus("/api/v1/auth/login", loginRequest, 429);

  console.log("PASS: isolated local D1 migrations, Worker HTTP, nonce CSP, valid-session CSRF, bootstrap/login lockouts, owner lifecycle and IP-wide login throttling");
} finally {
  if (child && child.exitCode === null) {
    child.kill("SIGTERM");
    await Promise.race([
      new Promise(resolve => child.once("exit", resolve)),
      pause(5000)
    ]);
  }
  rmSync(tempDir, { recursive: true, force: true });
}
