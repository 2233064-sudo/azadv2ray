export type SupportedProtocol = "vless" | "trojan" | "vmess" | "ss" | "socks" | "socks4" | "socks5" | "socks5h" | "http" | "https";
export interface ParsedConfig { protocol: SupportedProtocol; uri: string; host: string; port: number; }

const ALLOWED = new Set<SupportedProtocol>(["vless", "trojan", "vmess", "ss", "socks", "socks4", "socks5", "socks5h", "http", "https"]);

function decodeBase64(value: string): string {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  try {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("Invalid base64 payload");
  }
}

function validHostPort(host: unknown, portValue: unknown): { host: string; port: number } {
  const hostname = typeof host === "string" ? host.trim() : "";
  const port = Number(portValue);
  if (!hostname || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid host or port");
  return { host: hostname, port };
}

export function parseConfigUri(input: string): ParsedConfig {
  const value = input.trim();
  if (value.length < 8 || value.length > 8192) throw new Error("URI length outside allowed bounds");
  const match = /^([a-z][a-z0-9+.-]*):\/\//i.exec(value);
  if (!match) throw new Error("Missing URI scheme");
  const scheme = match[1];
  if (!scheme) throw new Error("Missing URI scheme");
  const protocol = scheme.toLowerCase() as SupportedProtocol;
  if (!ALLOWED.has(protocol)) throw new Error("Unsupported protocol");

  if (protocol === "vmess") {
    const payload = value.slice(value.indexOf("://") + 3).split(/[?#]/)[0];
    if (!payload) throw new Error("Missing encoded payload");
    let config: unknown;
    try { config = JSON.parse(decodeBase64(payload)); } catch { throw new Error("Invalid VMess payload"); }
    if (!config || typeof config !== "object") throw new Error("Invalid VMess payload");
    const record = config as Record<string, unknown>;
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
    let parsed: URL;
    try { parsed = new URL("ss://" + hostPort); } catch { throw new Error("Malformed Shadowsocks endpoint"); }
    return { protocol, uri: value, ...validHostPort(parsed.hostname, parsed.port) };
  }

  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error("Malformed URI"); }
  if (!parsed.hostname || !parsed.port) throw new Error("Host and explicit port are required");
  const port = Number(parsed.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid port");
  if (parsed.username === "" && !["http", "https", "socks", "socks4", "socks5", "socks5h"].includes(protocol)) {
    throw new Error("Required credential is missing");
  }
  return { protocol, uri: value, host: parsed.hostname, port };
}

export async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}
