import { describe, expect, it } from "vitest";
import { discoverConfigsFromSource } from "../src/modules/config-sources/discover";
import type { SourceDefinition } from "../src/types";

const disabledSource: SourceDefinition = {
  id: "zeus", name: "ZEUS", repository: "panel-zeus/Z-E-U-S", branch: "main",
  licenseStatus: "restricted", enabled: false, priority: 90
};

describe("discoverConfigsFromSource", () => {
  it("fails closed before any network access for unapproved sources", async () => {
    await expect(discoverConfigsFromSource(disabledSource)).rejects.toThrow(
      "Source is disabled or its license is not approved"
    );
  });
});
