import { expect, test } from "@playwright/test";

import {
  USERS,
  acceptInvite,
  fillProspectForm,
  inviteSeller,
  login,
  pendingFollowUpOwners,
  uniquePhone,
  uniqueSuffix,
} from "./helpers";

test.describe("administración", () => {
  test("admin crea un vendedor y éste puede iniciar sesión con su alcance", async ({ page }) => {
    const suffix = uniqueSuffix();
    const email = `e2e-${suffix}@demo.local`;

    await login(page, USERS.admin);
    const link = await inviteSeller(page, {
      name: `Vendedor E2E ${suffix}`,
      email,
      branch: "Sucursal Norte",
    });
    await expect(page.getByRole("cell", { name: email })).toBeVisible();

    await acceptInvite(page, link, "Propia-e2e-123!");
    await expect(page.getByText("Vendedor · Sucursal Norte")).toBeVisible();
    await page.goto("/prospects");
    await expect(page.getByText("Sin prospectos")).toBeVisible();
  });

  test("admin despide a un vendedor: sale de la lista, pierde el acceso y puede volver a darse de alta", async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const seller = {
      name: `Despido E2E ${suffix}`,
      email: `e2e-${suffix}@demo.local`,
      branch: "Sucursal Norte",
    };
    const password = "Propia-e2e-123!";

    await login(page, USERS.admin);
    const link = await inviteSeller(page, seller);
    await acceptInvite(page, link, password);

    await page.context().clearCookies();
    await login(page, USERS.admin);
    await page.goto(`/users?status=all&q=${suffix}`);
    await page.getByRole("button", { name: `Acciones de ${seller.name}` }).click();
    await page.getByRole("menuitem", { name: "Despedir" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("se borra de la lista de usuarios")).toBeVisible();
    await dialog.getByRole("button", { name: "Despedir" }).click();
    await expect(page.getByText(`Despediste a ${seller.name}`)).toBeVisible();
    // Not even under "todos": dismissed members are never listed.
    await page.goto(`/users?status=all&q=${suffix}`);
    await expect(page.getByText("Sin resultados")).toBeVisible();

    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(seller.email);
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByText("Tu acceso está desactivado")).toBeVisible();

    // The same email can be added again: same person, back in the list.
    await login(page, USERS.admin);
    await page.goto("/users");
    await page.getByRole("button", { name: "Nuevo usuario" }).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Nombre").fill(seller.name);
    await sheet.getByLabel("Correo").fill(seller.email);
    await sheet.getByLabel("Rol").click();
    await page.getByRole("option", { name: "Vendedor", exact: true }).click();
    await sheet.getByLabel("Sucursal").click();
    await page.getByRole("option", { name: seller.branch }).click();
    await sheet.getByRole("button", { name: "Crear e invitar" }).click();
    await expect(sheet).toBeHidden();
    await page.goto(`/users?q=${suffix}`);
    await expect(page.getByRole("cell", { name: seller.email })).toBeVisible();
  });

  test("los prospectos de un despedido quedan libres y su gerente los asigna con sus seguimientos", async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const seller = {
      name: `Cartera E2E ${suffix}`,
      email: `e2e-${suffix}@demo.local`,
      branch: "Sucursal Norte",
    };
    const lead = `Libre${suffix}`;

    await login(page, USERS.admin);
    const link = await inviteSeller(page, seller);
    await acceptInvite(page, link, "Propia-e2e-123!");
    await page.goto("/prospects/new");
    await fillProspectForm(page, { firstName: lead, phone: uniquePhone() });
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);
    const leadUrl = page.url();
    await page.getByRole("button", { name: "Programar seguimiento" }).click();
    await page.getByRole("dialog").getByLabel("Título").fill(`Llamar ${suffix}`);
    await page.getByRole("dialog").getByRole("button", { name: "Programar" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    // Sellers can't open the pool.
    await page.goto("/free-prospects");
    await expect(page.getByRole("heading", { name: "Prospectos libres" })).toHaveCount(0);

    // Dismissing asks for no receiver.
    await page.context().clearCookies();
    await login(page, USERS.admin);
    await page.goto(`/users?q=${suffix}`);
    await page.getByRole("button", { name: `Acciones de ${seller.name}` }).click();
    await page.getByRole("menuitem", { name: "Despedir" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("pasan a Prospectos libres")).toBeVisible();
    await dialog.getByRole("button", { name: "Despedir" }).click();
    await expect(page.getByText("1 prospecto a Prospectos libres")).toBeVisible();

    // Another branch's manager doesn't see it; theirs does, and hands it out.
    await page.context().clearCookies();
    await login(page, USERS.branchManagerCentro);
    await page.goto(`/free-prospects?q=${lead}`);
    await expect(page.getByText("Sin resultados")).toBeVisible();
    await page.context().clearCookies();
    await login(page, USERS.branchManagerNorte);
    await page
      .getByRole("link", { name: /Prospectos libres/ })
      .first()
      .click();
    await page.waitForURL("**/free-prospects");
    await page.goto(`/free-prospects?q=${lead}`);
    const row = page.getByRole("row", { name: new RegExp(lead) });
    await expect(row.getByText(`Era de ${seller.name}`)).toBeVisible();
    await row.getByRole("checkbox").click();
    await page.getByRole("button", { name: "Reasignar a…" }).click();
    await page.getByRole("dialog").getByLabel("Responsable").click();
    const option = page.getByRole("option").first();
    const receiver = ((await option.textContent()) ?? "").split(" (")[0]!.split(" · ")[0]!.trim();
    await option.click();
    await page.getByRole("dialog").getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText(`ahora es de ${receiver}`)).toBeVisible();
    await expect(page.getByText("Sin resultados")).toBeVisible();

    // The pending follow-up went along.
    await page.goto(leadUrl);
    await expect(page.getByText(`Llamar ${suffix}`)).toBeVisible();
    expect(await pendingFollowUpOwners(leadUrl.split("/").pop()!)).toEqual([receiver]);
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
    // Shortening or extending what is kept says its effect and asks first.
    await page.getByRole("alertdialog").getByRole("button", { name: "Guardar" }).click();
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
    await page.getByRole("alertdialog").getByRole("button", { name: "Guardar" }).click();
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
