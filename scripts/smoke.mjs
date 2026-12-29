import { spawn, spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const base = "http://127.0.0.1:8787";
const migration = spawnSync("npx", ["wrangler", "d1", "migrations", "apply", "azadv2ray-staging-db", "--local", "--force", "--config", "wrangler.jsonc"], {
  encoding: "utf8",
  timeout: 30_000,
  env: { ...process.env, CI: "1" }
});
if (migration.status !== 0) {
  throw new Error("Local D1 migration failed.\\n" + migration.stdout + "\\n" + migration.stderr);
}
const child = spawn("npx", ["wrangler", "dev", "--local", "--ip", "127.0.0.1", "--port", "8787"], {
  stdio: ["ignore", "pipe", "pipe"],
  detached: process.platform !== "win32",
  env: { ...process.env, CI: "1" }
});
let logs = "";
child.stdout.on("data", chunk => { logs += chunk.toString(); });
child.stderr.on("data", chunk => { logs += chunk.toString(); });

async function request(path) {
  return fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(3000) });
}

try {
  let health;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("Wrangler exited early.\n" + logs);
    try {
      const response = await request("/api/v1/health");
      if (response.status === 200) {
        health = await response.json();
        break;
      }
    } catch {}
    await delay(1000);
  }
  if (!health) throw new Error("Health endpoint did not become ready.\n" + logs);
  if (health.app !== "AZADV2RAY" || health.database !== "connected" || health.status !== "ok") {
    throw new Error("Unexpected health payload: " + JSON.stringify(health));
  }

  const home = await request("/");
  if (!home.ok || !(home.headers.get("content-type") || "").includes("text/html")) {
    throw new Error("Panel root route failed: HTTP " + home.status);
  }

  const sources = await request("/api/v1/sources");
  if (!sources.ok) throw new Error("Public sources route failed: HTTP " + sources.status + "\\n" + await sources.text() + "\\n" + logs);
  await sources.json();

  console.log("PASS: health + local D1 binding + panel root + public sources");
} finally {
  if (child.pid && process.platform !== "win32") {
    try { process.kill(-child.pid, "SIGTERM"); } catch {}
  } else {
    child.kill("SIGTERM");
  }
  await Promise.race([new Promise(resolve => child.once("exit", resolve)), delay(5000)]);
}
