import type { SourceDefinition } from "../../types";
import { extractConfigUris, type ExtractedConfig } from "../config-engine/extract";
import { listRepositoryDataFiles, type GithubFile } from "./github";

export interface SourceFileHistory { path: string; last_fetched_at: string | null; }
export interface SourceFileRecord {
  sourcePath: string;
  sourceFileSha: string;
  sourceFileSize: number;
  rawUrl: string;
  countryCode: string;
}
export interface DiscoveredConfig extends ExtractedConfig {
  sourceId: string;
  sourceRepository: string;
  sourcePath: string;
  sourceFileSha: string;
  sourceFileSize: number;
  rawUrl: string;
  countryCode: string;
}
export interface SourceDiscoveryResult {
  configs: DiscoveredConfig[];
  files: SourceFileRecord[];
  inventory: SourceFileRecord[];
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

export function selectFilesForSync<T extends { path: string }>(
  files: T[],
  history: SourceFileHistory[],
  limit = MAX_FILES_PER_SYNC
): T[] {
  const fetchedAt = new Map(history.map(item => [item.path, item.last_fetched_at ? Date.parse(item.last_fetched_at) || 0 : 0]));
  return [...files].sort((a, b) => {
    const ageA = fetchedAt.get(a.path) ?? 0;
    const ageB = fetchedAt.get(b.path) ?? 0;
    return ageA - ageB || a.path.localeCompare(b.path);
  }).slice(0, limit);
}

function toRecord(file: GithubFile): SourceFileRecord {
  return {
    sourcePath: file.path,
    sourceFileSha: file.sha,
    sourceFileSize: file.size,
    rawUrl: file.download_url ?? "",
    countryCode: countryCodeFromSourcePath(file.path)
  };
}

export async function discoverSourceData(
  source: SourceDefinition,
  token?: string,
  history: SourceFileHistory[] = []
): Promise<SourceDiscoveryResult> {
  if (!source.enabled || source.licenseStatus !== "approved") {
    throw new Error("Source is disabled or its license is not approved");
  }
  const allFiles = await listRepositoryDataFiles(source.repository, source.branch, token);
  const inventory = allFiles.map(toRecord);
  const selectedFiles = selectFilesForSync(allFiles, history);
  const configs: DiscoveredConfig[] = [];
  const fetchedFiles: SourceFileRecord[] = [];
  for (const file of selectedFiles) {
    if (configs.length >= 400) break;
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
    const fileRecord = { ...toRecord(file), sourceFileSize: bytes.byteLength };
    fetchedFiles.push(fileRecord);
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
        countryCode: fileRecord.countryCode
      });
    }
  }
  const unique = new Map<string, DiscoveredConfig>();
  for (const item of configs) if (!unique.has(item.uri)) unique.set(item.uri, item);
  return { configs: [...unique.values()], files: fetchedFiles, inventory };
}

export async function discoverConfigsFromSource(
  source: SourceDefinition,
  token?: string
): Promise<DiscoveredConfig[]> {
  return (await discoverSourceData(source, token)).configs;
}
