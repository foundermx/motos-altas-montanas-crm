import { expect, test } from "@playwright/test";

import { PASSWORD, USERS, login, loginFirstTime, uniqueSuffix } from "./helpers";

test.describe("perfil propio", () => {
  test("un vendedor edita su nombre y cambia su contraseña", async ({ page }) => {
    const suffix = uniqueSuffix();
    const email = `e2e-perfil-${suffix}@demo.local`;
    const newPassword = `Nueva${suffix}!!`;

    // A dedicated user so the seed credentials used by other specs stay untouched.
    await login(page, USERS.admin);
    await page.goto("/users");
    await page.getByRole("button", { name: "Nuevo usuario" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Nombre").fill(`Perfil E2E ${suffix}`);
    await sheet.getByLabel("Correo").fill(email);
    await sheet.getByLabel("Contraseña inicial").fill(PASSWORD);
    await sheet.getByLabel("Rol").click();
    await page.getByRole("option", { name: "Vendedor", exact: true }).click();
    await sheet.getByLabel("Sucursal").click();
    await page.getByRole("option", { name: "Sucursal Centro" }).click();
    await sheet.getByRole("button", { name: /Crear/ }).click();
    await expect(sheet).toBeHidden();

    await page.context().clearCookies();
    // Created with a temporary password: the first sign-in forces a change.
    const ownPassword = `Propia${suffix}!!`;
    await loginFirstTime(page, email, ownPassword);

    // Reachable from the user menu; no admin permission needed.
    await page.getByRole("button", { name: new RegExp(`Perfil E2E ${suffix}`) }).click();
    await page.getByRole("menuitem", { name: "Mi perfil" }).click();
    await page.waitForURL("**/profile");
    await expect(page.getByRole("heading", { level: 1, name: "Mi perfil" })).toBeVisible();
    await expect(page.getByLabel("Rol")).toHaveValue("Vendedor");
    await expect(page.getByLabel("Sucursal")).toHaveValue("Sucursal Centro");

    await page.getByLabel("Nombre", { exact: true }).fill(`Perfil Editado ${suffix}`);
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Perfil actualizado")).toBeVisible();
    await expect(
      page.getByRole("button", { name: new RegExp(`Perfil Editado ${suffix}`) }),
    ).toBeVisible();

    // Wrong current password is rejected inline.
    await page.getByLabel("Contraseña actual").fill("incorrecta-123");
    await page.getByLabel("Nueva contraseña", { exact: true }).fill(newPassword);
    await page.getByLabel("Confirmar nueva contraseña").fill(newPassword);
    await page.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(page.getByText("La contraseña actual no es correcta")).toBeVisible();

    await page.getByLabel("Contraseña actual").fill(ownPassword);
    await page.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(page.getByText("Contraseña actualizada")).toBeVisible();

    // The current session survives the change; the new password works on a fresh login.
    await page.goto("/prospects");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(newPassword);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await page.waitForURL((url) => url.pathname === "/");
    await expect(page.getByText("Vendedor · Sucursal Centro")).toBeVisible();
  });
});
