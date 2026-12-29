import { expect, test } from "@playwright/test";

import { USERS, login } from "./helpers";

// Nothing is saved here: the forms are filled, the page reloaded, and the drafts thrown away.
test.describe("a refresh keeps what was being typed", () => {
  test("in the new prospect page", async ({ page }) => {
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await page.locator("#p-first").fill("Borrador");
    await page.reload();
    await expect(page.locator("#p-first")).toHaveValue("Borrador");
    await expect(page.getByText("Recuperamos lo que estabas capturando")).toBeVisible();
    await page.getByRole("button", { name: "Empezar de cero" }).click();
    await expect(page.locator("#p-first")).toHaveValue("");
  });

  test("in a dialog, until it is closed", async ({ page }) => {
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects");
    await page.locator("table a[href^='/prospects/']").first().click();
    await page.getByRole("button", { name: "Registrar interacción" }).first().click();
    await page.locator("#contact-notes").fill("Pidió la ficha técnica");

    await page.reload();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.locator("#contact-notes")).toHaveValue("Pidió la ficha técnica");

    // Closing drops it: after another refresh the dialog stays closed and opens empty.
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.reload();
    await expect(page.getByRole("button", { name: "Registrar interacción" }).first()).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.getByRole("button", { name: "Registrar interacción" }).first().click();
    await expect(page.locator("#contact-notes")).toHaveValue("");
  });
});
