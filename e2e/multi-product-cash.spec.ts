import { expect, test } from "@playwright/test";

import {
  fillProspectForm,
  login,
  purchaseDateAhead,
  uniquePhone,
  uniqueSuffix,
  USERS,
} from "./helpers";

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
    // More than one unit while financed is flagged as soon as it is typed, and refused on submit.
    await page.getByLabel("Cantidad").first().fill("2");
    await expect(page.getByText(/solo se permite de contado/)).toBeVisible();
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await expect(page.getByText(/solo se permite de contado/)).toBeVisible();

    await page.getByLabel("Método de pago").click();
    await page.getByRole("option", { name: "Contado" }).click();
    // Fixed by switching to cash: the error goes away right then.
    await expect(page.getByText(/solo se permite de contado/)).toBeHidden();
    // Cash may be paid by card or in cash; the choice is required.
    await page.getByLabel("Forma de pago").click();
    await page.getByRole("option", { name: "Efectivo" }).click();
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
    await expect(page.getByText("· Efectivo")).toBeVisible();
  });
});

test.describe("crédito aprobado", () => {
  test("al aprobarse el crédito el lead pasa solo a Tibio y se le avisa al vendedor", async ({
    page,
  }) => {
    const firstName = `E2E${uniqueSuffix()}`;
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await fillProspectForm(page, { firstName, phone: uniquePhone() });

    await page.getByLabel("Fecha estimada de compra").fill(purchaseDateAhead());
    await page.getByLabel("Método de pago").click();
    await page.getByRole("option", { name: "Financiado" }).click();
    await expect(page.getByLabel("Forma de pago")).toHaveValue("Tarjeta");
    await page.getByLabel("Financiera").click();
    await page.getByRole("option").nth(1).click();
    await page.getByLabel("Estatus del crédito").click();
    await page.getByRole("option", { name: "Aprobado" }).click();

    await expect(page.getByText(/el prospecto cambió automáticamente a Tibio/)).toBeVisible();
    await expect(page.getByRole("radio", { name: "Tibio" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(page.getByRole("radio", { name: "Frío" })).toBeDisabled();

    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);
    await expect(page.getByText("· Tarjeta")).toBeVisible();
    await expect(page.getByText("Tibio").first()).toBeVisible();
  });
});
