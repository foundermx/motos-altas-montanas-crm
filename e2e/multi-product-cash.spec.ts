import { expect, test } from "@playwright/test";

import { USERS, fillProspectForm, login, uniquePhone, uniqueSuffix } from "./helpers";

test.describe("varias motos por lead (solo de contado)", () => {
  test("con financiamiento no se puede agregar otra moto; de contado sí, con cantidad", async ({
    page,
  }) => {
    const firstName = `E2E${uniqueSuffix()}`;
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await fillProspectForm(page, { firstName, phone: uniquePhone() });

    const addMoto = page.getByRole("button", { name: "Agregar otra moto" });
    await expect(addMoto).toBeDisabled();

    await page.getByLabel("Método de pago").click();
    await page.getByRole("option", { name: "Financiado" }).click();
    await expect(addMoto).toBeDisabled();
    // More than one unit while financed is refused.
    await page.getByLabel("Cantidad").first().fill("2");
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await expect(page.getByText(/solo se permite de contado/)).toBeVisible();

    await page.getByLabel("Método de pago").click();
    await page.getByRole("option", { name: "Contado" }).click();
    await expect(addMoto).toBeEnabled();
    await addMoto.click();
    await page.locator("#p-product-1").click();
    await page.getByRole("option", { name: /Deportiva 250/ }).click();
    await page.getByLabel("Cantidad").nth(1).fill("3");

    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);
    await expect(page.getByText("Motos de interés")).toBeVisible();
    await expect(page.getByText(/Urbana 150/).first()).toBeVisible();
    await expect(page.getByText(/Deportiva 250/).first()).toBeVisible();
    await expect(page.getByText("× 3")).toBeVisible();
  });
});
