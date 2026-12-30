import { expect, type Page } from "@playwright/test";
import postgres from "postgres";

export const PASSWORD = "Password123!";
export const USERS = {
  admin: "admin@demo.local",
  generalManager: "gerente@demo.local",
  branchManagerCentro: "gerente.centro@demo.local",
  branchManagerNorte: "gerente.norte@demo.local",
  sellerCentro1: "vendedor1@demo.local",
  sellerCentro2: "vendedor2@demo.local",
  sellerNorte1: "vendedor3@demo.local",
} as const;

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

/**
 * An admin adds a seller; returns the invitation link shown at the end (it replaces the initial
 * password). Expects the admin signed in.
 */
export async function inviteSeller(
  page: Page,
  m: { name: string; email: string; branch: string },
): Promise<string> {
  await page.goto("/users");
  await page.getByRole("button", { name: "Nuevo usuario" }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nombre").fill(m.name);
  await sheet.getByLabel("Correo").fill(m.email);
  await sheet.getByLabel("Rol").click();
  await page.getByRole("option", { name: "Vendedor", exact: true }).click();
  await sheet.getByLabel("Sucursal").click();
  await page.getByRole("option", { name: m.branch }).click();
  await sheet.getByRole("button", { name: "Crear e invitar" }).click();
  const link = await page.getByLabel("Enlace de invitación").inputValue();
  await page.getByRole("button", { name: "Listo" }).click();
  return link;
}

/** The invited member picks their password and lands in the app, signed in. */
export async function acceptInvite(page: Page, link: string, password: string) {
  await page.context().clearCookies();
  await page.goto(new URL(link).pathname);
  await page.getByLabel("Crea tu contraseña").fill(password);
  await page.getByLabel("Repite la contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar al CRM" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

/**
 * First sign-in with a temporary password (an admin reset it):
 * the app sends them to /change-password before anything else.
 */
export async function loginFirstTime(page: Page, email: string, ownPassword: string) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL("**/change-password");
  await page.getByLabel("Contraseña actual").fill(PASSWORD);
  await page.getByLabel("Nueva contraseña", { exact: true }).fill(ownPassword);
  await page.getByLabel("Confirmar nueva contraseña").fill(ownPassword);
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

export function uniqueSuffix() {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
}

/** An estimated purchase date a month ahead (within the 12-month cap), "yyyy-mm-dd". */
export function purchaseDateAhead(): string {
  return new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
}

/** Random 10-digit phone: duplicates are rejected tenant-wide, so every run needs a fresh one. */
export function uniquePhone() {
  return `55${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
}

/** Fills the required fields of the prospect form (cold prospect). */
export async function fillProspectForm(
  page: Page,
  data: { firstName: string; lastName?: string; phone: string },
) {
  await page.getByLabel("Nombre", { exact: true }).fill(data.firstName);
  await page.getByLabel("Apellido").fill(data.lastName ?? "Prueba");
  await page.getByLabel("Teléfono").fill(data.phone);
  await page.getByLabel("Correo").fill(`${data.phone.replace(/\D/g, "")}@e2e.local`);
  await page.getByLabel("¿Cómo llegó?").click();
  await page.getByRole("option", { name: "Facebook" }).click();
  await page.getByLabel("Moto de interés").click();
  await page.getByRole("option", { name: /Urbana 150/ }).click();
  // Managers must name the responsible seller (sellers are pinned to themselves).
  const assignee = page.getByLabel("Vendedor responsable");
  if (await assignee.isEnabled()) {
    await assignee.click();
    await page.getByRole("option").first().click();
  }
}

/**
 * The password reset code Better Auth stored for `email` (no inbox in tests: in development the
 * email only goes to the server console). Reads `DATABASE_URL`, which must be the database of the
 * app under test (playwright.config loads `.env.local`; an inline env var wins).
 */
export async function passwordResetCode(email: string): Promise<string | null> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required to read the password reset code");
  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    const rows = await sql<{ value: string }[]>`
      select value from verifications
      where identifier = ${`forget-password-otp-${email.toLowerCase()}`}
      order by created_at desc limit 1`;
    const value = rows[0]?.value;
    return value ? value.slice(0, value.lastIndexOf(":")) : null;
  } finally {
    await sql.end();
  }
}

/** Names of whoever has the pending follow-ups of a lead. Same database rule as `passwordResetCode`. */
export async function pendingFollowUpOwners(prospectId: string): Promise<string[]> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required to read the follow-ups");
  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    const rows = await sql<{ name: string }[]>`
      select u.name from follow_ups f join users u on u.id = f.assigned_user_id
      where f.prospect_id = ${prospectId} and f.status = 'pending'`;
    return rows.map((r) => r.name);
  } finally {
    await sql.end();
  }
}
