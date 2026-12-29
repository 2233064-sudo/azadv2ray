import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SourceDefinition } from "../src/types";

vi.mock("../src/modules/config-sources/github", () => ({
  listRepositoryDataFiles: vi.fn()
}));

import { listRepositoryDataFiles } from "../src/modules/config-sources/github";
import { discoverSourceData } from "../src/modules/config-sources/discover";

const listFiles = vi.mocked(listRepositoryDataFiles);
const approvedSource: SourceDefinition = {
  id: "source-test",
  name: "Test source",
  repository: "aradava/proxy-atlas",
  branch: "main",
  licenseStatus: "approved",
  enabled: true,
  priority: 1
};

describe("source fetch failure accounting", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllGlobals();
  });

  it("returns an explicit failure when an upstream file responds with an error", async () => {
    listFiles.mockResolvedValue([{
      path: "proxy/US.txt",
      type: "blob",
      size: 12,
      sha: "upstream-sha",
      download_url: "https://raw.githubusercontent.com/aradava/proxy-atlas/main/proxy/US.txt"
    }]);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("unavailable", { status: 503 })));

    const result = await discoverSourceData(approvedSource);

    expect(result.files).toHaveLength(0);
    expect(result.failures).toEqual([{ path: "proxy/US.txt", reason: "HTTP 503" }]);
  });

  it("streams the response and rejects an oversized body even without a content-length header", async () => {
    listFiles.mockResolvedValue([{
      path: "proxy/US.txt",
      type: "blob",
      size: 100,
      sha: "small-metadata-sha",
      download_url: "https://raw.githubusercontent.com/aradava/proxy-atlas/main/proxy/US.txt"
    }]);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(new Uint8Array(1_000_001))));

    const result = await discoverSourceData(approvedSource);

    expect(result.files).toHaveLength(0);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.reason).toContain("۱ مگابایت");
  });

  it("does not request files that exceed the configured size limit", async () => {
    listFiles.mockResolvedValue([{
      path: "proxy/US.txt",
      type: "blob",
      size: 1_000_001,
      sha: "large-sha",
      download_url: "https://raw.githubusercontent.com/aradava/proxy-atlas/main/proxy/US.txt"
    }]);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await discoverSourceData(approvedSource);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.reason).toContain("۱ مگابایت");
  });
});
