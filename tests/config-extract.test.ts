import { describe, expect, it } from "vitest";
import { extractConfigUris } from "../src/modules/config-engine/extract";

describe("extractConfigUris", () => {
  it("extracts supported valid links and removes duplicates", () => {
    const uri = "vless://uuid@example.com:443?security=tls#node";
    const result = extractConfigUris(`nodes: ["${uri}", "${uri}", "javascript://bad"]`);
    expect(result).toHaveLength(1);
    expect(result[0]?.protocol).toBe("vless");
  });
  it("extracts SOCKS4 and SOCKS5 URIs", () => {
    const result = extractConfigUris("socks4://127.0.0.1:1080 socks5://127.0.0.1:1081 socks5h://127.0.0.1:1082");
    expect(result.map(item => item.protocol)).toEqual(["socks4", "socks5", "socks5h"]);
  });
  it("ignores malformed candidates", () => {
    expect(extractConfigUris("vless://broken trojan://bad")).toHaveLength(0);
  });
  it("enforces content and result limits", () => {
    expect(() => extractConfigUris("x".repeat(1_000_001))).toThrow("1 MB");
    expect(() => extractConfigUris("", 0)).toThrow("limit");
  });
});
