import test from "node:test";
import assert from "node:assert/strict";
import { safeRepo, isDataFilePath, countryCodeFromSourcePath, selectFilesForSync } from "../recovery/source-reference.mjs";

test("source repository allowlist rejects arbitrary repositories", () => {
  assert.equal(safeRepo("aradava/proxy-atlas"), "aradava/proxy-atlas");
  assert.equal(safeRepo("AzadNetCH/Clash"), "AzadNetCH/Clash");
  assert.equal(safeRepo("panel-zeus/Z-E-U-S"), "panel-zeus/Z-E-U-S");
  assert.throws(() => safeRepo("attacker.example/configs"));
  assert.throws(() => safeRepo("owner/another-repo"));
});

test("source inventory accepts only configured data extensions", () => {
  for (const path of ["proxy/US.txt", "data/config.json", "results/list.yaml", "sub/list.yml", "nodes.csv", "proxy.conf", "proxy.list"]) {
    assert.equal(isDataFilePath(path), true, path);
  }
  for (const path of ["README.md", "image.png", "script.js", "archive.zip", ".env"]) {
    assert.equal(isDataFilePath(path), false, path);
  }
});

test("country code is derived only from recognized source path patterns", () => {
  assert.equal(countryCodeFromSourcePath("results/countries/US/proxy.txt"), "US");
  assert.equal(countryCodeFromSourcePath("proxy/DE.txt"), "DE");
  assert.equal(countryCodeFromSourcePath("proxy_vip/GB.txt"), "GB");
  assert.equal(countryCodeFromSourcePath("proxy/us.txt"), "ZZ");
  assert.equal(countryCodeFromSourcePath("misc/proxy.txt"), "ZZ");
});

test("changed and new files precede stale fetched files", () => {
  const files = [
    { path: "fetched-new.json", sha: "same-new" },
    { path: "pending.yaml", sha: "pending" },
    { path: "new.json", sha: "new" },
    { path: "changed.txt", sha: "new-sha" },
    { path: "fetched-old.json", sha: "same-old" }
  ];
  const history = [
    { path: "pending.yaml", status: "error", content_sha: "pending", last_fetched_at: null },
    { path: "changed.txt", status: "fetched", content_sha: "old-sha", last_fetched_at: "2026-01-01T00:00:00.000Z" },
    { path: "fetched-old.json", status: "fetched", content_sha: "same-old", last_fetched_at: "2026-01-01T00:00:00.000Z" },
    { path: "fetched-new.json", status: "fetched", content_sha: "same-new", last_fetched_at: "2026-02-01T00:00:00.000Z" }
  ];
  assert.deepEqual(
    selectFilesForSync(files, history).map((file) => file.path),
    ["new.json", "changed.txt", "pending.yaml", "fetched-old.json", "fetched-new.json"]
  );
});

test("source selection respects the requested batch limit", () => {
  const files = Array.from({ length: 60 }, (_, i) => ({ path: String(i).padStart(2, "0") + ".txt" }));
  assert.equal(selectFilesForSync(files, [], 50).length, 50);
  assert.equal(selectFilesForSync(files, [], 3).length, 3);
});
