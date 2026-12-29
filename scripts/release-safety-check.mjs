import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url);
const packageJson = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
const wrangler = readFileSync(new URL("wrangler.toml", root), "utf8");
const defaultConfig = wrangler.split("[env.staging]")[0] ?? "";

assert.equal(packageJson.scripts["deploy:production"], undefined, "unguarded production deploy script must not exist");
assert.equal(packageJson.scripts["deploy:staging"], undefined, "unguarded staging deploy script must not exist");
assert.match(defaultConfig, /name = "azadv2ray-dev"/, "default Worker must be development-only");
assert.match(defaultConfig, /workers_dev = false/, "default Worker must not expose workers.dev");
assert.match(defaultConfig, /database_id = "00000000-0000-0000-0000-000000000000"/, "default D1 must be a non-deployable placeholder");
assert.doesNotMatch(defaultConfig, /2db5d4a1-8171-40eb-8299-28f48fa84709/, "production D1 ID must not be in the default config");
const stagingConfig = wrangler.split("[env.staging]")[1] ?? "";
assert.match(stagingConfig, /name = "azadv2ray-staging-recovery"/, "staging build must target an isolated recovery Worker");
assert.match(stagingConfig, /workers_dev = false/, "recovery Worker must not expose workers.dev");
assert.match(stagingConfig, /database_id = "00000000-0000-0000-0000-000000000000"/, "recovery D1 must be a non-deployable placeholder");
assert.doesNotMatch(stagingConfig, /ce755d26-add1-4a45-95a6-3f97786b7b7d/, "live staging D1 ID must not be in recovery config");
console.log("PASS: default Wrangler target is isolated; deployment scripts remain disabled");
