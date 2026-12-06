import { expect, type Page } from "@playwright/test";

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

export function uniqueSuffix() {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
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
  await page.getByLabel("Origen del lead").click();
  await page.getByRole("option", { name: "Facebook" }).click();
  await page.getByLabel("Moto de interés").click();
  await page.getByRole("option", { name: /Urbana 150/ }).click();
}
