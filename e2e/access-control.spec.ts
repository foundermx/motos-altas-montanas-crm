import { expect, test } from "@playwright/test";

import { USERS, login } from "./helpers";

test.describe("control de acceso por rol", () => {
  test("vendedor: sin acceso a administración y sin sucursal ajena", async ({ page }) => {
    await login(page, USERS.sellerCentro1);
    // Navigation only shows what the role may use.
    const nav = page.getByRole("navigation").or(page.locator("[data-slot=sidebar]"));
    await expect(nav.getByRole("link", { name: "Prospectos" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Usuarios" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Catálogos" })).toHaveCount(0);

    // Direct URL access is refused server-side.
    for (const path of ["/users", "/catalogs", "/settings", "/branches", "/activity"]) {
      await page.goto(path);
      await expect(page.getByText("No tienes permiso para ver esta página")).toBeVisible();
    }

    // Prospect list never shows the other branch.
    await page.goto("/prospects");
    await expect(page.getByText("Sucursal Norte")).toHaveCount(0);
  });

  test("gerente de sucursal: solo su sucursal en prospectos y usuarios", async ({ page }) => {
    await login(page, USERS.branchManagerCentro);
    await page.goto("/prospects");
    await expect(page.getByRole("heading", { name: "Prospectos" })).toBeVisible();
    await expect(page.getByText("Sucursal Norte")).toHaveCount(0);
    await page.goto("/users");
    await expect(page.getByRole("heading", { name: "Usuarios" })).toBeVisible();
    const table = page.getByRole("table");
    await expect(table.getByText("Nora Norte")).toHaveCount(0);
    await expect(table.getByText("Carla Centro")).toBeVisible();
  });

  test("gerente general: ve todo pero no administra catálogos", async ({ page }) => {
    await login(page, USERS.generalManager);
    await page.goto("/prospects");
    await expect(page.getByText("Sucursal Norte").first()).toBeVisible();
    await page.goto("/catalogs");
    await expect(page.getByText("No tienes permiso para ver esta página")).toBeVisible();
  });
});
