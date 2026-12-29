import test from "node:test";
import assert from "node:assert/strict";
import { extractConfigUris, parseConfigUri } from "../recovery/parser-reference.mjs";

test("parses VLESS and Trojan endpoints", () => {
  const vless = parseConfigUri("vless://123e4567-e89b-12d3-a456-426614174000@example.com:443?type=ws#edge");
  assert.equal(vless.protocol, "vless");
  assert.equal(vless.host, "example.com");
  assert.equal(vless.port, 443);

  const trojan = parseConfigUri("trojan://test-secret@example.net:8443");
  assert.equal(trojan.protocol, "trojan");
  assert.equal(trojan.port, 8443);
});

test("parses VMess base64url JSON payload", () => {
  const payload = Buffer.from(JSON.stringify({ id: "123e4567-e89b-12d3-a456-426614174000", add: "vmess.example", port: "2053" })).toString("base64url");
  const parsed = parseConfigUri("vmess://" + payload);
  assert.equal(parsed.protocol, "vmess");
  assert.equal(parsed.host, "vmess.example");
  assert.equal(parsed.port, 2053);
});

test("parses Shadowsocks SIP002 and legacy base64 forms", () => {
  const sip002 = parseConfigUri("ss://aes-128-gcm:sample-password@ss.example:8388");
  assert.equal(sip002.protocol, "ss");
  assert.equal(sip002.host, "ss.example");
  assert.equal(sip002.port, 8388);

  const legacyPayload = Buffer.from("aes-128-gcm:sample-password@legacy.example:1443").toString("base64url");
  const legacy = parseConfigUri("ss://" + legacyPayload);
  assert.equal(legacy.host, "legacy.example");
  assert.equal(legacy.port, 1443);
});

test("accepts proxy URI protocols that do not require user credentials", () => {
  for (const protocol of ["socks", "socks4", "socks5", "socks5h", "http", "https"]) {
    const parsed = parseConfigUri(protocol + "://proxy.example:8080");
    assert.equal(parsed.protocol, protocol);
    assert.equal(parsed.port, 8080);
  }
});

test("rejects unsupported, incomplete, credentialless and out-of-range inputs", () => {
  for (const value of [
    "ftp://example.com:21",
    "vless://example.com:443",
    "trojan://@example.com:443",
    "vless://user@example.com",
    "vless://user@example.com:70000",
    "not-a-uri"
  ]) assert.throws(() => parseConfigUri(value));
  assert.throws(() => parseConfigUri("vless://" + "x".repeat(8200)));
});

test("extracts valid unique URIs and strips trailing punctuation", () => {
  const text = [
    "vless://uuid@example.com:443,",
    "vless://uuid@example.com:443",
    "socks5://proxy.example:1080.",
    "ftp://ignored.example:21"
  ].join("\n");
  const results = extractConfigUris(text);
  assert.deepEqual(results.map((item) => item.protocol), ["vless", "socks5"]);
  assert.equal(results.length, 2);
});

test("enforces extraction size and result-count bounds", () => {
  assert.throws(() => extractConfigUris("x".repeat(1_000_001)));
  assert.throws(() => extractConfigUris("vless://u@example.com:443", 0));
  assert.throws(() => extractConfigUris("vless://u@example.com:443", 5001));
  const results = extractConfigUris("vless://u1@example.com:443 socks5://p.example:1080", 1);
  assert.equal(results.length, 1);
});
