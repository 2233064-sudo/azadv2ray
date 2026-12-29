import { describe, expect, it } from "vitest";
import { countryCodeFromSourcePath, countryNameFromCode } from "../src/modules/config-sources/discover";

describe("source country metadata", () => {
  it("uses only explicit country path segments", () => {
    expect(countryCodeFromSourcePath("results/countries/DE/all.txt")).toBe("DE");
    expect(countryCodeFromSourcePath("proxy/US.txt")).toBe("US");
    expect(countryCodeFromSourcePath("proxy_vip/IR.txt")).toBe("IR");
    expect(countryCodeFromSourcePath("results/protocols/http.txt")).toBe("ZZ");
  });
  it("rejects unknown region codes and localizes valid ones", () => {
    expect(countryCodeFromSourcePath("proxy/XX.txt")).toBe("ZZ");
    expect(countryNameFromCode("DE")).toBe("آلمان");
    expect(countryNameFromCode("ZZ")).toBe("نامشخص");
  });
});
