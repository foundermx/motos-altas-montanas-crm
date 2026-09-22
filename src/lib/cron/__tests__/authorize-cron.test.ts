import { describe, expect, it } from "vitest";

import { isAuthorizedCronRequest } from "../authorize-cron";

const SECRET = "0123456789abcdef0123456789abcdef";

describe("isAuthorizedCronRequest()", () => {
  it("accepts the exact bearer token", () => {
    expect(isAuthorizedCronRequest(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });
  it("fails closed without a configured secret", () => {
    expect(isAuthorizedCronRequest(`Bearer ${SECRET}`, undefined)).toBe(false);
    expect(isAuthorizedCronRequest(`Bearer ${SECRET}`, "")).toBe(false);
  });
  it("rejects missing, malformed, wrong or prefix-matching tokens", () => {
    expect(isAuthorizedCronRequest(null, SECRET)).toBe(false);
    expect(isAuthorizedCronRequest(SECRET, SECRET)).toBe(false);
    expect(isAuthorizedCronRequest(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(isAuthorizedCronRequest(`Bearer ${SECRET.slice(0, -1)}`, SECRET)).toBe(false);
    expect(isAuthorizedCronRequest("Basic abc", SECRET)).toBe(false);
  });
});
