import { describe, expect, it } from "vitest";
import { parseConfigUri } from "../src/modules/config-engine/parse";
import { structuralCheck } from "../src/modules/health-engine/structural";

describe("parseConfigUri", () => {
  it("accepts a structurally valid VLESS URI", () => {
    const result = parseConfigUri("vless://uuid@example.com:443?security=tls#test");
    expect(result.protocol).toBe("vless");
    expect(result.port).toBe(443);
  });
  it("rejects unsupported schemes", () => {
    expect(() => parseConfigUri("javascript://alert(1)")).toThrow("Unsupported protocol");
  });
  it("rejects missing ports", () => {
    expect(() => parseConfigUri("trojan://secret@example.com")).toThrow();
  });
  it("never labels structural validity as healthy", () => {
    expect(structuralCheck("vless://uuid@example.com:443").status).toBe("review");
  });
});
