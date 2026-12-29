import test from "node:test";
import assert from "node:assert/strict";
import { extractConfigUris, parseConfigUri } from "../recovery/parser-reference.mjs";

test("rejects malformed VMess payloads and incomplete endpoint fields", () => {
  for (const payload of [
    "not-json",
    Buffer.from(JSON.stringify({ add: "node.example", port: 443 })).toString("base64url"),
    Buffer.from(JSON.stringify({ id: "uuid", add: "", port: 443 })).toString("base64url"),
    Buffer.from(JSON.stringify({ id: "uuid", add: "node.example", port: 0 })).toString("base64url")
  ]) {
    assert.throws(() => parseConfigUri("vmess://" + payload));
  }
});

test("rejects malformed Shadowsocks credentials and endpoint ports", () => {
  for (const value of [
    "ss://not-valid-base64!",
    "ss://method:password@",
    "ss://method:password@node.example:0",
    "ss://method:password@node.example:65536"
  ]) {
    assert.throws(() => parseConfigUri(value));
  }
});

test("rejects unsupported URI authority forms and invalid port boundaries", () => {
  for (const value of [
    "vless://uuid@node.example:0",
    "trojan://secret@node.example:65536",
    "https://node.example",
    "http://:8080",
    "ftp://node.example:21"
  ]) {
    assert.throws(() => parseConfigUri(value));
  }
});

test("normalizes protocol casing and surrounding whitespace", () => {
  const parsed = parseConfigUri("  VLESS://uuid@node.example:443  ");
  assert.equal(parsed.protocol, "vless");
  assert.equal(parsed.host, "node.example");
  assert.equal(parsed.port, 443);
});

test("ignores malformed candidates while retaining valid unique configurations", () => {
  const source = [
    "vless://uuid@node.example:443",
    "vless://uuid@node.example:443",
    "trojan://secret@edge.example:8443",
    "vless://uuid@node.example:99999",
    "ftp://ignored.example:21"
  ].join("\n");
  const results = extractConfigUris(source);
  assert.deepEqual(results.map(item => item.protocol), ["vless", "trojan"]);
  assert.equal(results.length, 2);
});
