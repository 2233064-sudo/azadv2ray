import { parseConfigUri } from "./parse";

const URI_PATTERN = /(?:vless|trojan|vmess|ss|socks5h?|socks4|socks|https?):\/\/[^\s"'<>]+/gi;
const TRAILING_PUNCTUATION = /[),.;\]}]+$/;

export interface ExtractedConfig {
  uri: string;
  protocol: string;
}

export function extractConfigUris(content: string, maxResults = 500): ExtractedConfig[] {
  if (content.length > 1_000_000) throw new Error("Source content exceeds the 1 MB processing limit");
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > 5000) {
    throw new Error("Invalid extraction result limit");
  }
  const found = new Map<string, ExtractedConfig>();
  for (const match of content.matchAll(URI_PATTERN)) {
    const uri = match[0].replace(TRAILING_PUNCTUATION, "");
    if (found.has(uri)) continue;
    try {
      const parsed = parseConfigUri(uri);
      found.set(uri, { uri, protocol: parsed.protocol });
      if (found.size >= maxResults) break;
    } catch {
      // Untrusted source text is data; malformed candidates are ignored.
    }
  }
  return [...found.values()];
}
