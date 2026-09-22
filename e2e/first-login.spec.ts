import { expect, test } from "@playwright/test";

import {
  FORCED_CHANGE_DIALOG,
  PASSWORD,
  USERS,
  completeForcedPasswordChange,
  createSeller,
  login,
  uniqueSuffix,
} from "./helpers";

test.describe("primer inicio de sesión", () => {
  test("un usuario nuevo debe reemplazar la contraseña genérica antes de usar la app", async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const email = `e2e-primer-${suffix}@demo.local`;
    const ownPassword = `Propia${suffix}!!`;
    const resetPassword = `Reset${suffix}!!`;

    await login(page, USERS.admin);
    await createSeller(page, `Primer E2E ${suffix}`, email, "Sucursal Centro");

    await page.context().clearCookies();
    await login(page, email);

    // Blocking modal: cannot be dismissed and follows the user across pages.
    const dialog = page.getByRole("dialog", { name: FORCED_CHANGE_DIALOG });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await page.goto("/prospects");
    await expect(dialog).toBeVisible();

    // The generic password is verified before accepting the new one.
    await dialog.getByLabel("Contraseña actual").fill("incorrecta-123");
    await dialog.getByLabel("Nueva contraseña", { exact: true }).fill(ownPassword);
    await dialog.getByLabel("Confirmar nueva contraseña").fill(ownPassword);
    await dialog.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(dialog.getByText("La contraseña actual no es correcta")).toBeVisible();

    await dialog.getByLabel("Contraseña actual").fill(PASSWORD);
    await dialog.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Stays gone after a reload and a fresh login with the new password.
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(dialog).toBeHidden();
    await page.context().clearCookies();
    await login(page, email, ownPassword);
    await expect(dialog).toBeHidden();

    // An admin reset hands out another generic password ⇒ forced again on the next sign-in.
    await page.context().clearCookies();
    await login(page, USERS.admin);
    await page.goto(`/users?q=${encodeURIComponent(email)}`);
    const row = page.getByRole("row", { name: new RegExp(email) });
    await row.getByRole("button", { name: "Acciones" }).click();
    await page.getByRole("menuitem", { name: "Restablecer contraseña" }).click();
    const reset = page.getByRole("dialog", { name: "Restablecer contraseña" });
    await reset.getByLabel("Nueva contraseña", { exact: true }).fill(resetPassword);
    await reset.getByLabel("Confirmar contraseña").fill(resetPassword);
    await reset.getByRole("button", { name: "Restablecer" }).click();
    await expect(reset).toBeHidden();

    await page.context().clearCookies();
    await login(page, email, resetPassword);
    await completeForcedPasswordChange(page, resetPassword, `Final${suffix}!!`);
    await expect(page.getByText("Vendedor · Sucursal Centro")).toBeVisible();
  });
});
