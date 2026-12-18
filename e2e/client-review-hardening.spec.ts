import { expect, test } from "@playwright/test";

import { USERS, fillProspectForm, login, uniquePhone, uniqueSuffix } from "./helpers";

test.describe("reglas de la revisión del cliente", () => {
  test("vendedor con un vencido: solo completar o reprogramar con motivo", async ({ page }) => {
    await login(page, USERS.sellerCentro2);
    await page.goto("/follow-ups?view=board");
    const overdue = page.getByRole("region", { name: "Vencidos" });
    await overdue.getByRole("button", { name: "Más acciones" }).first().click();
    await expect(page.getByRole("menuitem", { name: "Reprogramar" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Cancelar" })).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Eliminar" })).toHaveCount(0);

    await page.getByRole("menuitem", { name: "Reprogramar" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/puedes moverlo hasta 7 días/)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await dialog.getByLabel("Motivo").fill("El cliente pidió que le llame luego");
    await expect(dialog.getByRole("button", { name: "Guardar" })).toBeEnabled();
  });

  test("vendedor: completar un vencido pide escribir qué pasó", async ({ page }) => {
    await login(page, USERS.sellerCentro2);
    await page.goto("/follow-ups?view=board");
    await page
      .getByRole("region", { name: "Vencidos" })
      .getByRole("button", { name: "Completar" })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "Completar" })).toBeDisabled();
    // The disabled button explains itself.
    await expect(dialog.getByText("Escribe al menos 10 caracteres (llevas 0).")).toBeVisible();
    await dialog.getByLabel("Qué pasó").fill("Le llamé y no contestó");
    // Completing logs an interaction: a follow-up without type asks for one (47).
    if ((await dialog.getByLabel("Tipo de interacción").count()) > 0) {
      await expect(dialog.getByRole("button", { name: "Completar" })).toBeDisabled();
      await dialog.getByLabel("Tipo de interacción").click();
      await page.getByRole("option", { name: "Llamada" }).click();
    }
    await expect(dialog.getByRole("button", { name: "Completar" })).toBeEnabled();
  });

  test("configuración avanzada: plazo para reprogramar vencidos", async ({ page }) => {
    await login(page, USERS.admin);
    await page.goto("/settings");
    await expect(page.getByText("Configuración avanzada")).toBeVisible();
    await expect(page.getByLabel("Reprogramar seguimientos vencidos hasta")).toBeVisible();
  });

  test("un dígito de más no pasa como teléfono nuevo", async ({ page }) => {
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await fillProspectForm(page, {
      firstName: `E2E${uniqueSuffix()}`,
      phone: `${uniquePhone()}1`,
    });
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await expect(page.getByText("Captura 10 dígitos, con o sin +52")).toBeVisible();
    await expect(page).toHaveURL(/\/prospects\/new$/);
  });

  test("la fecha de compra no puede estar en el pasado", async ({ page }) => {
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await fillProspectForm(page, { firstName: `E2E${uniqueSuffix()}`, phone: uniquePhone() });
    await page.getByLabel("Fecha estimada de compra").fill("2020-01-15");
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await expect(page.getByText(/no puede estar en el pasado/)).toBeVisible();
    await expect(page).toHaveURL(/\/prospects\/new$/);
  });
});
