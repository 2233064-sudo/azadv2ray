import type { SourceDefinition } from "../../types";
import { extractConfigUris, type ExtractedConfig } from "../config-engine/extract";
import { listRepositoryDataFiles } from "./github";

export interface DiscoveredConfig extends ExtractedConfig {
  sourceId: string;
  sourceRepository: string;
  sourcePath: string;
  sourceFileSha: string;
  sourceFileSize: number;
  rawUrl: string;
  countryCode: string;
}

export function countryCodeFromSourcePath(path: string): string {
  const match = /^results\/countries\/([A-Z]{2})\//.exec(path)
    ?? /^(?:proxy|proxy_vip)\/([A-Z]{2})\.txt$/.exec(path);
  const code = match?.[1];
  if (!code) return "ZZ";
  const name = new Intl.DisplayNames(["fa"], { type: "region" }).of(code);
  return name && name !== code ? code : "ZZ";
}

export function countryNameFromCode(code: string): string {
  if (code === "ZZ") return "نامشخص";
  const name = new Intl.DisplayNames(["fa"], { type: "region" }).of(code);
  return name && name !== code ? name : "نامشخص";
}

const MAX_FILES_PER_SYNC = 50;
const MAX_FILE_BYTES = 1_000_000;

export async function discoverConfigsFromSource(
  source: SourceDefinition,
  token?: string
): Promise<DiscoveredConfig[]> {
  if (!source.enabled || source.licenseStatus !== "approved") {
    throw new Error("Source is disabled or its license is not approved");
  }
  const files = await listRepositoryDataFiles(source.repository, source.branch, token);
  const discovered: DiscoveredConfig[] = [];
  for (const file of files.slice(0, MAX_FILES_PER_SYNC)) {
    if (discovered.length >= 400) break;
    if (file.size < 1 || file.size > MAX_FILE_BYTES || !file.download_url) continue;
    const url = new URL(file.download_url);
    if (url.protocol !== "https:" || url.hostname !== "raw.githubusercontent.com") {
      throw new Error("Untrusted source download URL");
    }
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: { "User-Agent": "AZADV2RAY-Source-Manager" }
    });
    if (!response.ok) continue;
    const declaredLength = Number(response.headers.get("content-length") ?? "0");
    if (declaredLength > MAX_FILE_BYTES) continue;
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > MAX_FILE_BYTES) continue;
    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    for (const config of extractConfigUris(text, Math.min(500, 400 - discovered.length))) {
      if (discovered.length >= 400) break;
      discovered.push({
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
  const unique = new Map<string, DiscoveredConfig>();
  for (const item of discovered) if (!unique.has(item.uri)) unique.set(item.uri, item);
  return [...unique.values()];
}
