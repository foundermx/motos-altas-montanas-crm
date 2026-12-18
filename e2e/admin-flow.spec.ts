import { expect, test } from "@playwright/test";

import { USERS, login, loginFirstTime, uniqueSuffix } from "./helpers";

test.describe("administración", () => {
  test("admin crea un vendedor y éste puede iniciar sesión con su alcance", async ({ page }) => {
    const suffix = uniqueSuffix();
    const email = `e2e-${suffix}@demo.local`;

    await login(page, USERS.admin);
    await page.goto("/users");
    await page.getByRole("button", { name: "Nuevo usuario" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Nombre").fill(`Vendedor E2E ${suffix}`);
    await sheet.getByLabel("Correo").fill(email);
    await sheet.getByLabel("Contraseña inicial").fill("Password123!");
    await sheet.getByLabel("Rol").click();
    await page.getByRole("option", { name: "Vendedor", exact: true }).click();
    await sheet.getByLabel("Sucursal").click();
    await page.getByRole("option", { name: "Sucursal Norte" }).click();
    await sheet.getByRole("button", { name: /Crear/ }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("cell", { name: email })).toBeVisible();

    await page.context().clearCookies();
    await loginFirstTime(page, email, "Propia-e2e-123!");
    await expect(page.getByText("Vendedor · Sucursal Norte")).toBeVisible();
    await page.goto("/prospects");
    await expect(page.getByText("Sin prospectos")).toBeVisible();
  });

  test("admin cambia la retención de la bitácora y la página de actividad lo refleja", async ({
    page,
  }) => {
    await login(page, USERS.admin);
    await page.goto("/settings");
    const retention = page.getByRole("combobox", { name: "Retención de la bitácora" });
    await retention.click();
    await page.getByRole("option", { name: "6 meses" }).click();
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Configuración guardada")).toBeVisible();

    await page.goto("/activity");
    await expect(page.getByText("se conservan 6 meses")).toBeVisible();
    // The change itself is audited (permanent row); the chip exposes the full diff as `title`.
    await expect(page.getByTitle("Retención de la bitácora (meses): 2 → 6").first()).toBeVisible();

    // Leave the seed tenant as it was (new tenants start at 2 months, 46).
    await page.goto("/settings");
    await retention.click();
    await page.getByRole("option", { name: "2 meses", exact: true }).click();
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Configuración guardada")).toBeVisible();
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
