import { expect, test } from "@playwright/test";

import { PASSWORD, USERS, inviteSeller, login, loginFirstTime, uniqueSuffix } from "./helpers";

test.describe("perfil propio", () => {
  test("un vendedor edita su nombre y cambia su contraseña", async ({ page }) => {
    const suffix = uniqueSuffix();
    const email = `e2e-perfil-${suffix}@demo.local`;
    const newPassword = `Nueva${suffix}!!`;

    // A dedicated user so the seed credentials used by other specs stay untouched.
    await login(page, USERS.admin);
    await inviteSeller(page, { name: `Perfil E2E ${suffix}`, email, branch: "Sucursal Centro" });
    // Instead of the link, the admin gives them a temporary password.
    await page.goto(`/users?q=${encodeURIComponent(email)}`);
    await page.getByRole("button", { name: `Acciones de Perfil E2E ${suffix}` }).click();
    await page.getByRole("menuitem", { name: "Restablecer contraseña" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nueva contraseña", { exact: true }).fill(PASSWORD);
    await dialog.getByLabel("Confirmar contraseña").fill(PASSWORD);
    await dialog.getByRole("button", { name: "Restablecer" }).click();
    await expect(dialog).toBeHidden();

    await page.context().clearCookies();
    // With a temporary password: the first sign-in forces a change.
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
