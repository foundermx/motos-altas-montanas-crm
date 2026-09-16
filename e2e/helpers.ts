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
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

export function uniqueSuffix() {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
}
