import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const bundle = readFileSync(new URL("../recovery/worker.bundle.js", import.meta.url), "utf8");
const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
assert.equal(config.name, "azadv2ray-staging-recovery", "recovery worker name must remain isolated");
assert.equal(config.workers_dev, false, "recovery worker must not expose workers.dev");
assert.equal(config.d1_databases?.[0]?.database_id, "00000000-0000-0000-0000-000000000000", "remote D1 ID must remain a non-deployable placeholder");
assert.equal(config.triggers?.crons?.length ?? 0, 0, "no cron may be configured in the recovery-only worker");
console.log("PASS: isolated recovery config and non-deployable D1 placeholder");

const csp = bundle.match(/"content-security-policy":\s*"([^"]+)"/i)?.[1];
assert.ok(csp, "Missing Content-Security-Policy header");
assert.match(csp, /default-src 'none'/, "CSP must keep a deny-by-default baseline");
assert.match(csp, /frame-ancestors 'none'/, "CSP must prevent framing");
if (/\bunsafe-inline\b/.test(csp)) {
  console.warn("BLOCKER: CSP still allows unsafe-inline; production readiness is not established");
} else {
  console.log("PASS: CSP contains no unsafe-inline directive");
}

const checks = [
  ["secure session cookie", /HttpOnly; Secure; SameSite=Strict; Path=\//],
  ["same-origin POST protection", /same_origin_required/],
  ["bounded JSON body parser", /async function readJsonObject\(request, maxBytes = 8192\)/],
  ["bootstrap token minimum length", /configuredToken\.length < 32/],
  ["source license fail-closed guard", /!source\.enabled \|\| source\.licenseStatus !== "approved"/],
  ["private subscription cache policy", /no-store, private, max-age=0/],
  ["subscription no-index policy", /noindex, nofollow, noarchive/],
  ["protocol allowlist", /new Set\(\["vless", "trojan", "vmess", "ss", "socks", "socks4", "socks5", "socks5h", "http", "https"\]\)/]
];
for (const [name, pattern] of checks) {
  assert.match(bundle, pattern, "Missing invariant: " + name);
  console.log("PASS: " + name);
}
for (const [name, pattern] of [
  ["eval", /\beval\s*\(/],
  ["Function constructor", /new Function\s*\(/],
  ["HTML injection sinks", /\.innerHTML\b|\.insertAdjacentHTML\s*\(|\.outerHTML\s*=|document\.write\s*\(/],
  ["OS process execution", /child_process|Deno\.Command|Bun\.spawn/]
]) {
  assert.doesNotMatch(bundle, pattern, "Unexpected risky pattern: " + name);
  console.log("PASS: no " + name);
}
