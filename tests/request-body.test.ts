import { describe, expect, it } from "vitest";
import { readJsonObject, RequestBodyError } from "../src/security/request-body";

describe("bounded JSON request parsing", () => {
  it("parses a JSON object", async () => {
    const request = new Request("https://panel.example/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ enabled: true })
    });
    await expect(readJsonObject(request)).resolves.toEqual({ enabled: true });
  });

  it("rejects non-JSON content types", async () => {
    const request = new Request("https://panel.example/api", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "{}"
    });
    await expect(readJsonObject(request)).rejects.toMatchObject({ status: 415, code: "content_type_must_be_json" });
  });

  it("rejects oversized streamed bodies without relying on Content-Length", async () => {
    const request = new Request("https://panel.example/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: "x".repeat(5000) })
    });
    await expect(readJsonObject(request, 1024)).rejects.toMatchObject({ status: 413, code: "request_too_large" });
  });

  it("rejects invalid JSON and non-object JSON", async () => {
    const invalid = new Request("https://panel.example/api", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{"
    });
    const array = new Request("https://panel.example/api", {
      method: "POST", headers: { "content-type": "application/json" }, body: "[]"
    });
    await expect(readJsonObject(invalid)).rejects.toBeInstanceOf(RequestBodyError);
    await expect(readJsonObject(array)).rejects.toMatchObject({ status: 400, code: "json_object_required" });
  });
});
