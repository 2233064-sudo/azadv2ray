import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../src/types";
import type { SourceDiscoveryResult } from "../src/modules/config-sources/discover";

vi.mock("../src/modules/config-sources/discover", () => ({
  discoverSourceData: vi.fn(),
  countryNameFromCode: vi.fn(() => "ایالات متحده")
}));

import { discoverSourceData } from "../src/modules/config-sources/discover";
import { syncApprovedSource } from "../src/modules/config-sources/sync";

const discoverMock = vi.mocked(discoverSourceData);
const sourceRow = {
  id: "proxy-atlas",
  name: "Proxy Atlas test",
  repository: "aradava/proxy-atlas",
  branch: "main",
  enabled: 1,
  license_status: "approved" as const,
  license_evidence: "https://drive.google.com/file/d/real-document-id/view",
  license_reviewed_at: "2026-12-30T00:00:00.000Z",
  license_reviewed_by: "owner-1",
  priority: 20
};
const file = {
  sourcePath: "proxy/US.txt",
  sourceFileSha: "file-sha-1",
  sourceFileSize: 120,
  rawUrl: "https://raw.githubusercontent.com/aradava/proxy-atlas/main/proxy/US.txt",
  countryCode: "US"
};
const discovery: SourceDiscoveryResult = {
  inventory: [file],
  files: [file],
  failures: [],
  configs: [{
    uri: "vless://00000000-0000-4000-8000-000000000001@example.invalid:443?security=tls#fixture",
    protocol: "vless",
    sourceId: "proxy-atlas",
    sourceRepository: "aradava/proxy-atlas",
    sourcePath: file.sourcePath,
    sourceFileSha: file.sourceFileSha,
    sourceFileSize: file.sourceFileSize,
    rawUrl: file.rawUrl,
    countryCode: "US"
  }]
};

function fakeEnv(options: {
  source?: typeof sourceRow;
  syncInsertError?: Error;
  existingFiles?: Array<{ path: string; content_sha: string | null; status: string; last_fetched_at: string | null }>;
} = {}) {
  const sqlLog: Array<{ sql: string; values: unknown[] }> = [];
  const existingFiles = options.existingFiles ?? [];
  const batches: string[][] = [];
  const source = options.source ?? sourceRow;
  const DB = {
    prepare(sql: string) {
      const statement = {
        sql,
        values: [] as unknown[],
        bind(...values: unknown[]) { this.values = values; return this; },
        async first() {
          sqlLog.push({ sql, values: this.values });
          if (sql.includes("FROM sources WHERE id =")) return source;
          return null;
        },
        async all() {
          sqlLog.push({ sql, values: this.values });
          if (sql.includes("SELECT path, content_sha, status, last_fetched_at FROM source_files")) return { results: existingFiles };
          if (sql.includes("SELECT id, path FROM source_files")) return { results: [{ id: "sf-1", path: file.sourcePath }] };
          return { results: [] };
        },
        async run() {
          sqlLog.push({ sql, values: this.values });
          if (sql.startsWith("INSERT INTO source_sync_history") && options.syncInsertError) throw options.syncInsertError;
          return { meta: { changes: 1 } };
        }
      };
      return statement;
    },
    async batch(statements: Array<{ sql?: string }>) {
      const sqls = statements.map(item => String(item.sql ?? ""));
      batches.push(sqls);
      return statements.map(() => ({ meta: { changes: 1 } }));
    }
  };
  return { env: { DB } as unknown as Env, sqlLog, batches };
}

describe("approved source synchronization", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    discoverMock.mockResolvedValue(discovery);
  });

  it("refuses disabled or unapproved sources before fetching data", async () => {
    const { env, sqlLog } = fakeEnv({ source: { ...sourceRow, enabled: 0 } });
    await expect(syncApprovedSource(env, "proxy-atlas")).rejects.toThrow("Source is disabled or its license is not approved");
    expect(discoverMock).not.toHaveBeenCalled();
    expect(sqlLog.some(item => item.sql.startsWith("INSERT INTO source_sync_history"))).toBe(false);
  });

  it.each([
    { license_status: "unknown", license_evidence: "https://drive.google.com/file/d/real-document-id/view" },
    { license_status: "restricted", license_evidence: "https://drive.google.com/file/d/real-document-id/view" },
    { license_status: "approved", license_evidence: null },
    { license_status: "approved", license_evidence: "short" },
    { license_status: "approved", license_evidence: "https://drive.google.com/file/d/real-document-id/view", license_reviewed_at: null },
    { license_status: "approved", license_evidence: "https://drive.google.com/file/d/real-document-id/view", license_reviewed_by: null },
    { license_status: "approved", license_evidence: "https://example.invalid/permission" }
  ])("refuses an enabled source without approved, sufficiently documented license evidence", async (license) => {
    const { env, sqlLog } = fakeEnv({
      source: { ...sourceRow, enabled: 1, ...license } as typeof sourceRow
    });
    await expect(syncApprovedSource(env, "proxy-atlas")).rejects.toThrow("Source is disabled or its license is not approved");
    expect(discoverMock).not.toHaveBeenCalled();
    expect(sqlLog.some(item => item.sql.startsWith("INSERT INTO source_sync_history"))).toBe(false);
  });

  it("stores discovered configs in review state and completes the sync history", async () => {
    const { env, sqlLog, batches } = fakeEnv();
    const result = await syncApprovedSource(env, "proxy-atlas");
    expect(result).toMatchObject({ discovered: 1, inserted: 1, filesInventoried: 1, filesFetched: 1, filesFailed: 0, status: "completed" });
    expect(batches.flat().some(sql => sql.includes("'review'"))).toBe(true);
    expect(batches.flat().some(sql => sql.includes("'healthy'"))).toBe(false);
    expect(sqlLog.some(item => item.sql.includes("UPDATE source_sync_history SET finished_at") && item.values.includes("completed"))).toBe(true);
  });

  it("records a partial result when a file could not be downloaded", async () => {
    discoverMock.mockResolvedValue({
      ...discovery,
      files: [],
      failures: [{ path: file.sourcePath, reason: "HTTP 503" }],
      configs: []
    });
    const { env, sqlLog, batches } = fakeEnv();
    const result = await syncApprovedSource(env, "proxy-atlas");
    expect(result).toMatchObject({ discovered: 0, filesFetched: 0, filesFailed: 1, status: "partial" });
    expect(batches.flat().some(sql => sql.includes("status = 'error'"))).toBe(true);
    expect(sqlLog.some(item => item.sql.includes("status = ?") && item.sql.includes("error_count = ?"))).toBe(true);
  });

  it("expires configs from a source file when its upstream SHA changes", async () => {
    const { env, batches } = fakeEnv({
      existingFiles: [{ path: file.sourcePath, content_sha: "old-sha", status: "fetched", last_fetched_at: "2026-12-28T00:00:00.000Z" }]
    });
    await syncApprovedSource(env, "proxy-atlas");
    expect(batches.flat().some(sql => sql.includes("UPDATE configs SET status = 'expired'"))).toBe(true);
  });

  it("expires configs when their source file disappears from the upstream tree", async () => {
    discoverMock.mockResolvedValue({ ...discovery, inventory: [], files: [], configs: [] });
    const { env, batches } = fakeEnv({
      existingFiles: [{ path: file.sourcePath, content_sha: file.sourceFileSha, status: "fetched", last_fetched_at: "2026-12-28T00:00:00.000Z" }]
    });
    await syncApprovedSource(env, "proxy-atlas");
    expect(batches.flat().some(sql => sql.includes("UPDATE configs SET status = 'expired'"))).toBe(true);
    expect(batches.flat().some(sql => sql.includes("status = 'missing'"))).toBe(true);
  });

  it("fails closed when another sync is already running", async () => {
    const { env } = fakeEnv({ syncInsertError: new Error("UNIQUE constraint failed: source_sync_history.source_id") });
    await expect(syncApprovedSource(env, "proxy-atlas")).rejects.toThrow("UNIQUE constraint failed");
    expect(discoverMock).not.toHaveBeenCalled();
  });
});
