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

    // CSV export is admin/GM only: no button, and the routes refuse the seller server-side.
    await expect(page.getByRole("link", { name: "Exportar CSV" })).toHaveCount(0);
    for (const path of [
      "/api/prospects/export",
      "/api/users/export",
      "/api/products/export",
      "/api/follow-ups/export",
    ]) {
      const res = await page.request.get(path);
      expect(res.status(), path).toBe(403);
    }
  });

  test("gerente general: exporta las listas filtradas a CSV", async ({ page }) => {
    await login(page, USERS.generalManager);
    for (const [path, name] of [
      ["/api/prospects/export", "prospectos"],
      ["/api/users/export", "usuarios"],
      ["/api/products/export", "productos"],
      ["/api/follow-ups/export", "seguimientos"],
    ] as const) {
      const res = await page.request.get(path);
      expect(res.status(), path).toBe(200);
      expect(res.headers()["content-type"]).toContain("text/csv");
      expect(res.headers()["content-disposition"]).toContain(name);
    }
    // The button is visible on a filtered list.
    await page.goto("/prospects");
    await expect(page.getByRole("link", { name: "Exportar CSV" })).toBeVisible();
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

  test("identidad de autoservicio bloqueada por HTTP (sign-up y update-user)", async ({ page }) => {
    await login(page, USERS.sellerCentro1);
    // Same browser context → the session cookie travels with these requests.
    const signUp = await page.request.post("/api/auth/sign-up/email", {
      data: { email: "e2e-intruso@demo.local", password: "Password123!", name: "Intruso" },
    });
    expect(signUp.status()).toBe(404);
    const updateUser = await page.request.post("/api/auth/update-user", {
      data: { name: "Admin", image: "https://evil.example/pixel.png" },
    });
    expect(updateUser.status()).toBe(404);
  });

  test("gerente de sucursal: solo ve y gestiona usuarios de su sucursal", async ({ page }) => {
    await login(page, USERS.branchManagerCentro);
    // Neither URL filters nor the "all" status widen the scope.
    await page.goto(`/users?status=all&role=seller&q=${encodeURIComponent("@demo.local")}`);
    const table = page.getByRole("table");
    await expect(table.getByRole("cell", { name: USERS.sellerCentro1 })).toBeVisible();
    await expect(table.getByRole("cell", { name: USERS.sellerNorte1 })).toHaveCount(0);
    await page.goto("/users?status=all");
    await expect(table.getByRole("cell", { name: USERS.admin })).toHaveCount(0);
    await expect(table.getByRole("cell", { name: USERS.generalManager })).toHaveCount(0);
    await expect(table.getByRole("cell", { name: USERS.branchManagerNorte })).toHaveCount(0);

    // The role filter only offers roles that exist inside a branch.
    await page.getByRole("combobox", { name: "Rol" }).click();
    await expect(page.getByRole("option", { name: "Vendedor" })).toBeVisible();
    await expect(page.getByRole("option", { name: "Director / Admin" })).toHaveCount(0);
    await expect(page.getByRole("option", { name: "Gerente General" })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // New users are always sellers of the manager's own branch (both selects locked).
    await page.getByRole("button", { name: "Nuevo usuario" }).first().click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByLabel("Rol")).toBeDisabled();
    await expect(sheet.getByLabel("Rol")).toHaveText(/Vendedor/);
    await expect(sheet.getByLabel("Sucursal")).toBeDisabled();
    await expect(sheet.getByLabel("Sucursal")).toHaveText(/Sucursal Centro/);
  });

  test("gerente general: ve todo pero no administra catálogos", async ({ page }) => {
    await login(page, USERS.generalManager);
    await page.goto("/prospects");
    await expect(page.getByText("Sucursal Norte").first()).toBeVisible();
    await page.goto("/catalogs");
    await expect(page.getByText("No tienes permiso para ver esta página")).toBeVisible();
  });
});

test("el inicio de sesión no queda recordado si no se pide", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByLabel("Recordarme")).not.toBeChecked();
});
