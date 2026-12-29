import type { SourceDefinition } from "../../types";
import { extractConfigUris, type ExtractedConfig } from "../config-engine/extract";
import { listRepositoryDataFiles, type GithubFile } from "./github";

export interface SourceFileHistory {
  path: string;
  content_sha?: string | null;
  status?: string;
  last_fetched_at: string | null;
}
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
  failures: Array<{ path: string; reason: string }>;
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

export function selectFilesForSync<T extends { path: string; sha?: string }>(
  files: T[],
  history: SourceFileHistory[],
  limit = MAX_FILES_PER_SYNC
): T[] {
  const previous = new Map(history.map(item => [item.path, item]));
  return [...files].sort((a, b) => {
    const oldA = previous.get(a.path);
    const oldB = previous.get(b.path);
    const priority = (file: T, old: SourceFileHistory | undefined): number => {
      if (!old) return 0;
      if (old.status !== "fetched" || !old.last_fetched_at) return 1;
      if (file.sha && old.content_sha && file.sha !== old.content_sha) return 0;
      return 2;
    };
    const rankA = priority(a, oldA);
    const rankB = priority(b, oldB);
    if (rankA !== rankB) return rankA - rankB;
    const ageA = oldA?.last_fetched_at ? Date.parse(oldA.last_fetched_at) || 0 : 0;
    const ageB = oldB?.last_fetched_at ? Date.parse(oldB.last_fetched_at) || 0 : 0;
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

async function readLimitedBody(response: Response, maxBytes: number): Promise<Uint8Array> {
  if (!response.body) throw new Error("پاسخ منبع بدنه قابل‌خواندن ندارد.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel("response exceeds configured size limit");
        throw new Error("حجم واقعی فایل از سقف ۱ مگابایت بیشتر است.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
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
  const failures: Array<{ path: string; reason: string }> = [];
  for (const file of selectedFiles) {
    if (configs.length >= 400) break;
    if (file.size < 1) {
      failures.push({ path: file.path, reason: "فایل خالی است." });
      continue;
    }
    if (file.size > MAX_FILE_BYTES) {
      failures.push({ path: file.path, reason: "حجم فایل از سقف ۱ مگابایت بیشتر است." });
      continue;
    }
    if (!file.download_url) {
      failures.push({ path: file.path, reason: "نشانی دریافت فایل موجود نیست." });
      continue;
    }
    try {
      const url = new URL(file.download_url);
      if (url.protocol !== "https:" || url.hostname !== "raw.githubusercontent.com") {
        throw new Error("Untrusted source download URL");
      }
      const response = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(12000),
        headers: { "User-Agent": "AZADV2RAY-Source-Manager" }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const declaredLength = Number(response.headers.get("content-length") ?? "0");
      if (declaredLength > MAX_FILE_BYTES) throw new Error("حجم اعلام‌شده فایل بیش از حد مجاز است.");
      const bytes = await readLimitedBody(response, MAX_FILE_BYTES);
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
    } catch (error) {
      failures.push({
        path: file.path,
        reason: error instanceof Error ? error.message.slice(0, 300) : "خطای ناشناخته دریافت فایل"
      });
    }
  }
  const unique = new Map<string, DiscoveredConfig>();
  for (const item of configs) if (!unique.has(item.uri)) unique.set(item.uri, item);
  return { configs: [...unique.values()], files: fetchedFiles, inventory, failures };
}

export async function discoverConfigsFromSource(
  source: SourceDefinition,
  token?: string
): Promise<DiscoveredConfig[]> {
  return (await discoverSourceData(source, token)).configs;
}
