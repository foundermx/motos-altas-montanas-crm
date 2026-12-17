import { expect, test } from "@playwright/test";

import { USERS, fillProspectForm, login, uniquePhone, uniqueSuffix } from "./helpers";

test.describe("requerimientos del cliente (parte 2)", () => {
  test("el vendedor cancela su lead solo con un motivo escrito", async ({ page }) => {
    const firstName = `E2E${uniqueSuffix()}`;
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await fillProspectForm(page, { firstName, phone: uniquePhone() });
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);

    // A lead leaves Nuevo (cancelling included) only with a logged interaction.
    await page.getByRole("button", { name: "Registrar interacción" }).click();
    const logDialog = page.getByRole("dialog");
    await logDialog.getByLabel("Tipo").click();
    await page.getByRole("option", { name: "Llamada" }).click();
    await logDialog.getByRole("button", { name: "Registrar", exact: true }).click();
    await expect(logDialog).toBeHidden();

    await page.getByRole("combobox", { name: "Etapa" }).click();
    await page.getByRole("option", { name: "No interesado" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Cancelar prospecto").first()).toBeVisible();
    // Too short → refused.
    await dialog.getByLabel("Motivo de la cancelación").fill("no");
    await dialog.getByRole("button", { name: "Cancelar prospecto" }).click();
    await expect(dialog.getByText("Escribe al menos 10 caracteres")).toBeVisible();

    await dialog.getByLabel("Motivo de la cancelación").fill("No contestó en cinco intentos (E2E)");
    await dialog.getByRole("button", { name: "Cancelar prospecto" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("No contestó en cinco intentos (E2E)")).toBeVisible();
  });

  test("el administrador renombra una temperatura y se refleja en el sistema", async ({ page }) => {
    await login(page, USERS.admin);
    await page.goto("/catalogs?tab=temperatures");
    const name = page.locator("#temp-cold");
    await name.fill("Frío E2E");
    await page.getByRole("button", { name: "Guardar temperaturas" }).click();
    await expect(page.getByText("Temperaturas actualizadas")).toBeVisible();

    await page.goto("/prospects?temperature=cold");
    await expect(page.getByText("Frío E2E").first()).toBeVisible();

    // Restore the default so other runs see the seed names.
    await page.goto("/catalogs?tab=temperatures");
    await page.locator("#temp-cold").fill("Frío");
    await page.getByRole("button", { name: "Guardar temperaturas" }).click();
    await expect(page.getByText("Temperaturas actualizadas")).toBeVisible();
  });

  test("seguimientos: vista de tablero por urgencia", async ({ page }) => {
    await login(page, USERS.sellerCentro2);
    await page.goto("/follow-ups?view=board");
    for (const col of ["Vencidos", "Hoy", "Próximos 7 días", "Después"]) {
      await expect(page.getByRole("region", { name: col })).toBeVisible();
    }
  });
});
