import { expect, test } from "@playwright/test";

import { USERS, login, uniqueSuffix } from "./helpers";

test.describe("flujo comercial del vendedor", () => {
  test("crear prospecto, registrar interacción, programar y completar seguimiento, cambiar etapa", async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const firstName = `E2E${suffix}`;

    await login(page, USERS.sellerCentro1);

    // Create
    await page.goto("/prospects/new");
    await page.getByLabel("Nombre", { exact: true }).fill(firstName);
    await page.getByLabel("Apellido").fill("Prueba");
    await page.getByLabel("Teléfono").fill("5512345678");
    await page.getByLabel("Notas").fill("Creado por prueba E2E");
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: `${firstName} Prueba` })).toBeVisible();
    const prospectUrl = page.url();

    // Interaction
    await page.getByRole("button", { name: "Registrar interacción" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Tipo").click();
    await page.getByRole("option", { name: "Llamada" }).click();
    await dialog.getByLabel("Notas").fill("Llamada de prueba E2E");
    await dialog.getByRole("button", { name: "Registrar", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Llamada de prueba E2E")).toBeVisible();

    // Follow-up
    await page.getByRole("button", { name: "Programar seguimiento" }).click();
    const fuDialog = page.getByRole("dialog");
    await fuDialog.getByLabel("Título").fill("Seguimiento E2E");
    await fuDialog.getByRole("button", { name: "Programar" }).click();
    await expect(fuDialog).toBeHidden();
    await expect(page.getByText("Seguimiento E2E")).toBeVisible();

    // Complete it
    await page.getByRole("button", { name: "Completar" }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Completar" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByText("Sin seguimientos pendientes")).toBeVisible();

    // Stage change via the header select
    await page.getByRole("combobox", { name: "Etapa" }).click();
    await page.getByRole("option", { name: "Contactado" }).click();
    await expect(page.getByText("Etapa actualizada")).toBeVisible();
    await page.goto(prospectUrl);
    await expect(page.getByRole("combobox", { name: "Etapa" })).toContainText("Contactado");

    // Another seller of the same branch cannot open it
    await page.context().clearCookies();
    await login(page, USERS.sellerCentro2);
    await page.goto(prospectUrl);
    await expect(page.getByText("Página no encontrada")).toBeVisible();

    // The branch manager can, and sees the audit trail
    await page.context().clearCookies();
    await login(page, USERS.branchManagerCentro);
    await page.goto(prospectUrl);
    await expect(page.getByRole("heading", { name: `${firstName} Prueba` })).toBeVisible();
    await expect(page.getByText("Historial de cambios")).toBeVisible();
  });
});
