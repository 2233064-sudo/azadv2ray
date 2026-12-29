import { describe, expect, it } from "vitest";
import { parseConfigUri } from "../src/modules/config-engine/parse";
import { structuralCheck } from "../src/modules/health-engine/structural";

describe("parseConfigUri", () => {
  it("accepts a structurally valid VLESS URI", () => {
    const result = parseConfigUri("vless://uuid@example.com:443?security=tls#test");
    expect(result.protocol).toBe("vless");
    expect(result.port).toBe(443);
  });
  it("accepts SOCKS4, SOCKS5 and SOCKS5H endpoints without optional credentials", () => {
    for (const scheme of ["socks4", "socks5", "socks5h"]) {
      const result = parseConfigUri(`${scheme}://127.0.0.1:1080`);
      expect(result.protocol).toBe(scheme);
      expect(result.port).toBe(1080);
    }
  });
  it("rejects malformed and oversized input", () => {
    expect(() => parseConfigUri("not-a-uri")).toThrow();
    expect(() => parseConfigUri("vless://" + "x".repeat(8200))).toThrow("URI length outside allowed bounds");
  });
  it("decodes a VMess JSON payload and validates its endpoint", () => {
    const payload = btoa(JSON.stringify({ v: "2", add: "vmess.example", port: "8443", id: "00000000-0000-0000-0000-000000000001" }));
    const result = parseConfigUri("vmess://" + payload);
    expect(result.host).toBe("vmess.example");
    expect(result.port).toBe(8443);
  });
  it("rejects Shadowsocks URIs without credentials", () => {
    expect(() => parseConfigUri("ss://@example.com:8388")).toThrow("Invalid Shadowsocks credentials");
  });
  it("rejects malformed VMess payloads", () => {
    expect(() => parseConfigUri("vmess://not-base64-json")).toThrow();
  });
  it("rejects unsupported schemes", () => {
    expect(() => parseConfigUri("javascript://alert(1)")).toThrow("Unsupported protocol");
  });
  it("rejects missing ports", () => {
    expect(() => parseConfigUri("trojan://secret@example.com")).toThrow();
  });
  it("rejects missing credentials for credentialed protocols", () => {
    expect(() => parseConfigUri("trojan://@example.com:443")).toThrow("Required credential is missing");
  });
  it("never labels structural validity as healthy", () => {
    expect(structuralCheck("vless://uuid@example.com:443").status).toBe("review");
  });
});
