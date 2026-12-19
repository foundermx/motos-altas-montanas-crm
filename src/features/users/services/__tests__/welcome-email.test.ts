import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../invites", () => ({ appUrl: (path: string) => `https://crm.ejemplo.mx${path}` }));

import { buildWelcomeEmail } from "../welcome-email";

describe("welcome email", () => {
  const input = {
    to: "ana@ejemplo.mx",
    name: "Ana <b>",
    tenantName: "Motos & Co",
    loginUrl: "https://crm.ejemplo.mx/login",
  };

  it("tells the person where to log in and with which email", () => {
    const email = buildWelcomeEmail(input);
    expect(email.to).toBe("ana@ejemplo.mx");
    expect(email.text).toContain("https://crm.ejemplo.mx/login");
    expect(email.text).toContain("ana@ejemplo.mx");
    expect(email.html).toContain('href="https://crm.ejemplo.mx/login"');
  });

  it("sends a new person to create their password instead", () => {
    const email = buildWelcomeEmail({ ...input, inviteUrl: "https://crm.ejemplo.mx/invite/abc" });
    expect(email.html).toContain('href="https://crm.ejemplo.mx/invite/abc"');
    expect(email.text).not.toContain("/login");
  });

  it("escapes user-provided names in the HTML", () => {
    const { html } = buildWelcomeEmail(input);
    expect(html).toContain("Ana &lt;b&gt;");
    expect(html).toContain("Motos &amp; Co");
    expect(html).not.toContain("Ana <b>");
  });
});
