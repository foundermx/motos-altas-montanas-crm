import { describe, expect, it } from "vitest";

import { inviteIdentifier, isInviteToken, newInviteToken } from "../invite-token";

describe("invite tokens", () => {
  it("are long, unique and stored only as a hash", () => {
    const [a, b] = [newInviteToken(), newInviteToken()];
    expect(a).not.toBe(b);
    expect(isInviteToken(a)).toBe(true);
    expect(inviteIdentifier(a)).toMatch(/^invite:[0-9a-f]{64}$/);
    expect(inviteIdentifier(a)).not.toContain(a);
  });

  it("anything else is refused before touching the database", () => {
    for (const bad of ["", "abc", "%", "a".repeat(44), null, 5]) {
      expect(isInviteToken(bad)).toBe(false);
    }
  });
});
