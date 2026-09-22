import { expect, test } from "@playwright/test";

import {
  PASSWORD,
  USERS,
  completeForcedPasswordChange,
  createSeller,
  login,
  uniqueSuffix,
} from "./helpers";

test.describe("administración", () => {
  test("admin crea un vendedor y éste puede iniciar sesión con su alcance", async ({ page }) => {
    const suffix = uniqueSuffix();
    const email = `e2e-${suffix}@demo.local`;

    await login(page, USERS.admin);
    await createSeller(page, `Vendedor E2E ${suffix}`, email, "Sucursal Norte");

    await page.context().clearCookies();
    await login(page, email);
    // The generic password must be replaced before using the app.
    await completeForcedPasswordChange(page, PASSWORD, `Propia${suffix}!!`);
    await expect(page.getByText("Vendedor · Sucursal Norte")).toBeVisible();
    await page.goto("/prospects");
    await expect(page.getByText("Sin prospectos")).toBeVisible();
  });

  test("admin edita catálogos: crea una etapa y una fuente", async ({ page }) => {
    const suffix = uniqueSuffix();
    await login(page, USERS.admin);
    await page.goto("/catalogs");
    await page.getByRole("button", { name: "Nueva etapa" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nombre").fill(`Etapa ${suffix}`);
    await dialog.getByRole("button", { name: "Crear etapa" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(`Etapa ${suffix}`)).toBeVisible();

    await page.goto("/catalogs?tab=lead_source");
    await page.getByRole("button", { name: "Agregar" }).click();
    await page.getByRole("dialog").getByLabel("Etiqueta").fill(`Fuente ${suffix}`);
    await page.getByRole("dialog").getByRole("button", { name: "Crear" }).click();
    await expect(page.getByText(`Fuente ${suffix}`)).toBeVisible();
  });
});
