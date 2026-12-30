import { describe, expect, it } from "vitest";
import { publicSourceSummary } from "../src/modules/config-sources/admin";

describe("public source status", () => {
  it("reflects the database and requires both approval and evidence", () => {
    const result = publicSourceSummary([
      { id: "a", name: "A", repository: "owner/a", branch: "main", enabled: 1, license_status: "approved", license_evidence: "https://drive.google.com/file/d/real-document-id/view", license_reviewed_at: "2026-12-30", license_reviewed_by: "owner-1", priority: 1, last_checked_at: null, last_success_at: null, last_error: null },
      { id: "b", name: "B", repository: "owner/b", branch: "main", enabled: 1, license_status: "unknown", license_evidence: null, license_reviewed_at: null, license_reviewed_by: null, priority: 2, last_checked_at: null, last_success_at: null, last_error: null },
      { id: "c", name: "C", repository: "owner/c", branch: "main", enabled: 0, license_status: "approved", license_evidence: "Written permission ref 2026", license_reviewed_at: null, license_reviewed_by: null, priority: 3, last_checked_at: null, last_success_at: null, last_error: null }
    ]);
    expect(result.publishableCount).toBe(1);
    expect(result.sources.map(source => source.publishable)).toEqual([true, false, false]);
    expect(result.sources[0]).not.toHaveProperty("license_evidence");
  });
});
