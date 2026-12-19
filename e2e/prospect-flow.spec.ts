import { expect, test } from "@playwright/test";

import { USERS, fillProspectForm, login, uniquePhone, uniqueSuffix } from "./helpers";

test.describe("flujo comercial del vendedor", () => {
  test("crear prospecto, registrar interacción, programar y completar seguimiento, cambiar etapa", async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const firstName = `E2E${suffix}`;

    await login(page, USERS.sellerCentro1);

    // Create
    await page.goto("/prospects/new");
    await fillProspectForm(page, { firstName, phone: uniquePhone() });
    await page.getByLabel("Notas").fill("Creado por prueba E2E");
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);
    await expect(
      page.getByRole("heading", { name: new RegExp(`#\\d+ · ${firstName} Prueba`) }),
    ).toBeVisible();
    const prospectUrl = page.url();

    // Leaving Nuevo without any interaction is refused
    await page.getByRole("combobox", { name: "Etapa" }).click();
    await page.getByRole("option", { name: "Contactado" }).click();
    await expect(page.getByText("Registra al menos una interacción")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Etapa" })).toContainText("Nuevo");

    // Interaction
    await page.getByRole("button", { name: "Registrar interacción" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("radio", { name: "Llamada" }).click();
    await dialog.getByLabel("Notas").fill("Llamada de prueba E2E");
    await dialog.getByRole("button", { name: "Registrar", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Llamada de prueba E2E")).toBeVisible();
    // Sellers never delete history, not even what they logged.
    await expect(page.getByRole("button", { name: "Eliminar interacción" })).toHaveCount(0);

    // Follow-up: a past date is refused next to the field; the default (tomorrow) goes through
    await page.getByRole("button", { name: "Programar seguimiento" }).click();
    const fuDialog = page.getByRole("dialog");
    await fuDialog.getByLabel("Título").fill("Seguimiento E2E");
    const due = fuDialog.getByLabel("Fecha y hora");
    await expect(due).toHaveAttribute("min", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    const tomorrow = await due.inputValue();
    await due.fill("2020-01-01T10:00");
    await fuDialog.getByRole("button", { name: "Programar" }).click();
    await expect(fuDialog.getByText("Esa fecha y hora ya pasaron")).toBeVisible();
    await due.fill(tomorrow);
    await fuDialog.getByRole("button", { name: "Programar" }).click();
    await expect(fuDialog).toBeHidden();
    await expect(page.getByText("Seguimiento E2E")).toBeVisible();

    // Complete it
    await page.getByRole("button", { name: "Completar" }).first().click();
    const completeDialog = page.getByRole("dialog");
    // How it went is required (10+ characters), not optional.
    await completeDialog.getByLabel("Qué pasó").fill("a");
    await expect(
      completeDialog.getByText("Escribe al menos 10 caracteres (llevas 1)."),
    ).toBeVisible();
    await completeDialog.getByRole("button", { name: "Completar" }).click();
    await expect(completeDialog.getByText("Escribe qué pasó (mínimo 10 caracteres)")).toBeVisible();
    await completeDialog.getByLabel("Qué pasó").fill("Contestó y pidió cotización (E2E)");
    // Completing logs an interaction: a follow-up without type asks for one (47).
    await completeDialog.getByRole("button", { name: "Completar" }).click();
    await expect(completeDialog.getByText("Elige el tipo de interacción")).toBeVisible();
    await completeDialog.getByRole("radio", { name: "Llamada" }).click();
    await completeDialog.getByRole("button", { name: "Completar" }).click();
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
    await expect(
      page.getByRole("heading", { name: new RegExp(`#\\d+ · ${firstName} Prueba`) }),
    ).toBeVisible();
    await expect(page.getByText("Historial de cambios")).toBeVisible();
    // Two interactions: the call and the completed follow-up (47).
    await expect(page.getByRole("button", { name: "Eliminar interacción" }).first()).toBeVisible();
  });
});

test.describe("zona horaria del negocio", () => {
  // A browser outside Mexico: "tomorrow" must still be Mexico City's tomorrow.
  test.use({ timezoneId: "UTC" });

  test("a las 20:00 en México el seguimiento nuevo propone mañana a las 10:00", async ({
    page,
  }) => {
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects");
    await page.getByRole("table").locator('a[href^="/prospects/"][href*="-"]').first().click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);

    await page.clock.setFixedTime(new Date("2026-12-17T02:00:00.000Z")); // 20:00, 16 Dec in CDMX
    await page.getByRole("button", { name: "Programar seguimiento" }).click();
    const due = page.getByRole("dialog").getByLabel("Fecha y hora");
    await expect(due).toHaveValue("2026-12-17T10:00");
    await expect(due).toHaveAttribute("min", "2026-12-16T20:00");
  });
});

test.describe("dashboard y último contacto", () => {
  test("alta directa en Contactado: pide la primera interacción y es el último contacto", async ({
    page,
  }) => {
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await fillProspectForm(page, { firstName: `E2E${uniqueSuffix()}`, phone: uniquePhone() });
    await page.getByLabel("Etapa inicial").click();
    await page.getByRole("option", { name: "Contactado", exact: true }).click();
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await expect(page.getByText("Tipo de la primera interacción es requerido")).toBeVisible();
    await expect(page.getByText("Resultado de la primera interacción es requerido")).toBeVisible();
    await page.getByLabel("Tipo de la primera interacción").click();
    await page.getByRole("option", { name: "Llamada" }).click();
    await page.getByLabel("Resultado de la primera interacción").click();
    // Exact: "No contestó" contains it too.
    await page.getByRole("option", { name: "Contestó", exact: true }).click();
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);
    await expect(page.getByText(/Llamada/).first()).toBeVisible();
    const lastContact = page
      .locator("dt", { hasText: "Último contacto" })
      .locator("xpath=following-sibling::dd[1]");
    await expect(lastContact).toHaveText(/^hoy \d{2}:\d{2}$/);
  });

  test("el embudo muestra un valor por categoría, también los ceros", async ({ page }) => {
    await login(page, USERS.sellerCentro1);
    await page.goto("/?tab=numeros&period=custom&from=2026-01-01&to=2026-12-31");
    const funnel = page
      .locator("[data-slot=card]")
      .filter({ hasText: "Perdidos (no interesados)" });
    await expect(funnel.locator(".recharts-label-list text")).toHaveCount(5);
    await expect(page.getByTestId("metric-cards").getByText(/^\d+ de \d+ nuevos$/)).toBeVisible();
  });
});

test.describe("captura del prospecto", () => {
  test("todos los errores en el primer envío, foco en el primero y teléfono en dígitos", async ({
    page,
  }) => {
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await expect(page.locator('label[for="p-first"][data-required]')).toBeVisible();
    const phone = uniquePhone();
    await fillProspectForm(page, { firstName: `E2E${uniqueSuffix()}`, phone });
    await page
      .getByLabel("Teléfono")
      .fill(`${phone.slice(0, 2)}-${phone.slice(2, 6)}-${phone.slice(6)}`);

    // A field error at the top plus two rules the server used to report one per round trip.
    await page.getByLabel("Nombre", { exact: true }).fill("");
    await page.getByLabel("Fecha estimada de compra").fill("2020-01-01");
    await page.getByLabel("Etapa inicial").click();
    await page.getByRole("option", { name: "Convertido", exact: true }).click();
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await expect(page.getByText("Nombre es requerido")).toBeVisible();
    await expect(page.getByText("no puede estar en el pasado")).toBeVisible();
    await expect(page.getByText(/Para convertir el prospecto registra el enganche/)).toBeVisible();
    await expect(page.getByLabel("Nombre", { exact: true })).toBeFocused();
    await expect(page.getByLabel("Nombre", { exact: true })).toBeInViewport();

    await page.getByLabel("Nombre", { exact: true }).fill(`E2E${uniqueSuffix()}`);
    await page.getByLabel("Fecha estimada de compra").fill("");
    await page.getByLabel("Etapa inicial").click();
    await page.getByRole("option", { name: "Nuevo", exact: true }).click();
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);
    // Saved as digits only, whatever was typed.
    await expect(page.locator(`a[href="tel:+52${phone}"]:visible`).first()).toBeVisible();
  });
});

test.describe("próximo paso en el mismo guardado (U7)", () => {
  test("registrar una llamada mueve la etapa sugerida y programa el seguimiento", async ({
    page,
  }) => {
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await fillProspectForm(page, { firstName: `E2E${uniqueSuffix()}`, phone: uniquePhone() });
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);

    await page.getByRole("button", { name: "Registrar interacción" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: "Llamada" }).click();
    await dialog.getByRole("radio", { name: "Sí", exact: true }).click();
    await dialog.getByRole("radio", { name: "Interesado", exact: true }).click();
    await expect(dialog.getByLabel("Mover a Interesado")).toBeChecked();
    await dialog.getByRole("radio", { name: "Mañana 10:00" }).click();
    await dialog.getByLabel("Qué hay que hacer").fill("Mandar cotización E2E");
    await dialog.getByRole("button", { name: "Registrar", exact: true }).click();
    await expect(dialog).toBeHidden();

    await expect(page.getByText("Mandar cotización E2E")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Etapa" })).toContainText("Interesado");
  });
});
