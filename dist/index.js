var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/security/password.ts
var ITERATIONS = 31e4;
var KEY_LENGTH = 256;
function toBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
__name(toBase64, "toBase64");
function fromBase64(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}
__name(fromBase64, "fromBase64");
async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt).buffer, iterations }, key, KEY_LENGTH);
  return new Uint8Array(bits);
}
__name(derive, "derive");
function constantTimeEqual(a, b) {
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) diff |= (a[i % (a.length || 1)] ?? 0) ^ (b[i % (b.length || 1)] ?? 0);
  return diff === 0;
}
__name(constantTimeEqual, "constantTimeEqual");
async function hashPassword(password) {
  if (password.length < 12 || password.length > 256) throw new Error("Password must contain 12 to 256 characters");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derive(password, salt, ITERATIONS);
  return `pbkdf2-sha256$${ITERATIONS}$${toBase64(salt)}$${toBase64(derived)}`;
}
__name(hashPassword, "hashPassword");
async function verifyPassword(password, encoded) {
  const parts = encoded.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2-sha256") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1e5 || iterations > 1e6) return false;
  try {
    const salt = fromBase64(parts[2] ?? "");
    const expected = fromBase64(parts[3] ?? "");
    if (salt.length !== 16 || expected.length !== KEY_LENGTH / 8) return false;
    const actual = await derive(password, salt, iterations);
    return constantTimeEqual(actual, expected);
  } catch {
    return false;
  }
}
__name(verifyPassword, "verifyPassword");

// src/modules/users/bootstrap.ts
function safeTokenMatch(expected, provided) {
  const a = new TextEncoder().encode(expected);
  const b = new TextEncoder().encode(provided);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}
__name(safeTokenMatch, "safeTokenMatch");
async function bootstrapOwner(env, input) {
  const configuredToken = env.ADMIN_BOOTSTRAP_TOKEN;
  if (!configuredToken || configuredToken.length < 32 || input.bootstrapToken.length > 1024 || !safeTokenMatch(configuredToken, input.bootstrapToken)) {
    throw new Error("Bootstrap authorization failed");
  }
  const email = input.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Invalid email");
  const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM users").first();
  if ((count?.count ?? 0) !== 0) throw new Error("Bootstrap is already closed");
  const passwordHash = await hashPassword(input.password);
  const userId = crypto.randomUUID();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (id, email, password_hash, role, status) VALUES (?, ?, ?, 'owner', 'active')").bind(userId, email, passwordHash),
    env.DB.prepare("INSERT INTO audit_logs (id, action, target_type, target_id, metadata_json, created_at) VALUES (?, 'owner.bootstrap', 'user', ?, ?, ?)").bind(crypto.randomUUID(), userId, JSON.stringify({ email }), now)
  ]);
  return { userId };
}
__name(bootstrapOwner, "bootstrapOwner");

// src/modules/config-sources/admin.ts
function canEnableSource(licenseStatus, evidence) {
  return licenseStatus === "approved" && typeof evidence === "string" && evidence.trim().length >= 10;
}
__name(canEnableSource, "canEnableSource");
async function listManagedSources(env) {
  const result = await env.DB.prepare(
    "SELECT id, name, repository, branch, enabled, license_status, license_evidence, license_reviewed_at, priority, last_checked_at, last_success_at, last_error FROM sources ORDER BY priority ASC, name ASC"
  ).all();
  return result.results;
}
__name(listManagedSources, "listManagedSources");
async function approveSourceLicense(env, sourceId, evidence, reviewerId) {
  const cleanEvidence = evidence.trim();
  if (cleanEvidence.length < 10 || cleanEvidence.length > 2e3) throw new Error("License evidence must contain 10 to 2000 characters");
  const source = await env.DB.prepare("SELECT id FROM sources WHERE id = ? LIMIT 1").bind(sourceId).first();
  if (!source) throw new Error("Source not found");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE sources SET license_status = 'approved', license_evidence = ?, license_reviewed_at = ?, license_reviewed_by = ?, enabled = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(cleanEvidence, now, reviewerId, sourceId),
    env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, 'source.license_approved', 'source', ?, ?)").bind(crypto.randomUUID(), reviewerId, sourceId, JSON.stringify({ evidence: cleanEvidence }))
  ]);
}
__name(approveSourceLicense, "approveSourceLicense");
async function setSourceEnabled(env, sourceId, enabled, actorId) {
  const source = await env.DB.prepare(
    "SELECT id, license_status, license_evidence FROM sources WHERE id = ? LIMIT 1"
  ).bind(sourceId).first();
  if (!source) throw new Error("Source not found");
  if (enabled && !canEnableSource(source.license_status, source.license_evidence)) {
    throw new Error("Source cannot be enabled without approved license evidence");
  }
  await env.DB.batch([
    env.DB.prepare("UPDATE sources SET enabled = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(enabled ? 1 : 0, sourceId),
    env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, ?, 'source', ?, ?)").bind(crypto.randomUUID(), actorId, enabled ? "source.enabled" : "source.disabled", sourceId, JSON.stringify({ enabled }))
  ]);
}
__name(setSourceEnabled, "setSourceEnabled");

// src/modules/config-engine/parse.ts
var ALLOWED = /* @__PURE__ */ new Set(["vless", "trojan", "vmess", "ss", "socks", "http", "https"]);
function decodeBase64(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  try {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("Invalid base64 payload");
  }
}
__name(decodeBase64, "decodeBase64");
function validHostPort(host, portValue) {
  const hostname = typeof host === "string" ? host.trim() : "";
  const port = Number(portValue);
  if (!hostname || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid host or port");
  return { host: hostname, port };
}
__name(validHostPort, "validHostPort");
function parseConfigUri(input) {
  const value = input.trim();
  if (value.length < 8 || value.length > 8192) throw new Error("URI length outside allowed bounds");
  const match = /^([a-z][a-z0-9+.-]*):\/\//i.exec(value);
  if (!match) throw new Error("Missing URI scheme");
  const scheme = match[1];
  if (!scheme) throw new Error("Missing URI scheme");
  const protocol = scheme.toLowerCase();
  if (!ALLOWED.has(protocol)) throw new Error("Unsupported protocol");
  if (protocol === "vmess") {
    const payload = value.slice(value.indexOf("://") + 3).split(/[?#]/)[0];
    if (!payload) throw new Error("Missing encoded payload");
    let config;
    try {
      config = JSON.parse(decodeBase64(payload));
    } catch {
      throw new Error("Invalid VMess payload");
    }
    if (!config || typeof config !== "object") throw new Error("Invalid VMess payload");
    const record = config;
    if (typeof record.id !== "string" || !record.id.trim()) throw new Error("VMess UUID is missing");
    return { protocol, uri: value, ...validHostPort(record.add, record.port) };
  }
  if (protocol === "ss") {
    const payload = value.slice(value.indexOf("://") + 3).split(/[?#]/)[0];
    if (!payload) throw new Error("Missing Shadowsocks payload");
    let hostPort = payload;
    if (!payload.includes("@")) {
      const decoded = decodeBase64(payload);
      const separator = decoded.lastIndexOf("@");
      if (separator < 1 || !decoded.slice(0, separator).trim()) throw new Error("Invalid Shadowsocks credentials");
      hostPort = decoded.slice(separator + 1);
    } else {
      const separator = payload.lastIndexOf("@");
      if (separator < 1 || !payload.slice(0, separator).trim()) throw new Error("Invalid Shadowsocks credentials");
    }
    let parsed2;
    try {
      parsed2 = new URL("ss://" + hostPort);
    } catch {
      throw new Error("Malformed Shadowsocks endpoint");
    }
    return { protocol, uri: value, ...validHostPort(parsed2.hostname, parsed2.port) };
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("Malformed URI");
  }
  if (!parsed.hostname || !parsed.port) throw new Error("Host and explicit port are required");
  const port = Number(parsed.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid port");
  if (parsed.username === "" && protocol !== "http" && protocol !== "https" && protocol !== "socks") {
    throw new Error("Required credential is missing");
  }
  return { protocol, uri: value, host: parsed.hostname, port };
}
__name(parseConfigUri, "parseConfigUri");
async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256, "sha256");

// src/modules/config-engine/extract.ts
var URI_PATTERN = /(?:vless|trojan|vmess|ss|socks|https?):\/\/[^\s"'<>]+/gi;
var TRAILING_PUNCTUATION = /[),.;\]}]+$/;
function extractConfigUris(content, maxResults = 500) {
  if (content.length > 1e6) throw new Error("Source content exceeds the 1 MB processing limit");
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > 5e3) {
    throw new Error("Invalid extraction result limit");
  }
  const found = /* @__PURE__ */ new Map();
  for (const match of content.matchAll(URI_PATTERN)) {
    const uri = match[0].replace(TRAILING_PUNCTUATION, "");
    if (found.has(uri)) continue;
    try {
      const parsed = parseConfigUri(uri);
      found.set(uri, { uri, protocol: parsed.protocol });
      if (found.size >= maxResults) break;
    } catch {
    }
  }
  return [...found.values()];
}
__name(extractConfigUris, "extractConfigUris");

// src/modules/config-sources/github.ts
var API = "https://api.github.com";
var RAW = "https://raw.githubusercontent.com";
var ALLOWED_REPOS = /* @__PURE__ */ new Set([
  "aradava/proxy-atlas",
  "AzadNetCH/Clash",
  "panel-zeus/Z-E-U-S"
]);
var DATA_EXTENSIONS = /\.(txt|json|csv|yaml|yml|conf|list)$/i;
function safeRepo(repo) {
  if (!ALLOWED_REPOS.has(repo)) throw new Error("Repository is not allowlisted");
  return repo;
}
__name(safeRepo, "safeRepo");
async function listRepositoryDataFiles(repo, branch = "main", token) {
  safeRepo(repo);
  if (!/^[A-Za-z0-9._/-]{1,100}$/.test(branch) || branch.includes("..")) throw new Error("Invalid branch");
  const headers = {
    "Accept": "application/vnd.github+json",
    "User-Agent": "AZADV2RAY-Source-Manager",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API}/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, {
    headers,
    signal: AbortSignal.timeout(12e3)
  });
  if (!response.ok) throw new Error(`GitHub tree request failed: ${response.status}`);
  const data = await response.json();
  if (data.truncated) throw new Error("Repository tree truncated; refusing incomplete inventory");
  return (data.tree ?? []).filter((f) => f.type === "blob" && DATA_EXTENSIONS.test(f.path)).map((f) => ({
    ...f,
    download_url: `${RAW}/${repo}/${encodeURIComponent(branch)}/${f.path.split("/").map(encodeURIComponent).join("/")}`
  }));
}
__name(listRepositoryDataFiles, "listRepositoryDataFiles");

// src/modules/config-sources/discover.ts
function countryCodeFromSourcePath(path) {
  const match = /^results\/countries\/([A-Z]{2})\//.exec(path) ?? /^(?:proxy|proxy_vip)\/([A-Z]{2})\.txt$/.exec(path);
  const code = match?.[1];
  if (!code) return "ZZ";
  const name = new Intl.DisplayNames(["fa"], { type: "region" }).of(code);
  return name && name !== code ? code : "ZZ";
}
__name(countryCodeFromSourcePath, "countryCodeFromSourcePath");
function countryNameFromCode(code) {
  if (code === "ZZ") return "\u0646\u0627\u0645\u0634\u062E\u0635";
  const name = new Intl.DisplayNames(["fa"], { type: "region" }).of(code);
  return name && name !== code ? name : "\u0646\u0627\u0645\u0634\u062E\u0635";
}
__name(countryNameFromCode, "countryNameFromCode");
var MAX_FILES_PER_SYNC = 50;
var MAX_FILE_BYTES = 1e6;
function selectFilesForSync(files, history, limit = MAX_FILES_PER_SYNC) {
  const fetchedAt = new Map(history.map((item) => [item.path, item.last_fetched_at ? Date.parse(item.last_fetched_at) || 0 : 0]));
  return [...files].sort((a, b) => {
    const ageA = fetchedAt.get(a.path) ?? 0;
    const ageB = fetchedAt.get(b.path) ?? 0;
    return ageA - ageB || a.path.localeCompare(b.path);
  }).slice(0, limit);
}
__name(selectFilesForSync, "selectFilesForSync");
async function discoverSourceData(source, token, history = []) {
  if (!source.enabled || source.licenseStatus !== "approved") {
    throw new Error("Source is disabled or its license is not approved");
  }
  const files = await listRepositoryDataFiles(source.repository, source.branch, token);
  const selectedFiles = selectFilesForSync(files, history);
  const configs = [];
  const fetchedFiles = [];
  for (const file of selectedFiles) {
    if (configs.length >= 400) break;
    if (file.size < 1 || file.size > MAX_FILE_BYTES || !file.download_url) continue;
    const url = new URL(file.download_url);
    if (url.protocol !== "https:" || url.hostname !== "raw.githubusercontent.com") {
      throw new Error("Untrusted source download URL");
    }
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(12e3),
      headers: { "User-Agent": "AZADV2RAY-Source-Manager" }
    });
    if (!response.ok) continue;
    const declaredLength = Number(response.headers.get("content-length") ?? "0");
    if (declaredLength > MAX_FILE_BYTES) continue;
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > MAX_FILE_BYTES) continue;
    fetchedFiles.push({
      sourcePath: file.path,
      sourceFileSha: file.sha,
      sourceFileSize: bytes.byteLength,
      rawUrl: file.download_url
    });
    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    for (const config of extractConfigUris(text, Math.min(500, 400 - configs.length))) {
      if (configs.length >= 400) break;
      configs.push({
        ...config,
        sourceId: source.id,
        sourceRepository: source.repository,
        sourcePath: file.path,
        sourceFileSha: file.sha,
        sourceFileSize: bytes.byteLength,
        rawUrl: file.download_url,
        countryCode: countryCodeFromSourcePath(file.path)
      });
    }
  }
  const unique = /* @__PURE__ */ new Map();
  for (const item of configs) if (!unique.has(item.uri)) unique.set(item.uri, item);
  return { configs: [...unique.values()], files: fetchedFiles };
}
__name(discoverSourceData, "discoverSourceData");

// src/modules/config-sources/sync.ts
async function syncApprovedSource(env, sourceId) {
  const row = await env.DB.prepare(
    "SELECT id, name, repository, branch, enabled, license_status, priority FROM sources WHERE id = ? LIMIT 1"
  ).bind(sourceId).first();
  if (!row) throw new Error("Source not found");
  const source = {
    id: row.id,
    name: row.name,
    repository: row.repository,
    branch: row.branch,
    enabled: row.enabled === 1,
    licenseStatus: row.license_status,
    priority: row.priority
  };
  if (!source.enabled || source.licenseStatus !== "approved") {
    throw new Error("Source is disabled or its license is not approved");
  }
  const syncId = crypto.randomUUID();
  const startedAt = (/* @__PURE__ */ new Date()).toISOString();
  await env.DB.prepare(
    "INSERT INTO source_sync_history (id, source_id, started_at, status, summary) VALUES (?, ?, ?, 'running', ?)"
  ).bind(syncId, sourceId, startedAt, "Source discovery started").run();
  try {
    const fileHistory = await env.DB.prepare(
      "SELECT path, last_fetched_at FROM source_files WHERE source_id = ?"
    ).bind(sourceId).all();
    const discovery = await discoverSourceData(source, env.GITHUB_TOKEN, fileHistory.results);
    const discovered = discovery.configs.slice(0, 400);
    const fileIds = /* @__PURE__ */ new Map();
    const countries = /* @__PURE__ */ new Map();
    for (const file of discovery.files) {
      if (fileIds.has(file.sourcePath)) continue;
      const fileId = "sf_" + await sha256(sourceId + "|" + file.sourcePath);
      const fetchedAt = (/* @__PURE__ */ new Date()).toISOString();
      await env.DB.prepare(`
        INSERT INTO source_files (id, source_id, path, raw_url, content_sha, size_bytes, status, last_fetched_at)
        VALUES (?, ?, ?, ?, ?, ?, 'fetched', ?)
        ON CONFLICT(source_id, path) DO UPDATE SET
          raw_url = excluded.raw_url,
          content_sha = excluded.content_sha,
          size_bytes = excluded.size_bytes,
          status = 'fetched',
          last_fetched_at = excluded.last_fetched_at,
          last_error = NULL
      `).bind(fileId, sourceId, file.sourcePath, file.rawUrl, file.sourceFileSha, file.sourceFileSize, fetchedAt).run();
      const saved = await env.DB.prepare("SELECT id FROM source_files WHERE source_id = ? AND path = ? LIMIT 1").bind(sourceId, file.sourcePath).first();
      if (!saved) throw new Error("Source file inventory could not be persisted");
      fileIds.set(file.sourcePath, saved.id);
    }
    for (const item of discovered) {
      if (item.countryCode !== "ZZ") countries.set(item.countryCode, countryNameFromCode(item.countryCode));
    }
    const statements = [];
    for (const [code, name] of countries) {
      statements.push(env.DB.prepare("INSERT OR IGNORE INTO countries (code, name, enabled) VALUES (?, ?, 0)").bind(code, name));
    }
    for (const item of discovered) {
      const hash = await sha256(item.uri);
      const fileId = fileIds.get(item.sourcePath);
      statements.push(env.DB.prepare(
        "INSERT OR IGNORE INTO configs (id, config_hash, protocol, uri, country_code, tier, source_id, source_file_id, status) VALUES (?, ?, ?, ?, ?, 'public', ?, ?, 'review')"
      ).bind(crypto.randomUUID(), hash, item.protocol, item.uri, item.countryCode, sourceId, fileId ?? null));
    }
    const finishedAt = (/* @__PURE__ */ new Date()).toISOString();
    statements.push(env.DB.prepare(
      "UPDATE source_sync_history SET finished_at = ?, status = 'completed', discovered_count = ?, fetched_count = ?, summary = ? WHERE id = ?"
    ).bind(finishedAt, discovered.length, discovery.files.length, "Source file inventory persisted; configs stored as review; country metadata is source-path-derived; no connection health asserted", syncId));
    const results = await env.DB.batch(statements);
    const inserted = results.slice(countries.size, countries.size + discovered.length).reduce((sum, result) => sum + (result.meta.changes ?? 0), 0);
    await env.DB.prepare(
      "UPDATE sources SET last_checked_at = ?, last_success_at = ?, last_error = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(finishedAt, finishedAt, sourceId).run();
    return { sourceId, discovered: discovered.length, inserted, filesFetched: discovery.files.length, status: "completed" };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "Unknown sync error";
    await env.DB.prepare(
      "UPDATE source_sync_history SET finished_at = ?, status = 'failed', error_count = 1, summary = ? WHERE id = ?"
    ).bind((/* @__PURE__ */ new Date()).toISOString(), message, syncId).run();
    await env.DB.prepare(
      "UPDATE sources SET last_checked_at = ?, last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind((/* @__PURE__ */ new Date()).toISOString(), message, sourceId).run();
    throw error;
  }
}
__name(syncApprovedSource, "syncApprovedSource");

// src/modules/config-engine/admin.ts
var CONFIG_STATUSES = /* @__PURE__ */ new Set(["quarantined", "review", "invalid", "expired", "healthy"]);
function normalizeConfigStatus(value) {
  if (!value) return "review";
  if (!CONFIG_STATUSES.has(value)) throw new Error("Invalid config status filter");
  return value;
}
__name(normalizeConfigStatus, "normalizeConfigStatus");
async function getAdminOverview(env) {
  const queries = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS count FROM sources").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM sources WHERE enabled = 1 AND license_status = 'approved'").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM configs").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM configs WHERE status = 'review'").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM configs WHERE status = 'healthy'").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM users").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM source_sync_history WHERE status = 'failed'").first()
  ]);
  return {
    sources: queries[0]?.count ?? 0,
    enabledSources: queries[1]?.count ?? 0,
    configs: queries[2]?.count ?? 0,
    reviewConfigs: queries[3]?.count ?? 0,
    healthyConfigs: queries[4]?.count ?? 0,
    users: queries[5]?.count ?? 0,
    failedSyncs: queries[6]?.count ?? 0
  };
}
__name(getAdminOverview, "getAdminOverview");
async function listConfigReview(env, statusInput) {
  const status = normalizeConfigStatus(statusInput);
  const result = await env.DB.prepare(
    "SELECT id, protocol, country_code, status, source_id, created_at FROM configs WHERE status = ? ORDER BY created_at DESC LIMIT 200"
  ).bind(status).all();
  return result.results;
}
__name(listConfigReview, "listConfigReview");
async function listCountryStats(env) {
  const result = await env.DB.prepare(
    "SELECT c.code, c.name, c.enabled, COUNT(cfg.id) AS config_count FROM countries c LEFT JOIN configs cfg ON cfg.country_code = c.code GROUP BY c.code, c.name, c.enabled ORDER BY c.name"
  ).all();
  return result.results;
}
__name(listCountryStats, "listCountryStats");
async function setCountryEnabled(env, code, enabled) {
  if (!/^[A-Z]{2}$/.test(code)) throw new Error("Invalid country code");
  const result = await env.DB.prepare("UPDATE countries SET enabled = ?, updated_at = CURRENT_TIMESTAMP WHERE code = ?").bind(enabled ? 1 : 0, code).run();
  if ((result.meta.changes ?? 0) === 0) throw new Error("Country not found");
}
__name(setCountryEnabled, "setCountryEnabled");

// src/security/session.ts
var SESSION_TTL_SECONDS = 12 * 60 * 60;
async function createSession(env, userId) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1e3).toISOString();
  await env.DB.prepare(
    "INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)"
  ).bind(crypto.randomUUID(), userId, await sha256(token), expiresAt).run();
  return { token, expiresAt };
}
__name(createSession, "createSession");
async function getSessionUser(env, token) {
  if (token.length < 32 || token.length > 128) return null;
  const row = await env.DB.prepare(
    "SELECT u.id, u.role, u.status FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ? LIMIT 1"
  ).bind(await sha256(token), (/* @__PURE__ */ new Date()).toISOString()).first();
  return row?.status === "active" ? row : null;
}
__name(getSessionUser, "getSessionUser");
async function revokeSession(env, token) {
  if (token.length < 32 || token.length > 128) return;
  await env.DB.prepare(
    "UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL"
  ).bind((/* @__PURE__ */ new Date()).toISOString(), await sha256(token)).run();
}
__name(revokeSession, "revokeSession");

// src/modules/users/auth.ts
var DUMMY_HASH = "pbkdf2-sha256$310000$AQEBAQEBAQEBAQEBAQEBAQ$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
async function login(env, emailInput, password, clientAddress) {
  const email = emailInput.trim().toLowerCase();
  if (email.length > 254 || password.length > 256 || !email) throw new Error("Invalid credentials");
  const rateKey = await sha256(clientAddress.slice(0, 128) + "|" + email);
  const rate = await env.DB.prepare(
    "SELECT blocked_until FROM auth_rate_limits WHERE key_hash = ? LIMIT 1"
  ).bind(rateKey).first();
  if (rate?.blocked_until && Date.parse(rate.blocked_until) > Date.now()) {
    throw new Error("Too many attempts. Try again later.");
  }
  const user = await env.DB.prepare(
    "SELECT id, password_hash, role, status FROM users WHERE email = ? LIMIT 1"
  ).bind(email).first();
  const hash = user?.password_hash ?? DUMMY_HASH;
  const passwordValid = await verifyPassword(password, hash);
  if (!user || !passwordValid || user.status !== "active" || !user.password_hash) {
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
    `).bind(rateKey, (/* @__PURE__ */ new Date()).toISOString()).run();
    throw new Error("Invalid credentials");
  }
  await env.DB.prepare("DELETE FROM auth_rate_limits WHERE key_hash = ?").bind(rateKey).run();
  await env.DB.prepare("UPDATE users SET last_active_at = ? WHERE id = ?").bind((/* @__PURE__ */ new Date()).toISOString(), user.id).run();
  return createSession(env, user.id);
}
__name(login, "login");
async function changeOwnPassword(env, userId, currentPassword, newPassword) {
  if (!currentPassword || currentPassword.length > 256) throw new Error("Current password is incorrect");
  const user = await env.DB.prepare("SELECT password_hash FROM users WHERE id = ? LIMIT 1").bind(userId).first();
  if (!user?.password_hash || !await verifyPassword(currentPassword, user.password_hash)) {
    throw new Error("Current password is incorrect");
  }
  const nextHash = await hashPassword(newPassword);
  await env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(nextHash, userId).run();
  await env.DB.prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").bind((/* @__PURE__ */ new Date()).toISOString(), userId).run();
  return createSession(env, userId);
}
__name(changeOwnPassword, "changeOwnPassword");
async function currentUser(env, token) {
  return getSessionUser(env, token);
}
__name(currentUser, "currentUser");
async function logout(env, token) {
  return revokeSession(env, token);
}
__name(logout, "logout");
function sessionCookie(token, maxAge = 43200) {
  return `azadv2ray_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}
__name(sessionCookie, "sessionCookie");
function clearSessionCookie() {
  return "azadv2ray_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0";
}
__name(clearSessionCookie, "clearSessionCookie");
function readSessionCookie(request) {
  const cookie = request.headers.get("cookie") ?? "";
  const pair = cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith("azadv2ray_session="));
  return pair?.slice("azadv2ray_session=".length) ?? "";
}
__name(readSessionCookie, "readSessionCookie");

// src/modules/users/admin.ts
async function listManagedUsers(env) {
  const result = await env.DB.prepare(
    "SELECT id, email, role, status, created_at, last_active_at FROM users ORDER BY created_at DESC LIMIT 500"
  ).all();
  return result.results;
}
__name(listManagedUsers, "listManagedUsers");
async function createManagedUser(env, emailInput, password, role, status, actorId) {
  const email = emailInput.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Invalid email");
  const passwordHash = await hashPassword(password);
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (id, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?)").bind(id, email, passwordHash, role, status),
    env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, 'user.created', 'user', ?, ?)").bind(crypto.randomUUID(), actorId, id, JSON.stringify({ email, role, status }))
  ]);
  return { id };
}
__name(createManagedUser, "createManagedUser");
async function setManagedUserStatus(env, userId, status, actorId, actorRole) {
  const target = await env.DB.prepare("SELECT id, role FROM users WHERE id = ? LIMIT 1").bind(userId).first();
  if (!target) throw new Error("User not found");
  if (target.role === "owner") throw new Error("Owner status cannot be changed here");
  if (actorRole !== "owner" && target.role !== "user") throw new Error("Only the owner can change administrator status");
  if (target.id === actorId) throw new Error("Cannot change your own account status");
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET status = ? WHERE id = ?").bind(status, userId),
    env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, 'user.status_changed', 'user', ?, ?)").bind(crypto.randomUUID(), actorId, userId, JSON.stringify({ status }))
  ]);
}
__name(setManagedUserStatus, "setManagedUserStatus");

// src/modules/subscriptions/service.ts
function formatSubscription(uris, format) {
  if (format === "json") return { body: JSON.stringify({ configs: uris }), contentType: "application/json; charset=utf-8" };
  const joined = uris.join("\n");
  if (format === "base64") {
    const bytes = new TextEncoder().encode(joined);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return { body: btoa(binary), contentType: "text/plain; charset=utf-8" };
  }
  return { body: joined, contentType: "text/plain; charset=utf-8" };
}
__name(formatSubscription, "formatSubscription");
async function issueSubscription(env, input) {
  if (!Number.isInteger(input.maxConfigs) || input.maxConfigs < 1 || input.maxConfigs > 500) {
    throw new Error("maxConfigs must be between 1 and 500");
  }
  if (!["txt", "base64", "json"].includes(input.format)) throw new Error("Unsupported subscription format");
  if (input.expiresAt && (!Number.isFinite(Date.parse(input.expiresAt)) || Date.parse(input.expiresAt) <= Date.now() || Date.parse(input.expiresAt) > Date.now() + 366 * 864e5)) {
    throw new Error("Invalid subscription expiry");
  }
  const user = await env.DB.prepare("SELECT id, status FROM users WHERE id = ? LIMIT 1").bind(input.userId).first();
  if (!user || user.status !== "active") throw new Error("Active user not found");
  const random = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...random)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO subscriptions (id, user_id, token_hash, format, max_configs, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, input.userId, await sha256(token), input.format, input.maxConfigs, input.expiresAt),
    env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, 'subscription.issued', 'subscription', ?, ?)").bind(crypto.randomUUID(), input.actorId, id, JSON.stringify({ userId: input.userId, format: input.format, maxConfigs: input.maxConfigs, expiresAt: input.expiresAt }))
  ]);
  return { id, token, urlPath: "/sub/" + token };
}
__name(issueSubscription, "issueSubscription");
async function revokeSubscription(env, subscriptionId, actorId) {
  const result = await env.DB.prepare("UPDATE subscriptions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind((/* @__PURE__ */ new Date()).toISOString(), subscriptionId).run();
  if ((result.meta.changes ?? 0) === 0) throw new Error("Subscription not found or already revoked");
  await env.DB.prepare("INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id) VALUES (?, ?, 'subscription.revoked', 'subscription', ?)").bind(crypto.randomUUID(), actorId, subscriptionId).run();
}
__name(revokeSubscription, "revokeSubscription");
async function renderSubscription(env, token) {
  if (token.length < 40 || token.length > 128) return null;
  const subscription = await env.DB.prepare(
    "SELECT s.id, s.user_id, s.format, s.max_configs, s.expires_at, s.revoked_at, u.status AS user_status FROM subscriptions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? LIMIT 1"
  ).bind(await sha256(token)).first();
  if (!subscription || subscription.revoked_at || subscription.user_status !== "active") return null;
  if (subscription.expires_at && Date.parse(subscription.expires_at) <= Date.now()) return null;
  const result = await env.DB.prepare(
    "SELECT cfg.uri FROM configs cfg JOIN countries c ON c.code = cfg.country_code WHERE cfg.status = 'healthy' AND c.enabled = 1 ORDER BY cfg.created_at DESC LIMIT ?"
  ).bind(subscription.max_configs).all();
  const uris = result.results.map((row) => row.uri);
  if (!uris.length) return { body: "", contentType: "text/plain; charset=utf-8" };
  return formatSubscription(uris, subscription.format);
}
__name(renderSubscription, "renderSubscription");
async function listSubscriptions(env) {
  const result = await env.DB.prepare(
    "SELECT s.id, s.user_id, u.email, s.format, s.max_configs, s.expires_at, s.revoked_at, s.created_at FROM subscriptions s JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC LIMIT 500"
  ).all();
  return result.results;
}
__name(listSubscriptions, "listSubscriptions");

// src/modules/config-sources/registry.ts
var SOURCE_REGISTRY = [
  {
    id: "proxy-atlas",
    name: "Proxy Atlas",
    repository: "aradava/proxy-atlas",
    branch: "main",
    licenseStatus: "unknown",
    enabled: false,
    priority: 20
  },
  {
    id: "azadnet-clash",
    name: "AzadNet Clash",
    repository: "AzadNetCH/Clash",
    branch: "main",
    licenseStatus: "unknown",
    enabled: false,
    priority: 30
  },
  {
    id: "zeus",
    name: "ZEUS",
    repository: "panel-zeus/Z-E-U-S",
    branch: "main",
    licenseStatus: "restricted",
    enabled: false,
    priority: 90
  }
];
function publishableSources() {
  return SOURCE_REGISTRY.filter((s) => s.enabled && s.licenseStatus === "approved").sort((a, b) => a.priority - b.priority);
}
__name(publishableSources, "publishableSources");

// src/index.ts
var JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" };
function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extraHeaders } });
}
__name(json, "json");
function html() {
  const page = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><title>AZADV2RAY | \u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A</title>
<style>
:root{font-family:Tahoma,Arial,sans-serif;color-scheme:dark;background:#0b1220;color:#f5f7fb;font-size:18px}
*{box-sizing:border-box}body{margin:0;background:#0b1220;color:#f5f7fb;line-height:1.7}
main{width:min(980px,100%);margin:auto;padding:20px}
h1{font-size:clamp(25px,5vw,36px);margin:8px 0}h2{font-size:24px;margin:0 0 12px}
p{margin:8px 0}.muted{color:#bdc9da}.card{background:#152238;border:1px solid #34445f;border-radius:16px;padding:20px;margin:16px 0}
input,textarea,button{font:inherit;border-radius:10px;width:100%;padding:13px;margin:6px 0}
input,textarea{background:#0d1728;color:#fff;border:1px solid #62728c}
button{border:0;background:#2563eb;color:#fff;font-weight:bold;cursor:pointer;min-height:50px}
button.secondary{background:#34445f}button.danger{background:#9f3030}
label{display:block;font-weight:bold;margin-top:8px}.status{padding:10px;border-radius:10px;background:#243550;margin:12px 0;white-space:pre-wrap}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}
.source{border:1px solid #465a78;border-radius:12px;padding:14px;margin:12px 0;background:#101c30}
.source h3{margin:0 0 6px;font-size:21px;overflow-wrap:anywhere}
small{color:#c3cede;overflow-wrap:anywhere}.hidden{display:none!important}
.actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
a{color:#9bc5ff}button:focus,input:focus,textarea:focus{outline:3px solid #facc15;outline-offset:2px}
</style></head>
<body><main>
<header><h1>AZADV2RAY</h1><p class="muted">\u0645\u0631\u06A9\u0632 \u0645\u062F\u06CC\u0631\u06CC\u062A \u0645\u0646\u0627\u0628\u0639 \u0648 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627</p></header>
<div id="status" class="status" role="status" aria-live="polite">\u062F\u0631 \u062D\u0627\u0644 \u0628\u0631\u0631\u0633\u06CC \u0648\u0636\u0639\u06CC\u062A \u0633\u0627\u0645\u0627\u0646\u0647\u2026</div>
<section id="auth" class="grid">
  <div class="card"><h2>\u0648\u0631\u0648\u062F \u0645\u062F\u06CC\u0631</h2>
    <form id="loginForm">
      <label for="email">\u0627\u06CC\u0645\u06CC\u0644 \u0645\u062F\u06CC\u0631</label><input id="email" type="email" autocomplete="username" required>
      <label for="password">\u0631\u0645\u0632 \u0639\u0628\u0648\u0631</label><input id="password" type="password" autocomplete="current-password" required>
      <button type="submit">\u0648\u0631\u0648\u062F \u0627\u0645\u0646</button>
    </form>
  </div>
  <div class="card"><h2>\u0631\u0627\u0647\u200C\u0627\u0646\u062F\u0627\u0632\u06CC \u0645\u062F\u06CC\u0631 \u0627\u0635\u0644\u06CC</h2>
    <p class="muted">\u0641\u0642\u0637 \u06CC\u06A9 \u0628\u0627\u0631 \u0642\u0627\u0628\u0644 \u0627\u0646\u062C\u0627\u0645 \u0627\u0633\u062A. \u0627\u0628\u062A\u062F\u0627 \u0631\u0627\u0632 \u06CC\u06A9\u200C\u0628\u0627\u0631\u0645\u0635\u0631\u0641 \u0631\u0627 \u062F\u0631 Cloudflare \u0628\u0647\u200C\u0639\u0646\u0648\u0627\u0646 Secret \u0628\u0627 \u0646\u0627\u0645 <b>ADMIN_BOOTSTRAP_TOKEN</b> \u062A\u0646\u0638\u06CC\u0645 \u06A9\u0646\u06CC\u062F.</p>
    <form id="bootstrapForm">
      <label for="bootstrapEmail">\u0627\u06CC\u0645\u06CC\u0644 \u0645\u062F\u06CC\u0631 \u0627\u0635\u0644\u06CC</label><input id="bootstrapEmail" type="email" required>
      <label for="bootstrapPassword">\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062D\u062F\u0627\u0642\u0644 \u06F1\u06F2 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631</label><input id="bootstrapPassword" type="password" minlength="12" required>
      <label for="bootstrapToken">\u0631\u0627\u0632 \u06CC\u06A9\u200C\u0628\u0627\u0631\u0645\u0635\u0631\u0641 Cloudflare</label><input id="bootstrapToken" type="password" autocomplete="off" required>
      <button type="submit">\u0627\u06CC\u062C\u0627\u062F \u0645\u062F\u06CC\u0631 \u0627\u0635\u0644\u06CC</button>
    </form>
  </div>
</section>
<section id="dashboard" class="hidden">
  <div class="card">
    <div class="actions"><button id="refresh" class="secondary">\u0628\u0647\u200C\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0645\u0646\u0627\u0628\u0639</button><button id="logout" class="danger">\u062E\u0631\u0648\u062C \u0627\u0645\u0646</button></div>
    <h2>\u0646\u0645\u0627\u06CC \u06A9\u0644\u06CC \u0633\u0627\u0645\u0627\u0646\u0647</h2><div id="overview" class="grid"></div><h2>\u0645\u062F\u06CC\u0631\u06CC\u062A \u0645\u0646\u0627\u0628\u0639</h2><p class="muted">\u0645\u0646\u0627\u0628\u0639 \u0641\u0642\u0637 \u067E\u0633 \u0627\u0632 \u062B\u0628\u062A \u0645\u062F\u0631\u06A9 \u0645\u062C\u0648\u0632 \u0648 \u062A\u0623\u06CC\u06CC\u062F \u0645\u062F\u06CC\u0631 \u0627\u0635\u0644\u06CC \u0642\u0627\u0628\u0644 \u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC\u200C\u0627\u0646\u062F.</p>
    <div id="sources"></div><h2>\u06A9\u0634\u0648\u0631\u0647\u0627</h2><div id="countries"></div><h2>\u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627\u06CC \u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u0628\u0631\u0631\u0633\u06CC</h2><div id="configs"></div>
    <h2>\u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</h2>
    <form id="createUserForm" class="source">
      <label for="newUserEmail">\u0627\u06CC\u0645\u06CC\u0644 \u06A9\u0627\u0631\u0628\u0631</label><input id="newUserEmail" type="email" required>
      <label for="newUserPassword">\u0631\u0645\u0632 \u0627\u0648\u0644\u06CC\u0647 (\u062D\u062F\u0627\u0642\u0644 \u06F1\u06F2 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631)</label><input id="newUserPassword" type="password" minlength="12" required>
      <label for="newUserRole">\u0646\u0642\u0634</label><select id="newUserRole"><option value="user">\u06A9\u0627\u0631\u0628\u0631</option><option value="admin">\u0645\u062F\u06CC\u0631</option></select>
      <label for="newUserStatus">\u0648\u0636\u0639\u06CC\u062A</label><select id="newUserStatus"><option value="pending">\u062F\u0631 \u0627\u0646\u062A\u0638\u0627\u0631 \u062A\u0623\u06CC\u06CC\u062F</option><option value="active">\u0641\u0639\u0627\u0644</option></select>
      <button type="submit">\u0627\u06CC\u062C\u0627\u062F \u06A9\u0627\u0631\u0628\u0631</button>
    </form><div id="users"></div>
    <h2>\u0645\u062F\u06CC\u0631\u06CC\u062A \u0627\u0634\u062A\u0631\u0627\u06A9\u200C\u0647\u0627</h2>
    <form id="createSubscriptionForm" class="source">
      <label for="subUserId">\u06A9\u0627\u0631\u0628\u0631</label><select id="subUserId" required></select>
      <label for="subFormat">\u0642\u0627\u0644\u0628 \u062E\u0631\u0648\u062C\u06CC</label><select id="subFormat"><option value="txt">\u0645\u062A\u0646</option><option value="base64">Base64</option><option value="json">JSON</option></select>
      <label for="subMax">\u062D\u062F\u0627\u06A9\u062B\u0631 \u06A9\u0627\u0646\u0641\u06CC\u06AF</label><input id="subMax" type="number" min="1" max="500" value="50" required>
      <label for="subExpiry">\u062A\u0627\u0631\u06CC\u062E \u0627\u0646\u0642\u0636\u0627 (\u0627\u062E\u062A\u06CC\u0627\u0631\u06CC)</label><input id="subExpiry" type="datetime-local">
      <button type="submit">\u0633\u0627\u062E\u062A \u0627\u0634\u062A\u0631\u0627\u06A9</button>
    </form><div id="newSubscription" class="status hidden"></div><div id="subscriptions"></div>
    <h2>\u0627\u0645\u0646\u06CC\u062A \u062D\u0633\u0627\u0628</h2>
    <form id="changePasswordForm" class="source">
      <label for="currentPassword">\u0631\u0645\u0632 \u0641\u0639\u0644\u06CC</label><input id="currentPassword" type="password" required>
      <label for="newPassword">\u0631\u0645\u0632 \u062C\u062F\u06CC\u062F</label><input id="newPassword" type="password" minlength="12" required>
      <button type="submit">\u062A\u063A\u06CC\u06CC\u0631 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631</button>
    </form>
  </div>
</section>
<footer class="muted"><small>\u0627\u0639\u062A\u0628\u0627\u0631 \u0633\u0627\u062E\u062A\u0627\u0631\u06CC \u06A9\u0627\u0646\u0641\u06CC\u06AF \u0628\u0647 \u0645\u0639\u0646\u06CC \u0627\u062A\u0635\u0627\u0644 \u0633\u0627\u0644\u0645 \u0646\u06CC\u0633\u062A. \u0647\u06CC\u0686 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u06CC \u0628\u062F\u0648\u0646 \u0622\u0632\u0645\u0648\u0646 \u0645\u0633\u062A\u0642\u0644 \u0633\u0627\u0644\u0645 \u0627\u0639\u0644\u0627\u0645 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F.</small></footer>
</main>
<script>
const statusBox=document.getElementById("status");
function status(message){statusBox.textContent=message;}
async function api(path,options){
  const response=await fetch(path,{credentials:"same-origin",...options,headers:{"content-type":"application/json",...(options&&options.headers||{})}});
  let data={};try{data=await response.json();}catch{}
  if(!response.ok)throw new Error(data.error||("HTTP "+response.status));
  return data;
}
function button(label,action,kind){
  const el=document.createElement("button");el.type="button";el.textContent=label;if(kind)el.className=kind;el.addEventListener("click",action);return el;
}
async function loadSources(){
  const data=await api("/api/v1/admin/sources");
  const container=document.getElementById("sources");container.replaceChildren();
  for(const source of data.sources){
    const card=document.createElement("article");card.className="source";
    const title=document.createElement("h3");title.textContent=source.name+" ("+source.id+")";card.append(title);
    const meta=document.createElement("small");meta.textContent=source.repository+" | \u0648\u0636\u0639\u06CC\u062A \u0645\u062C\u0648\u0632: "+source.license_status+" | \u0641\u0639\u0627\u0644: "+(source.enabled?"\u0628\u0644\u0647":"\u062E\u06CC\u0631");card.append(meta);
    const evidence=document.createElement("p");evidence.textContent="\u0645\u062F\u0631\u06A9 \u0645\u062C\u0648\u0632: "+(source.license_evidence||"\u062B\u0628\u062A \u0646\u0634\u062F\u0647");card.append(evidence);
    const actions=document.createElement("div");actions.className="actions";
    if(window.azadv2rayRole==="owner"){
      const field=document.createElement("textarea");field.rows=2;field.placeholder="\u0634\u0631\u062D \u06CC\u0627 \u0646\u0634\u0627\u0646\u06CC \u0645\u062F\u0631\u06A9 \u0627\u062C\u0627\u0632\u0647 \u06A9\u062A\u0628\u06CC \u0631\u0627 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F";card.append(field);
      actions.append(button("\u062B\u0628\u062A \u062A\u0623\u06CC\u06CC\u062F \u0645\u062C\u0648\u0632",async()=>{try{await api("/api/v1/admin/sources/"+encodeURIComponent(source.id)+"/license",{method:"POST",body:JSON.stringify({evidence:field.value})});status("\u0645\u062C\u0648\u0632 \u062B\u0628\u062A \u0634\u062F\u061B \u0645\u0646\u0628\u0639 \u0647\u0645\u0686\u0646\u0627\u0646 \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0627\u0633\u062A.");await loadSources();}catch(e){status(e.message);}}));
    }
    actions.append(button(source.enabled?"\u063A\u06CC\u0631\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC":"\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC",async()=>{try{await api("/api/v1/admin/sources/"+encodeURIComponent(source.id)+"/enable",{method:"POST",body:JSON.stringify({enabled:!source.enabled})});status("\u0648\u0636\u0639\u06CC\u062A \u0645\u0646\u0628\u0639 \u0628\u0647\u200C\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0634\u062F.");await loadSources();}catch(e){status(e.message);}}));
    actions.append(button("\u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC",async()=>{try{const result=await api("/api/v1/admin/sources/"+encodeURIComponent(source.id)+"/sync",{method:"POST",body:"{}"});status("\u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC \u062A\u0645\u0627\u0645 \u0634\u062F. \u06A9\u0634\u0641: "+result.discovered+" | \u062B\u0628\u062A \u062C\u062F\u06CC\u062F: "+result.inserted);}catch(e){status(e.message);}}));
    card.append(actions);container.append(card);
  }
  if(!data.sources.length)container.textContent="\u0647\u0646\u0648\u0632 \u0645\u0646\u0628\u0639\u06CC \u062B\u0628\u062A \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.";
}
async function loadOverview(){
  const data=await api("/api/v1/admin/overview",{method:"GET",headers:{}});
  const container=document.getElementById("overview");container.replaceChildren();
  const labels={sources:"\u06A9\u0644 \u0645\u0646\u0627\u0628\u0639",enabledSources:"\u0645\u0646\u0627\u0628\u0639 \u0641\u0639\u0627\u0644",configs:"\u06A9\u0644 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627",reviewConfigs:"\u062F\u0631 \u0627\u0646\u062A\u0638\u0627\u0631 \u0628\u0631\u0631\u0633\u06CC",healthyConfigs:"\u0633\u0627\u0644\u0645 \u062A\u0623\u06CC\u06CC\u062F\u0634\u062F\u0647",users:"\u06A9\u0627\u0631\u0628\u0631\u0627\u0646",failedSyncs:"\u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC \u0646\u0627\u0645\u0648\u0641\u0642"};
  Object.keys(labels).forEach(key=>{
    const card=document.createElement("div");card.className="source";
    const title=document.createElement("small");title.textContent=labels[key];
    const value=document.createElement("h3");value.textContent=String(data.overview[key]??0);
    card.append(title,value);container.append(card);
  });
}
async function loadCountries(){
  const data=await api("/api/v1/admin/countries",{method:"GET",headers:{}});
  const container=document.getElementById("countries");container.replaceChildren();
  data.countries.forEach(country=>{
    const card=document.createElement("div");card.className="source";
    const title=document.createElement("h3");title.textContent=country.name+" ("+country.code+")";
    const meta=document.createElement("small");meta.textContent="\u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627: "+country.config_count+" | "+(country.enabled?"\u0641\u0639\u0627\u0644":"\u063A\u06CC\u0631\u0641\u0639\u0627\u0644");
    card.append(title,meta);
    card.append(button(country.enabled?"\u063A\u06CC\u0631\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC":"\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC",async()=>{
      try{await api("/api/v1/admin/countries/"+country.code+"/enable",{method:"POST",body:JSON.stringify({enabled:!country.enabled})});await loadCountries();status("\u0648\u0636\u0639\u06CC\u062A \u06A9\u0634\u0648\u0631 \u0628\u0647\u200C\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0634\u062F.");}
      catch(e){status(e.message);}
    }));
    container.append(card);
  });
}
async function loadConfigs(){
  const data=await api("/api/v1/admin/configs?status=review",{method:"GET",headers:{}});
  const container=document.getElementById("configs");container.replaceChildren();
  if(!data.configs.length){container.textContent="\u0645\u0648\u0631\u062F\u06CC \u062F\u0631 \u0635\u0641 \u0628\u0631\u0631\u0633\u06CC \u0646\u06CC\u0633\u062A.";return;}
  data.configs.forEach(config=>{
    const card=document.createElement("div");card.className="source";
    const title=document.createElement("h3");title.textContent=config.protocol.toUpperCase()+" | "+config.country_code;
    const meta=document.createElement("small");meta.textContent="\u0645\u0646\u0628\u0639: "+(config.source_id||"\u0646\u0627\u0645\u0634\u062E\u0635")+" | "+config.created_at;
    card.append(title,meta);container.append(card);
  });
}
async function loadUsers(){
  const data=await api("/api/v1/admin/users",{method:"GET",headers:{}});
  const container=document.getElementById("users");container.replaceChildren();
  const select=document.getElementById("subUserId");select.replaceChildren();
  data.users.forEach(user=>{
    const option=document.createElement("option");option.value=user.id;option.textContent=user.email+" ("+user.status+")";select.append(option);
    const card=document.createElement("article");card.className="source";
    const title=document.createElement("h3");title.textContent=user.email;
    const meta=document.createElement("small");meta.textContent="\u0646\u0642\u0634: "+user.role+" | \u0648\u0636\u0639\u06CC\u062A: "+user.status;
    card.append(title,meta);
    if(user.role!=="owner"){
      const next=user.status==="active"?"blocked":"active";
      card.append(button(next==="active"?"\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC":"\u0645\u0633\u062F\u0648\u062F\u0633\u0627\u0632\u06CC",async()=>{
        try{await api("/api/v1/admin/users/"+user.id+"/status",{method:"POST",body:JSON.stringify({status:next})});await loadUsers();status("\u0648\u0636\u0639\u06CC\u062A \u06A9\u0627\u0631\u0628\u0631 \u062A\u063A\u06CC\u06CC\u0631 \u06A9\u0631\u062F.");}
        catch(e){status(e.message);}
      },"danger"));
    }
    container.append(card);
  });
}
async function loadSubscriptions(){
  const data=await api("/api/v1/admin/subscriptions",{method:"GET",headers:{}});
  const container=document.getElementById("subscriptions");container.replaceChildren();
  data.subscriptions.forEach(item=>{
    const card=document.createElement("article");card.className="source";
    const title=document.createElement("h3");title.textContent=item.email+" | "+item.format.toUpperCase();
    const meta=document.createElement("small");meta.textContent="\u062D\u062F\u0627\u06A9\u062B\u0631: "+item.max_configs+" | \u0627\u0646\u0642\u0636\u0627: "+(item.expires_at||"\u0628\u062F\u0648\u0646 \u0627\u0646\u0642\u0636\u0627")+" | "+(item.revoked_at?"\u0644\u063A\u0648\u0634\u062F\u0647":"\u0641\u0639\u0627\u0644");
    card.append(title,meta);
    if(!item.revoked_at)card.append(button("\u0644\u063A\u0648 \u0627\u0634\u062A\u0631\u0627\u06A9",async()=>{
      try{await api("/api/v1/admin/subscriptions/"+item.id+"/revoke",{method:"POST",body:"{}"});await loadSubscriptions();status("\u0627\u0634\u062A\u0631\u0627\u06A9 \u0644\u063A\u0648 \u0634\u062F.");}
      catch(e){status(e.message);}
    },"danger"));
    container.append(card);
  });
}
async function showSession(){
  try{
    const data=await api("/api/v1/auth/me",{method:"GET",headers:{}});
    window.azadv2rayRole=data.user.role;
    document.getElementById("auth").classList.add("hidden");
    document.getElementById("dashboard").classList.remove("hidden");
    status("\u0648\u0631\u0648\u062F \u0645\u0648\u0641\u0642. \u0646\u0642\u0634: "+data.user.role);
    await Promise.all([loadSources(),loadOverview(),loadCountries(),loadConfigs(),loadUsers(),loadSubscriptions()]);
  }catch{
    document.getElementById("auth").classList.remove("hidden");
    document.getElementById("dashboard").classList.add("hidden");
    status("\u0628\u0631\u0627\u06CC \u0648\u0631\u0648\u062F\u060C \u062D\u0633\u0627\u0628 \u0645\u062F\u06CC\u0631 \u0644\u0627\u0632\u0645 \u0627\u0633\u062A. \u0627\u06AF\u0631 \u0627\u0648\u0644\u06CC\u0646 \u0628\u0627\u0631 \u0627\u0633\u062A\u060C \u0645\u062F\u06CC\u0631 \u0627\u0635\u0644\u06CC \u0631\u0627 \u0631\u0627\u0647\u200C\u0627\u0646\u062F\u0627\u0632\u06CC \u06A9\u0646\u06CC\u062F.");
  }
}
document.getElementById("loginForm").addEventListener("submit",async event=>{
  event.preventDefault();
  try{await api("/api/v1/auth/login",{method:"POST",body:JSON.stringify({email:document.getElementById("email").value,password:document.getElementById("password").value})});document.getElementById("password").value="";await showSession();}
  catch(e){status(e.message);}
});
document.getElementById("bootstrapForm").addEventListener("submit",async event=>{
  event.preventDefault();
  try{
    await api("/api/v1/admin/bootstrap",{method:"POST",headers:{"x-bootstrap-token":document.getElementById("bootstrapToken").value},body:JSON.stringify({email:document.getElementById("bootstrapEmail").value,password:document.getElementById("bootstrapPassword").value})});
    document.getElementById("bootstrapToken").value="";document.getElementById("bootstrapPassword").value="";
    status("\u0645\u062F\u06CC\u0631 \u0627\u0635\u0644\u06CC \u0627\u06CC\u062C\u0627\u062F \u0634\u062F. \u0627\u06A9\u0646\u0648\u0646 \u0628\u0627 \u0627\u06CC\u0645\u06CC\u0644 \u0648 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0648\u0627\u0631\u062F \u0634\u0648\u06CC\u062F.");
  }catch(e){status(e.message);}
});
document.getElementById("createUserForm").addEventListener("submit",async event=>{
  event.preventDefault();
  try{
    await api("/api/v1/admin/users",{method:"POST",body:JSON.stringify({email:document.getElementById("newUserEmail").value,password:document.getElementById("newUserPassword").value,role:document.getElementById("newUserRole").value,status:document.getElementById("newUserStatus").value})});
    document.getElementById("newUserPassword").value="";await loadUsers();status("\u06A9\u0627\u0631\u0628\u0631 \u0627\u06CC\u062C\u0627\u062F \u0634\u062F.");
  }catch(e){status(e.message);}
});
document.getElementById("createSubscriptionForm").addEventListener("submit",async event=>{
  event.preventDefault();
  try{
    const expiry=document.getElementById("subExpiry").value;
    const result=await api("/api/v1/admin/subscriptions",{method:"POST",body:JSON.stringify({userId:document.getElementById("subUserId").value,format:document.getElementById("subFormat").value,maxConfigs:Number(document.getElementById("subMax").value),expiresAt:expiry?new Date(expiry).toISOString():null})});
    const box=document.getElementById("newSubscription");box.classList.remove("hidden");box.textContent="\u0622\u062F\u0631\u0633 \u0627\u0634\u062A\u0631\u0627\u06A9 (\u0627\u06CC\u0646 \u062A\u0648\u06A9\u0646 \u0641\u0642\u0637 \u0647\u0645\u06CC\u0646 \u0628\u0627\u0631 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F): "+location.origin+result.subscription.urlPath;
    await loadSubscriptions();status("\u0627\u0634\u062A\u0631\u0627\u06A9 \u0633\u0627\u062E\u062A\u0647 \u0634\u062F. \u0622\u062F\u0631\u0633 \u0631\u0627 \u062F\u0631 \u062C\u0627\u06CC \u0627\u0645\u0646 \u06A9\u067E\u06CC \u06A9\u0646\u06CC\u062F.");
  }catch(e){status(e.message);}
});
document.getElementById("changePasswordForm").addEventListener("submit",async event=>{
  event.preventDefault();
  try{
    await api("/api/v1/auth/change-password",{method:"POST",body:JSON.stringify({currentPassword:document.getElementById("currentPassword").value,newPassword:document.getElementById("newPassword").value})});
    document.getElementById("currentPassword").value="";document.getElementById("newPassword").value="";status("\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062A\u063A\u06CC\u06CC\u0631 \u06A9\u0631\u062F \u0648 \u0646\u0634\u0633\u062A \u0641\u0639\u0644\u06CC \u062A\u0645\u062F\u06CC\u062F \u0634\u062F.");
  }catch(e){status(e.message);}
});
document.getElementById("refresh").addEventListener("click",()=>Promise.all([loadSources(),loadOverview(),loadCountries(),loadConfigs(),loadUsers(),loadSubscriptions()]).then(()=>status("\u067E\u0646\u0644 \u0628\u0647\u200C\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0634\u062F.")).catch(e=>status(e.message)));
document.getElementById("logout").addEventListener("click",async()=>{try{await api("/api/v1/auth/logout",{method:"POST",body:"{}"});}catch{}window.azadv2rayRole="";await showSession();});
showSession();
<\/script></body></html>`;
  return new Response(page, { headers: {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
  } });
}
__name(html, "html");
var index_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") return html();
    if (request.method === "GET" && url.pathname === "/api/v1/health") {
      let db = "unavailable";
      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        db = "connected";
      } catch {
      }
      return json({ app: "AZADV2RAY", environment: env.APP_ENV, status: db === "connected" ? "ok" : "degraded", database: db, timestamp: (/* @__PURE__ */ new Date()).toISOString() }, db === "connected" ? 200 : 503);
    }
    const subscriptionMatch = /^\/sub\/([A-Za-z0-9_-]{40,128})$/.exec(url.pathname);
    if (request.method === "GET" && subscriptionMatch) {
      const rendered = await renderSubscription(env, subscriptionMatch[1] ?? "");
      if (!rendered) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
      if (!rendered.body) return new Response("", { status: 503, headers: { "cache-control": "no-store", "retry-after": "60" } });
      return new Response(rendered.body, { headers: { "content-type": rendered.contentType, "cache-control": "no-store", "x-content-type-options": "nosniff" } });
    }
    if (request.method === "GET" && url.pathname === "/api/v1/sources") {
      return json({ sources: SOURCE_REGISTRY.map((s) => ({ ...s, publishable: s.enabled && s.licenseStatus === "approved" })), publishableCount: publishableSources().length });
    }
    if (request.method === "POST" && url.pathname === "/api/v1/auth/login") {
      if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
        return json({ error: "content_type_must_be_json" }, 415);
      }
      const declaredLength = Number(request.headers.get("content-length") ?? "0");
      if (declaredLength > 4096) return json({ error: "request_too_large" }, 413);
      let body;
      try {
        const raw = await request.text();
        if (raw.length > 4096) return json({ error: "request_too_large" }, 413);
        body = JSON.parse(raw);
      } catch {
        return json({ error: "invalid_json" }, 400);
      }
      if (typeof body.email !== "string" || typeof body.password !== "string") {
        return json({ error: "email_and_password_required" }, 400);
      }
      try {
        const result = await login(env, body.email, body.password, request.headers.get("cf-connecting-ip") ?? "unknown");
        return json({ ok: true }, 200, { "set-cookie": sessionCookie(result.token) });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Invalid credentials";
        return json({ error: message }, message.startsWith("Too many attempts") ? 429 : 401);
      }
    }
    if (request.method === "POST" && url.pathname === "/api/v1/auth/change-password") {
      const user = await currentUser(env, readSessionCookie(request));
      if (!user) return json({ error: "unauthorized" }, 401);
      let body;
      try {
        const raw = await request.text();
        if (raw.length > 4096) return json({ error: "request_too_large" }, 413);
        body = JSON.parse(raw);
      } catch {
        return json({ error: "invalid_json" }, 400);
      }
      if (typeof body.currentPassword !== "string" || typeof body.newPassword !== "string") {
        return json({ error: "current_and_new_password_required" }, 400);
      }
      try {
        const session = await changeOwnPassword(env, user.id, body.currentPassword, body.newPassword);
        return json({ ok: true }, 200, { "set-cookie": sessionCookie(session.token) });
      } catch (error) {
        return json({ error: error instanceof Error ? error.message : "password_change_failed" }, 400);
      }
    }
    if (request.method === "GET" && url.pathname === "/api/v1/auth/me") {
      const user = await currentUser(env, readSessionCookie(request));
      return user ? json({ user }) : json({ error: "unauthorized" }, 401);
    }
    if (request.method === "POST" && url.pathname === "/api/v1/auth/logout") {
      await logout(env, readSessionCookie(request));
      return json({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
    }
    if (request.method === "POST" && url.pathname === "/api/v1/admin/bootstrap") {
      if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
        return json({ error: "content_type_must_be_json" }, 415);
      }
      const declaredLength = Number(request.headers.get("content-length") ?? "0");
      if (declaredLength > 4096) return json({ error: "request_too_large" }, 413);
      let body;
      try {
        const raw = await request.text();
        if (raw.length > 4096) return json({ error: "request_too_large" }, 413);
        body = JSON.parse(raw);
      } catch {
        return json({ error: "invalid_json" }, 400);
      }
      if (typeof body.email !== "string" || typeof body.password !== "string") {
        return json({ error: "email_and_password_required" }, 400);
      }
      try {
        const result = await bootstrapOwner(env, {
          email: body.email,
          password: body.password,
          bootstrapToken: request.headers.get("x-bootstrap-token") ?? ""
        });
        return json({ ok: true, userId: result.userId }, 201);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Bootstrap failed";
        const status = message === "Bootstrap authorization failed" ? 401 : message === "Bootstrap is already closed" ? 409 : 400;
        return json({ error: message }, status);
      }
    }
    if (url.pathname.startsWith("/api/v1/admin/")) {
      const actor = await currentUser(env, readSessionCookie(request));
      if (!actor || actor.role !== "owner" && actor.role !== "admin") {
        return json({ error: "unauthorized" }, 401);
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/overview") {
        return json({ overview: await getAdminOverview(env) });
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/configs") {
        try {
          return json({ configs: await listConfigReview(env, url.searchParams.get("status")) });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "invalid_filter" }, 400);
        }
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/countries") {
        return json({ countries: await listCountryStats(env) });
      }
      const countryMatch = /^\/api\/v1\/admin\/countries\/([A-Z]{2})\/enable$/.exec(url.pathname);
      if (request.method === "POST" && countryMatch) {
        let body;
        try {
          body = JSON.parse(await request.text());
        } catch {
          return json({ error: "invalid_json" }, 400);
        }
        if (typeof body.enabled !== "boolean") return json({ error: "enabled_boolean_required" }, 400);
        try {
          await setCountryEnabled(env, countryMatch[1] ?? "", body.enabled);
          return json({ ok: true, enabled: body.enabled });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "country_update_failed" }, 404);
        }
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/sync-history") {
        const result = await env.DB.prepare(
          "SELECT id, source_id, started_at, finished_at, status, discovered_count, fetched_count, error_count, summary FROM source_sync_history ORDER BY started_at DESC LIMIT 100"
        ).all();
        return json({ history: result.results });
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/users") {
        return json({ users: await listManagedUsers(env) });
      }
      if (request.method === "POST" && url.pathname === "/api/v1/admin/users") {
        let body;
        try {
          const raw = await request.text();
          if (raw.length > 8192) return json({ error: "request_too_large" }, 413);
          body = JSON.parse(raw);
        } catch {
          return json({ error: "invalid_json" }, 400);
        }
        if (typeof body.email !== "string" || typeof body.password !== "string") return json({ error: "email_and_password_required" }, 400);
        const role = body.role === "admin" ? "admin" : body.role === "user" || body.role === void 0 ? "user" : null;
        const status = body.status === "active" ? "active" : body.status === "pending" || body.status === void 0 ? "pending" : null;
        if (!role || !status) return json({ error: "invalid_role_or_status" }, 400);
        if (role === "admin" && actor.role !== "owner") return json({ error: "owner_required" }, 403);
        try {
          const result = await createManagedUser(env, body.email, body.password, role, status, actor.id);
          return json({ ok: true, userId: result.id }, 201);
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "user_create_failed" }, 400);
        }
      }
      const userStatusMatch = /^\/api\/v1\/admin\/users\/([a-f0-9-]+)\/status$/.exec(url.pathname);
      if (request.method === "POST" && userStatusMatch) {
        let body;
        try {
          body = JSON.parse(await request.text());
        } catch {
          return json({ error: "invalid_json" }, 400);
        }
        if (!["pending", "active", "blocked"].includes(String(body.status))) return json({ error: "invalid_user_status" }, 400);
        try {
          await setManagedUserStatus(env, userStatusMatch[1] ?? "", body.status, actor.id, actor.role);
          return json({ ok: true });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "user_update_failed" }, 409);
        }
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/subscriptions") {
        return json({ subscriptions: await listSubscriptions(env) });
      }
      if (request.method === "POST" && url.pathname === "/api/v1/admin/subscriptions") {
        let body;
        try {
          body = JSON.parse(await request.text());
        } catch {
          return json({ error: "invalid_json" }, 400);
        }
        if (typeof body.userId !== "string") return json({ error: "user_id_required" }, 400);
        const format = body.format === "base64" || body.format === "json" ? body.format : "txt";
        const maxConfigs = Number(body.maxConfigs ?? 50);
        const expiresAt = body.expiresAt === null || body.expiresAt === void 0 || body.expiresAt === "" ? null : String(body.expiresAt);
        try {
          const result = await issueSubscription(env, { userId: body.userId, format, maxConfigs, expiresAt, actorId: actor.id });
          return json({ ok: true, subscription: result }, 201);
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "subscription_issue_failed" }, 400);
        }
      }
      const revokeSubscriptionMatch = /^\/api\/v1\/admin\/subscriptions\/([a-f0-9-]+)\/revoke$/.exec(url.pathname);
      if (request.method === "POST" && revokeSubscriptionMatch) {
        try {
          await revokeSubscription(env, revokeSubscriptionMatch[1] ?? "", actor.id);
          return json({ ok: true });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "subscription_revoke_failed" }, 409);
        }
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/sources") {
        return json({ sources: await listManagedSources(env) });
      }
      const licenseMatch = /^\/api\/v1\/admin\/sources\/([a-z0-9-]+)\/license$/.exec(url.pathname);
      if (request.method === "POST" && licenseMatch) {
        if (actor.role !== "owner") return json({ error: "owner_required" }, 403);
        let body;
        try {
          const raw = await request.text();
          if (raw.length > 4096) return json({ error: "request_too_large" }, 413);
          body = JSON.parse(raw);
        } catch {
          return json({ error: "invalid_json" }, 400);
        }
        if (typeof body.evidence !== "string") return json({ error: "license_evidence_required" }, 400);
        try {
          await approveSourceLicense(env, licenseMatch[1] ?? "", body.evidence, actor.id);
          return json({ ok: true, enabled: false });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "source_update_failed" }, 400);
        }
      }
      const enableMatch = /^\/api\/v1\/admin\/sources\/([a-z0-9-]+)\/enable$/.exec(url.pathname);
      if (request.method === "POST" && enableMatch) {
        let body;
        try {
          const raw = await request.text();
          if (raw.length > 2048) return json({ error: "request_too_large" }, 413);
          body = JSON.parse(raw);
        } catch {
          return json({ error: "invalid_json" }, 400);
        }
        if (typeof body.enabled !== "boolean") return json({ error: "enabled_boolean_required" }, 400);
        try {
          await setSourceEnabled(env, enableMatch[1] ?? "", body.enabled, actor.id);
          return json({ ok: true, enabled: body.enabled });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "source_update_failed" }, 409);
        }
      }
      const syncMatch = /^\/api\/v1\/admin\/sources\/([a-z0-9-]+)\/sync$/.exec(url.pathname);
      if (request.method === "POST" && syncMatch) {
        try {
          const result = await syncApprovedSource(env, syncMatch[1] ?? "");
          return json(result, 200);
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "source_sync_failed" }, 409);
        }
      }
      return json({ error: "admin_route_not_found" }, 404);
    }
    if (request.method === "GET" && url.pathname.startsWith("/api/v1/")) {
      return json({ error: "not_implemented", message: "\u0627\u06CC\u0646 API \u0647\u0646\u0648\u0632 \u067E\u06CC\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." }, 501);
    }
    return json({ error: "not_found" }, 404);
  },
  async scheduled(_event, _env, _ctx) {
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
