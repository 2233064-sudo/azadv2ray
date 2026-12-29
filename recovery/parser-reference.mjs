// Reconstructed test reference copied from the deployed staging bundle.
// This is NOT the original TypeScript source and is NOT wired into the Worker.
// Keep this module isolated until parity and security review are complete.

const ALLOWED = new Set(["vless", "trojan", "vmess", "ss", "socks", "socks4", "socks5", "socks5h", "http", "https"]);
const URI_PATTERN = /(?:vless|trojan|vmess|ss|socks5h?|socks4|socks|https?):\/\/[^\s"'<>]+/gi;
const TRAILING_PUNCTUATION = /[),.;\]}]+$/;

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

function validHostPort(host, portValue) {
  const hostname = typeof host === "string" ? host.trim() : "";
  const port = Number(portValue);
  if (!hostname || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid host or port");
  return { host: hostname, port };
}

export function parseConfigUri(input) {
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
  if (parsed.username === "" && !["http", "https", "socks", "socks4", "socks5", "socks5h"].includes(protocol)) {
    throw new Error("Required credential is missing");
  }
  return { protocol, uri: value, host: parsed.hostname, port };
}

export function extractConfigUris(content, maxResults = 500) {
  if (content.length > 1e6) throw new Error("Source content exceeds the 1 MB processing limit");
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > 5e3) {
    throw new Error("Invalid extraction result limit");
  }
  const found = new Map();
  for (const match of content.matchAll(URI_PATTERN)) {
    const uri = match[0].replace(TRAILING_PUNCTUATION, "");
    if (found.has(uri)) continue;
    try {
      const parsed = parseConfigUri(uri);
      found.set(uri, { uri, protocol: parsed.protocol });
      if (found.size >= maxResults) break;
    } catch {
      // Invalid candidate URIs are intentionally ignored.
    }
  }
  return [...found.values()];
}
