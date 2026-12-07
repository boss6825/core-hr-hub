import { describe, expect, it } from "vitest";
import { checkEmailDomainAllowed } from "./domainWhitelist";

describe("checkEmailDomainAllowed", () => {
  it("allows a quichub.com address", async () => {
    expect((await checkEmailDomainAllowed("shalini@quichub.com")).allowed).toBe(true);
    expect((await checkEmailDomainAllowed("Shalini@QuicHub.com")).allowed).toBe(true);
  });

  it.each([
    "someone@gmail.com",
    "a@notquichub.com",
    "a@quichub.com.evil.com",
    "a@sub.quichub.com",
    "quichub.com@evil.com",
    "no-at-sign",
    "@quichub.com",
  ])("rejects %s", async (email) => {
    const result = await checkEmailDomainAllowed(email);
    expect(result.allowed).toBe(false);
    expect(result.message).toMatch(/quichub\.com/);
  });
});
