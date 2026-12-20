import { describe, expect, it } from "vitest";

import { sessionIdleVerdict, tenantSessionIdleMinutes } from "../session-idle";

describe("session inactivity timeout", () => {
  it("defaults to 5 minutes and accepts only the offered options", () => {
    expect(tenantSessionIdleMinutes({})).toBe(5);
    expect(tenantSessionIdleMinutes({ sessionIdleMinutes: 30 })).toBe(30);
    expect(tenantSessionIdleMinutes({ sessionIdleMinutes: 7 })).toBe(5);
  });

  it("expires after the window plus the 30 s write lag, touches at most every 30 s", () => {
    const now = new Date("2026-10-23T12:00:00Z");
    const ago = (s: number) => new Date(now.getTime() - s * 1000);
    expect(sessionIdleVerdict(ago(10), 5, now)).toBe("fresh");
    expect(sessionIdleVerdict(ago(45), 5, now)).toBe("touch");
    // The stored value may trail the last request by up to 30 s (throttled writes).
    expect(sessionIdleVerdict(ago(5 * 60 + 1), 5, now)).toBe("touch");
    expect(sessionIdleVerdict(ago(5 * 60 + 30), 5, now)).toBe("touch");
    expect(sessionIdleVerdict(ago(5 * 60 + 31), 5, now)).toBe("expired");
    expect(sessionIdleVerdict(ago(5 * 60 + 31), 10, now)).toBe("touch");
  });
});
