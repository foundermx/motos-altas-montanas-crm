import { expect, test } from "@playwright/test";

import { PASSWORD, USERS, login, uniqueSuffix } from "./helpers";

/** Third round of the branch-manager QA (findings 20–26). */
test.describe("gerente: tercera revisión", () => {
  test("un usuario dado de baja no puede entrar ni recibir prospectos", async ({ page }) => {
    const suffix = uniqueSuffix();
    const name = `Baja E2E ${suffix}`;
    const email = `e2e-baja-${suffix}@demo.local`;

    await login(page, USERS.admin);
    await page.goto("/users");
    await page.getByRole("button", { name: "Nuevo usuario" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Nombre").fill(name);
    await sheet.getByLabel("Correo").fill(email);
    await sheet.getByLabel("Contraseña inicial").fill(PASSWORD);
    await sheet.getByLabel("Rol").click();
    await page.getByRole("option", { name: "Vendedor", exact: true }).click();
    await sheet.getByLabel("Sucursal").click();
    await page.getByRole("option", { name: "Sucursal Centro" }).click();
    await sheet.getByRole("button", { name: /Crear/ }).click();
    await expect(sheet).toBeHidden();

    await page.goto(`/users?q=${encodeURIComponent(email)}`);
    await page
      .getByRole("row", { name: new RegExp(name) })
      .getByLabel("Acciones")
      .click();
    await page.getByRole("menuitem", { name: "Desactivar" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Dar de baja" }).click();
    await expect(page.getByText("Usuario dado de baja")).toBeVisible();

    // No longer offered as a seller (the server refuses it too: get-assignable-users.test.ts).
    await page.goto("/prospects");
    await page.getByRole("combobox", { name: "Vendedor" }).click();
    await expect(page.getByRole("option", { name })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // Right password, deactivated member: a clear refusal and no session.
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByText("Tu acceso está desactivado")).toBeVisible();
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
  });
});
