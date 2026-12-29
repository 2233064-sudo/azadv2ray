export type SupportedProtocol = "vless" | "trojan" | "vmess" | "ss" | "socks" | "http" | "https";
export interface ParsedConfig { protocol: SupportedProtocol; uri: string; host: string; port: number; }

const ALLOWED = new Set<SupportedProtocol>(["vless", "trojan", "vmess", "ss", "socks", "http", "https"]);

export function parseConfigUri(input: string): ParsedConfig {
  const value = input.trim();
  if (value.length < 8 || value.length > 8192) throw new Error("URI length outside allowed bounds");
  const match = /^([a-z][a-z0-9+.-]*):\/\//i.exec(value);
  if (!match) throw new Error("Missing URI scheme");
  const scheme = match[1];
  if (!scheme) throw new Error("Missing URI scheme");
  const protocol = scheme.toLowerCase() as SupportedProtocol;
  if (!ALLOWED.has(protocol)) throw new Error("Unsupported protocol");
  if (protocol === "vmess" || protocol === "ss") {
    const payload = value.slice(value.indexOf("://") + 3).split(/[?#]/)[0];
    if (!payload) throw new Error("Missing encoded payload");
    return { protocol, uri: value, host: "", port: 0 };
  }
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error("Malformed URI"); }
  if (!parsed.hostname || !parsed.port) throw new Error("Host and explicit port are required");
  const port = Number(parsed.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid port");
  if (parsed.username === "" && protocol !== "http" && protocol !== "https") {
    throw new Error("Required credential is missing");
  }
  return { protocol, uri: value, host: parsed.hostname, port };
}

export async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}
