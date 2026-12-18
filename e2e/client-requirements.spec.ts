import { expect, test } from "@playwright/test";

import {
  fillProspectForm,
  login,
  purchaseDateAhead,
  uniquePhone,
  uniqueSuffix,
  USERS,
} from "./helpers";

test.describe("requerimientos del cliente (parte 1)", () => {
  test("un teléfono ya registrado no se puede volver a dar de alta en ninguna sucursal", async ({
    page,
  }) => {
    const phone = uniquePhone();
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await fillProspectForm(page, { firstName: `E2E${uniqueSuffix()}`, phone });
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);

    // Someone of ANOTHER branch tries the same phone (formatted differently).
    await page.context().clearCookies();
    await login(page, USERS.branchManagerNorte);
    await page.goto("/prospects/new");
    await fillProspectForm(page, {
      firstName: `E2E${uniqueSuffix()}`,
      phone: `+52 ${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`,
    });
    // Immediate check on blur…
    await expect(page.getByText(/Este teléfono ya está registrado/)).toBeVisible();
    // …and the server refuses it on save.
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await expect(page.getByText(/Ya registrado: en otra sucursal/)).toBeVisible();
    await expect(page.getByText(/Ya registrado: #\d+/)).toHaveCount(0);
    await expect(page).toHaveURL(/\/prospects\/new$/);
  });

  test("vendedor con seguimientos vencidos queda bloqueado hasta que lo autorizan", async ({
    page,
  }) => {
    // vendedor2 always has overdue follow-ups in the seed.
    await login(page, USERS.sellerCentro2);
    await page.goto("/prospects/new");
    // Not a dead end: the reason opens as a window over the list, which stays usable. A re-run on
    // the same day may find the seller already authorized.
    const blockedWindow = page.getByRole("dialog");
    await expect(blockedWindow.or(page.getByText("Alta autorizada"))).toBeVisible();
    if (await blockedWindow.isVisible()) {
      await expect(page).toHaveURL(/\/prospects\?blocked=1$/);
      await expect(blockedWindow.getByText(/seguimientos? vencidos?/).first()).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(blockedWindow).toBeHidden();
      await expect(page.getByRole("heading", { name: "Prospectos" })).toBeVisible();
      await page.getByRole("button", { name: "Nuevo prospecto" }).first().click();
      await expect(blockedWindow).toBeVisible();
    }

    const requestButton = page.getByRole("button", { name: "Solicitar autorización" });
    if (await requestButton.isVisible()) {
      // Empty reason: refused next to the field (48).
      await requestButton.click();
      await expect(page.getByText(/Escribe para qué necesitas el alta/)).toBeVisible();
      await page.getByLabel("Motivo", { exact: true }).fill("Cliente en piso (E2E)");
      await requestButton.click();
      await expect(page.getByText("Solicitud enviada", { exact: true })).toBeVisible();
    }

    // A manager of another branch doesn't even see the request…
    await page.context().clearCookies();
    await login(page, USERS.branchManagerNorte);
    await page.goto("/authorizations");
    await expect(page.getByRole("heading", { name: "Autorizaciones" })).toBeVisible();
    await expect(page.getByRole("row", { name: /Valeria Ventas/ })).toHaveCount(0);

    // …the seller's branch manager approves it.
    await page.context().clearCookies();
    await login(page, USERS.branchManagerCentro);
    await page.goto("/authorizations");
    // Why the seller is blocked: the overdue follow-ups, with their leads.
    const blocked = page.getByTestId("blocked-seller").filter({ hasText: "Valeria Ventas" });
    await expect(blocked.getByText(/seguimientos? vencidos?$/)).toBeVisible();
    await expect(blocked.getByText(/^Vencido · /).first()).toBeVisible();
    const row = page.getByRole("row", { name: /Valeria Ventas/ }).filter({
      has: page.getByRole("button", { name: "Autorizar" }),
    });
    if ((await row.count()) > 0) {
      // The sidebar counter says what it counts (49).
      await expect(page.getByLabel(/^\d+ solicitud(es)? pendientes?$/)).toBeVisible();
      await row.first().getByRole("button", { name: "Autorizar" }).click();
      // One click is not enough: a short confirmation names the seller and the deadline (48).
      const confirm = page.getByRole("alertdialog");
      await expect(confirm.getByText(/válida hasta las 23:59 de hoy/)).toBeVisible();
      await confirm.getByRole("button", { name: "Autorizar" }).click();
      await expect(page.getByText("Alta autorizada")).toBeVisible();
      // The request's notice in the bell now tells how it ended, and is read (49).
      await page.getByRole("button", { name: /^Notificaciones/ }).click();
      await expect(
        page.getByRole("menuitem", { name: /Valeria Ventas: solicitud autorizada/ }).first(),
      ).toBeVisible();
      await page.keyboard.press("Escape");
    }

    // Now the seller sees the form, with the authorization banner.
    await page.context().clearCookies();
    await login(page, USERS.sellerCentro2);
    await page.goto("/prospects/new");
    await expect(page.getByText("Alta autorizada")).toBeVisible();
    await expect(page.getByRole("button", { name: "Crear prospecto" })).toBeVisible();
  });

  test("supervisor puede administrar el catálogo de motos; gerente de sucursal no", async ({
    page,
  }) => {
    await login(page, USERS.generalManager);
    await page.goto("/products");
    await expect(page.getByRole("button", { name: /Nuevo producto|Nueva moto/ })).toBeVisible();

    await page.context().clearCookies();
    await login(page, USERS.branchManagerCentro);
    await page.goto("/products");
    await expect(page.getByRole("button", { name: /Nuevo producto|Nueva moto/ })).toHaveCount(0);
  });

  test("Caliente de contado sin enganche muestra el error en el formulario", async ({ page }) => {
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await fillProspectForm(page, { firstName: `E2E${uniqueSuffix()}`, phone: uniquePhone() });
    await page.getByLabel("Fecha estimada de compra").fill(purchaseDateAhead());
    await page.getByLabel("Método de pago").click();
    await page.getByRole("option", { name: "Contado" }).click();
    await page.getByLabel("Forma de pago").click();
    await page.getByRole("option", { name: "Tarjeta" }).click();
    await page.getByRole("radio", { name: "Caliente" }).click();
    await page.getByRole("button", { name: "Crear prospecto" }).click();

    await expect(page.getByText(/requiere enganche o apartado/)).toBeVisible();
    await expect(page).toHaveURL(/\/prospects\/new$/);

    // Marking the down payment clears the error and the lead saves.
    await page.getByLabel("Enganche / apartado realizado").click();
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);
  });

  test("dashboard: temperatura y eliminados por mes", async ({ page }) => {
    await login(page, USERS.admin);
    const charts = page.getByTestId("dashboard-charts");
    await expect(charts.getByText("Temperatura de prospectos")).toBeVisible();
    await expect(charts.getByText("Prospectos eliminados por mes")).toBeVisible();
    await expect(charts.getByText("Sin prospectos eliminados")).toHaveCount(0);
  });
});
