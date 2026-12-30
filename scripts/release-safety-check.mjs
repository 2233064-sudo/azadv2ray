import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url);
const packageJson = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
const wrangler = readFileSync(new URL("wrangler.toml", root), "utf8");
const liveStaging = readFileSync(new URL("wrangler.staging-live.toml", root), "utf8");
const defaultConfig = wrangler.split("[env.staging]")[0] ?? "";
const source = readFileSync(new URL("src/index.ts", root), "utf8");
const bootstrap = readFileSync(new URL("src/modules/users/bootstrap.ts", root), "utf8");
const auth = readFileSync(new URL("src/modules/users/auth.ts", root), "utf8");
const workflow = readFileSync(new URL(".github/workflows/ci.yml", root), "utf8");
const discovery = readFileSync(new URL("src/modules/config-sources/discover.ts", root), "utf8");
const githubSource = readFileSync(new URL("src/modules/config-sources/github.ts", root), "utf8");
const sourceSync = readFileSync(new URL("src/modules/config-sources/sync.ts", root), "utf8");
const licenseEvidence = readFileSync(new URL("src/modules/config-sources/license-evidence.ts", root), "utf8");

assert.equal(packageJson.scripts["deploy:production"], undefined, "unguarded production deploy script must not exist");
assert.equal(packageJson.scripts["deploy:staging"], undefined, "unguarded staging deploy script must not exist");
assert.equal(packageJson.scripts["deploy:staging-live"], undefined, "live staging deploy script must not exist");
assert.match(packageJson.scripts["build:staging-live"] ?? "", /wrangler deploy --dry-run --config wrangler\.staging-live\.toml/, "live staging build must be dry-run only");
assert.match(defaultConfig, /name = "azadv2ray-dev"/, "default Worker must be development-only");
assert.match(defaultConfig, /workers_dev = false/, "default Worker must not expose workers.dev");
assert.match(defaultConfig, /database_id = "00000000-0000-0000-0000-000000000000"/, "default D1 must be a non-deployable placeholder");
assert.doesNotMatch(defaultConfig, /2db5d4a1-8171-40eb-8299-28f48fa84709/, "production D1 ID must not be in the default config");
const stagingConfig = wrangler.split("[env.staging]")[1] ?? "";
assert.match(stagingConfig, /name = "azadv2ray-staging-recovery"/, "staging build must target an isolated recovery Worker");
assert.match(stagingConfig, /workers_dev = false/, "recovery Worker must not expose workers.dev");
assert.match(stagingConfig, /database_id = "00000000-0000-0000-0000-000000000000"/, "recovery D1 must be a non-deployable placeholder");
assert.doesNotMatch(stagingConfig, /ce755d26-add1-4a45-95a6-3f97786b7b7d/, "live staging D1 ID must not be in recovery config");
assert.match(liveStaging, /name = "azadv2ray-staging"/, "live staging dry-run must target the verified staging Worker");
assert.match(liveStaging, /database_id = "ce755d26-add1-4a45-95a6-3f97786b7b7d"/, "live staging dry-run must bind the verified staging D1");
assert.match(liveStaging, /workers_dev = true/, "live staging config must match the existing workers.dev setting");
assert.ok(workflow.includes("npm run build:staging-live"), "CI must validate the live staging target with dry-run");
assert.ok(workflow.includes("node scripts/browser-live-smoke.mjs"), "CI must run read-only browser smoke against live staging");
assert.ok(!source.includes("script-src 'unsafe-inline'") && !source.includes("style-src 'unsafe-inline'"), "CSP must not allow unsafe-inline");
assert.ok(source.includes("script-src 'nonce-") && source.includes("style-src 'nonce-"), "CSP nonce must remain enabled");
assert.ok(bootstrap.includes(">= 5") && bootstrap.includes("datetime('now', '+15 minutes')"), "bootstrap lockout must remain enabled");
assert.ok(auth.includes('sha256("login-ip|"'), "login must retain the IP-wide rate-limit bucket");
const actionRefs = [...workflow.matchAll(/uses:\s+[^@\s]+@([^\s#]+)/g)].map(match => match[1]);
assert.ok(actionRefs.length > 0 && actionRefs.every(ref => /^[a-f0-9]{40}$/.test(ref)), "all GitHub Actions must be pinned to immutable commit SHAs");
assert.ok(workflow.includes("permissions:\n  contents: read"), "workflow default token permission must remain read-only");
function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = new URL(entry.name + (entry.isDirectory() ? "/" : ""), directory);
    return entry.isDirectory() ? walk(path) : path.pathname.endsWith(".ts") ? [path] : [];
  });
}
for (const file of walk(new URL("src/", root))) {
  const code = readFileSync(file, "utf8");
  const unsafeSinks = [".innerHTML", ".insertAdjacentHTML", ".outerHTML", "document.write(", "eval(", "new Function("];
  assert.ok(!unsafeSinks.some(sink => code.includes(sink)), "unsafe HTML/eval sink found in " + file.pathname);
}
assert.ok(githubSource.includes("const ALLOWED_REPOS = new Set("), "GitHub source repositories must remain allowlisted");
assert.ok(sourceSync.includes("row.license_evidence") && sourceSync.includes("row.license_reviewed_by"), "sync must independently enforce recorded license evidence and reviewer");
assert.ok(licenseEvidence.includes('url.protocol !== "https:"') && licenseEvidence.includes("url.username"), "license evidence must be a non-credentialed HTTPS reference");
assert.ok(discovery.includes('url.hostname !== "raw.githubusercontent.com"'), "source downloads must use the fixed raw GitHub host");
assert.ok(discovery.includes('redirect: "error"'), "source downloads must reject redirects");
console.log("PASS: release safety gates cover non-deployable defaults, isolated recovery, explicit staging dry-run, nonce CSP and authentication rate limits");
