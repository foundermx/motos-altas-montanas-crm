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

export const FORCED_CHANGE_DIALOG = "Actualiza tu contraseña";

export async function login(page: Page, email: string, password: string = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  // A user still on an admin-chosen password lands on the blocking modal instead of the page.
  await expect(
    page
      .getByRole("heading", { level: 1 })
      .or(page.getByRole("dialog", { name: FORCED_CHANGE_DIALOG })),
  ).toBeVisible();
}

/** Completes the first-sign-in modal (identity created/reset by an admin with a generic password). */
export async function completeForcedPasswordChange(page: Page, current: string, next: string) {
  const dialog = page.getByRole("dialog", { name: FORCED_CHANGE_DIALOG });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Contraseña actual").fill(current);
  await dialog.getByLabel("Nueva contraseña", { exact: true }).fill(next);
  await dialog.getByLabel("Confirmar nueva contraseña").fill(next);
  await dialog.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(dialog).toBeHidden();
}

/** Admin-side: creates a seller in `branch` with the generic PASSWORD and returns to /users. */
export async function createSeller(page: Page, name: string, email: string, branch: string) {
  await page.goto("/users");
  await page.getByRole("button", { name: "Nuevo usuario" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nombre").fill(name);
  await sheet.getByLabel("Correo").fill(email);
  await sheet.getByLabel("Contraseña inicial").fill(PASSWORD);
  await sheet.getByLabel("Rol").click();
  await page.getByRole("option", { name: "Vendedor", exact: true }).click();
  await sheet.getByLabel("Sucursal").click();
  await page.getByRole("option", { name: branch }).click();
  await sheet.getByRole("button", { name: /Crear/ }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("cell", { name: email })).toBeVisible();
}

export function uniqueSuffix() {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
}
