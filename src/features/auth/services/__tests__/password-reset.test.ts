import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildPasswordResetEmail } from "@/lib/auth/password-reset-email";
import { HTTP_BLOCKED_AUTH_PATHS } from "@/lib/auth/blocked-paths";
import { passwordResetIdentifier } from "@/lib/auth/password-reset";
import { buildResendPayload } from "@/lib/integrations/email/resend-provider";

import {
  resetPasswordWithCodeSchema,
  verifyPasswordResetCodeSchema,
} from "../../schemas/password-reset-schema";
import { passwordResetErrorFromCode } from "../password-reset-errors";

describe("password reset schemas", () => {
  it("normalizes the email and accepts a pasted code with spaces", () => {
    const parsed = verifyPasswordResetCodeSchema.parse({
      email: "  Vendedor1@Demo.Local ",
      code: "123 456",
    });
    expect(parsed).toEqual({ email: "vendedor1@demo.local", code: "123456" });
  });

  it("rejects codes that are not 6 digits", () => {
    for (const code of ["12345", "1234567", "12a456", ""]) {
      expect(verifyPasswordResetCodeSchema.safeParse({ email: "a@b.mx", code }).success).toBe(
        false,
      );
    }
  });

  it("enforces the password policy on the new password", () => {
    const base = { email: "a@b.mx", code: "123456" };
    expect(resetPasswordWithCodeSchema.safeParse({ ...base, password: "corta" }).success).toBe(
      false,
    );
    expect(resetPasswordWithCodeSchema.safeParse({ ...base, password: "Segura123!" }).success).toBe(
      true,
    );
  });
});

describe("passwordResetErrorFromCode", () => {
  it("turns a wrong code into a field error the user can retry", () => {
    const error = passwordResetErrorFromCode("INVALID_OTP");
    expect(error.code).toBe("VALIDATION");
    expect(error.fieldErrors?.code).toEqual(["Código incorrecto"]);
  });

  it("asks for a new code when it expired or was burned", () => {
    expect(passwordResetErrorFromCode("OTP_EXPIRED").code).toBe("BUSINESS_RULE");
    expect(passwordResetErrorFromCode("TOO_MANY_ATTEMPTS").message).toMatch(/Pide uno nuevo/);
    expect(passwordResetErrorFromCode(undefined).code).toBe("BUSINESS_RULE");
  });
});

describe("password reset email", () => {
  it("contains the code and escapes the app name in HTML", async () => {
    const email = await buildPasswordResetEmail("a@b.mx", "042137", "Motos <Demo> & Co");
    expect(email.to).toBe("a@b.mx");
    expect(email.subject).toContain("042137");
    expect(email.text).toContain("Tu código es: 042137");
    expect(email.html).toContain("Motos &lt;Demo&gt; &amp; Co");
    expect(email.html).not.toContain("<Demo>");
  });

  it("maps to Resend's payload", () => {
    const payload = buildResendPayload(
      { to: "a@b.mx", subject: "s", text: "t", html: "<p>h</p>" },
      "CRM <no-reply@x.mx>",
    );
    expect(payload).toEqual({
      from: "CRM <no-reply@x.mx>",
      to: ["a@b.mx"],
      subject: "s",
      text: "t",
      html: "<p>h</p>",
    });
  });
});

describe("password reset wiring", () => {
  it("matches the identifier Better Auth uses for the stored code", () => {
    expect(passwordResetIdentifier("Vendedor1@demo.local")).toBe(
      "forget-password-otp-vendedor1@demo.local",
    );
  });

  it("keeps the raw OTP endpoints off the public HTTP surface", () => {
    for (const path of [
      "/email-otp/request-password-reset",
      "/email-otp/reset-password",
      "/sign-in/email-otp",
      "/sign-up/email",
    ]) {
      expect(HTTP_BLOCKED_AUTH_PATHS.some((p) => path.startsWith(p))).toBe(true);
    }
    expect(HTTP_BLOCKED_AUTH_PATHS.some((p) => "/sign-in/email".startsWith(p))).toBe(false);
  });
});
