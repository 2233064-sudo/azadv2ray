import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../src/security/password";

describe("password hashing", () => {
  it("hashes passwords with a unique salted PBKDF2 representation", async () => {
    const first = await hashPassword("correct horse battery staple");
    const second = await hashPassword("correct horse battery staple");
    expect(first).not.toBe(second);
    expect(await verifyPassword("correct horse battery staple", first)).toBe(true);
    expect(await verifyPassword("wrong password", first)).toBe(false);
  });
  it("rejects weak passwords and malformed hashes", async () => {
    await expect(hashPassword("short")).rejects.toThrow("12 to 256");
    expect(await verifyPassword("anything", "not-a-hash")).toBe(false);
  });
});
