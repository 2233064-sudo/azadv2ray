import { afterEach, describe, expect, it, vi } from "vitest";
import { listRepositoryDataFiles } from "../src/modules/config-sources/github";

afterEach(() => vi.unstubAllGlobals());

describe("GitHub source inventory", () => {
  it("reads the complete recursive tree and emits trusted raw file URLs", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      truncated: false,
      tree: [
        { path: "proxy/US.txt", type: "blob", size: 120, sha: "blob-sha" },
        { path: "scripts/collector.py", type: "blob", size: 500, sha: "code-sha" },
        { path: "proxy/CA.txt", type: "blob", size: 80, sha: "blob-ca" },
        { path: "proxy", type: "tree", size: 0, sha: "tree-sha" }
      ]
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const files = await listRepositoryDataFiles("aradava/proxy-atlas", "main");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/repos/aradava/proxy-atlas/git/trees/main?recursive=1");
    expect(files.map(file => file.path)).toEqual(["proxy/US.txt", "proxy/CA.txt"]);
    expect(files[0]?.download_url).toBe("https://raw.githubusercontent.com/aradava/proxy-atlas/main/proxy/US.txt");
  });

  it("rejects repositories outside the explicit allowlist before network access", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(listRepositoryDataFiles("attacker/other", "main")).rejects.toThrow("Repository is not allowlisted");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a truncated repository tree instead of presenting an incomplete inventory", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      truncated: true,
      tree: [{ path: "proxy/US.txt", type: "blob", size: 10, sha: "sha" }]
    }), { status: 200 })));
    await expect(listRepositoryDataFiles("aradava/proxy-atlas", "main")).rejects.toThrow("Repository tree truncated");
  });
});
