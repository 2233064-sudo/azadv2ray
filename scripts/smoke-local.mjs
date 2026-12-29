import { spawn, spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const migration = spawnSync("npx", [
  "wrangler", "d1", "migrations", "apply", "azadv2ray-dev-db", "--local", "--force"
], { stdio: "inherit" });
if (migration.status !== 0) throw new Error("Local D1 migrations failed");

const child = spawn("npx", [
  "wrangler", "dev", "--local", "--ip", "127.0.0.1", "--port", "8787"
], { stdio: "inherit" });
const base = "http://127.0.0.1:8787";
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function request(path, init) {
  return fetch(base + path, init);
}
async function expectStatus(path, init, status) {
  const response = await request(path, init);
  assert.equal(response.status, status, path + " expected HTTP " + status + " but received " + response.status);
  return response;
}

try {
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
  await expectStatus("/api/v1/admin/bootstrap", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "ci@example.invalid", password: "never-used-test-password" })
  }, 401);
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

  console.log("PASS: local D1 migrations, Worker health, CSP nonce, public source list and unauthenticated route guards");
} finally {
  child.kill("SIGTERM");
  await Promise.race([
    new Promise(resolve => child.once("exit", resolve)),
    pause(5000)
  ]);
}
