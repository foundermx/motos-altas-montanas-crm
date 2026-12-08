import { describe, expect, it, vi } from "vitest";

// auth.ts pulls in the (server-only) password reset email sender.
vi.mock("server-only", () => ({}));

import { resolveAuthBaseURL } from "../auth";

const PROD = "https://motos-altas-montanas-crm.vercel.app";

describe("resolveAuthBaseURL()", () => {
  it("uses the fixed URL in production and locally", () => {
    expect(
      resolveAuthBaseURL({
        vercelEnv: "production",
        vercelUrl: "x.vercel.app",
        betterAuthUrl: PROD,
      }),
    ).toBe(PROD);
    expect(resolveAuthBaseURL({ betterAuthUrl: PROD })).toBe(PROD);
    expect(
      resolveAuthBaseURL({ vercelEnv: "development", vercelUrl: "x", betterAuthUrl: PROD }),
    ).toBe(PROD);
  });
  it("derives the URL from VERCEL_URL on preview", () => {
    expect(
      resolveAuthBaseURL({
        vercelEnv: "preview",
        vercelUrl: "motos-abc123.vercel.app",
        betterAuthUrl: PROD,
      }),
    ).toBe("https://motos-abc123.vercel.app");
  });
  it("falls back to the fixed URL when preview has no VERCEL_URL", () => {
    expect(resolveAuthBaseURL({ vercelEnv: "preview", betterAuthUrl: PROD })).toBe(PROD);
  });
});
