import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";

import { PASSWORD, USERS, fillProspectForm, login, uniquePhone, uniqueSuffix } from "./helpers";

/** Reads the database of the app under test (`DATABASE_URL`, loaded by playwright.config). */
async function query<T extends Record<string, unknown>>(
  run: (sql: postgres.Sql) => Promise<T[]>,
): Promise<T | undefined> {
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1 });
  try {
    return (await run(sql))[0];
  } finally {
    await sql.end();
  }
}

const pendingFollowUps = async (prospectId: string) =>
  (
    await query<{ n: number }>(
      (sql) =>
        sql`select count(*)::int as n from follow_ups where prospect_id = ${prospectId} and status = 'pending'`,
    )
  )?.n;

/** `occurredAt`: a `datetime-local` value (the browser runs in Mexico City). */
async function logInteraction(page: Page, notes: string, occurredAt?: string) {
  await page.getByRole("button", { name: "Registrar interacción" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "Llamada" }).click();
  if (occurredAt) {
    await dialog.getByRole("button", { name: "Cambiar fecha" }).click();
    await dialog.getByLabel("Fecha y hora").fill(occurredAt);
  }
  await dialog.getByLabel("Notas").fill(notes);
  await dialog.getByRole("button", { name: "Registrar", exact: true }).click();
  await expect(dialog).toBeHidden();
}

/** A lead of the signed-in seller with one logged call (it can leave Nuevo). Returns its id. */
async function createLeadWithCall(page: Page): Promise<string> {
  await page.goto("/prospects/new");
  await fillProspectForm(page, { firstName: `E2E${uniqueSuffix()}`, phone: uniquePhone() });
  await page.getByRole("button", { name: "Crear prospecto" }).click();
  await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);
  await logInteraction(page, "Primera llamada E2E");
  return page.url().split("/").pop()!;
}

/** Third round of the branch-manager QA (findings 20–26). */
test.describe("gerente: tercera revisión", () => {
  test("un usuario dado de baja no puede entrar ni recibir prospectos", async ({ page }) => {
    const suffix = uniqueSuffix();
    const name = `Baja E2E ${suffix}`;
    const email = `e2e-baja-${suffix}@demo.local`;

    await login(page, USERS.admin);
    await page.goto("/users");
    await page.getByRole("button", { name: "Nuevo usuario" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Nombre").fill(name);
    await sheet.getByLabel("Correo").fill(email);
    await sheet.getByLabel("Contraseña inicial").fill(PASSWORD);
    await sheet.getByLabel("Rol").click();
    await page.getByRole("option", { name: "Vendedor", exact: true }).click();
    await sheet.getByLabel("Sucursal").click();
    await page.getByRole("option", { name: "Sucursal Centro" }).click();
    await sheet.getByRole("button", { name: /Crear/ }).click();
    await expect(sheet).toBeHidden();

    await page.goto(`/users?q=${encodeURIComponent(email)}`);
    await page
      .getByRole("row", { name: new RegExp(name) })
      .getByLabel("Acciones")
      .click();
    await page.getByRole("menuitem", { name: "Desactivar" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Dar de baja" }).click();
    await expect(page.getByText("Usuario dado de baja")).toBeVisible();

    // No longer offered as a seller (the server refuses it too: get-assignable-users.test.ts).
    await page.goto("/prospects");
    await page.getByRole("combobox", { name: "Vendedor" }).click();
    await expect(page.getByRole("option", { name })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // Right password, deactivated member: a clear refusal and no session.
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByText("Tu acceso está desactivado")).toBeVisible();
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("los vencidos de «Mi equipo hoy» son los mismos de la agenda", async ({ page }) => {
    // The seed always leaves vendedor2 (Centro) with overdue follow-ups.
    await login(page, USERS.branchManagerCentro);
    const row = page.getByTestId("team-performance").getByRole("row", { name: /Valeria Ventas/ });
    const overdue = (await row.getByRole("cell").nth(2).innerText()).trim();
    expect(Number(overdue)).toBeGreaterThan(0);
    await page.goto("/follow-ups");
    const agenda = page.getByRole("region", { name: "Valeria Ventas" });
    await expect(agenda.getByText(new RegExp(`· ${overdue} vencidos?$`))).toBeVisible();
    // Someone else's follow-ups: the manager reminds, never completes for them (U15).
    await expect(
      agenda.getByRole("button", { name: "Recordar a Valeria Ventas" }).first(),
    ).toBeVisible();
    await expect(agenda.getByRole("button", { name: "Completar" })).toHaveCount(0);
  });

  test("borrar la interacción más reciente recalcula el último contacto y queda en el historial", async ({
    page,
  }) => {
    // Earlier today: an interaction cannot predate the lead's alta day (38).
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Mexico_City",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    await login(page, USERS.sellerCentro1);
    const id = await createLeadWithCall(page); // "Primera llamada E2E", now: the most recent
    await logInteraction(page, "Llamada temprano E2E", `${today}T00:05`);

    await page.context().clearCookies();
    await login(page, USERS.branchManagerCentro);
    await page.goto(`/prospects/${id}`);
    await page
      .getByRole("listitem")
      .filter({ hasText: "Primera llamada E2E" })
      .getByRole("button", { name: "Eliminar interacción" })
      .click();
    await page.getByRole("button", { name: "Eliminar", exact: true }).click();
    // Gone from the interactions; its content stays in the history (46).
    await expect(
      page.getByRole("listitem").filter({ hasText: "Primera llamada E2E" }).getByRole("button", {
        name: "Eliminar interacción",
      }),
    ).toHaveCount(0);

    // "Último contacto" falls back to the call that is left (today 00:05).
    const lead = await query<{ last: Date | null; kept: Date | null }>(
      (sql) => sql`
        select p.last_contact_at as last,
          (select max(i.occurred_at) from interactions i
            where i.prospect_id = p.id and i.deleted_at is null) as kept
        from prospects p where p.id = ${id}`,
    );
    expect(lead?.kept).not.toBeNull();
    expect(lead?.last?.toISOString()).toBe(lead?.kept?.toISOString());
    const history = page.getByRole("region", { name: "Historial de actividad" });
    await expect(history.getByText("eliminó una interacción")).toBeVisible();
    await expect(history.getByText(/«Primera llamada E2E»/)).toBeVisible();
    await expect(history.getByText("Carla Centro").first()).toBeVisible();
  });

  test("alta vacía: el error de Vendedor sale en el primer envío, con los demás", async ({
    page,
  }) => {
    await login(page, USERS.branchManagerCentro);
    await page.goto("/prospects/new");
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await expect(page.getByText("Nombre es requerido")).toBeVisible();
    await expect(page.getByText("Elige cómo llegó")).toBeVisible();
    await expect(page.getByText("Elige al vendedor responsable")).toBeVisible();
    await expect(page.getByLabel("Nombre", { exact: true })).toBeFocused();
  });

  test("el gerente filtra sus prospectos sin vendedor", async ({ page }) => {
    await login(page, USERS.branchManagerCentro);
    await page.goto("/prospects");
    await page.getByRole("combobox", { name: "Vendedor" }).click();
    await page.getByRole("option", { name: "Sin asignar" }).click();
    await expect(page).toHaveURL(/assignedUserId=none/);
    await expect(page.getByRole("combobox", { name: "Vendedor" })).toContainText("Sin asignar");
  });

  test("la bitácora del gerente solo ofrece acciones de su sucursal", async ({ page }) => {
    await login(page, USERS.branchManagerCentro);
    await page.goto("/activity");
    await page.getByRole("combobox", { name: "Acción" }).click();
    await expect(page.getByRole("option", { name: "Cambió la etapa" }).first()).toBeVisible();
    for (const label of ["Creó la organización", "Purgó la bitácora", "Creó la sucursal"]) {
      await expect(page.getByRole("option", { name: label })).toHaveCount(0);
    }
  });

  test("Sucursales en solo lectura no dice que el gerente las administra", async ({ page }) => {
    await login(page, USERS.branchManagerCentro);
    await page.goto("/branches");
    await expect(page.getByText("Consulta las sucursales de la organización.")).toBeVisible();
    await expect(page.getByText("Administra las sucursales")).toHaveCount(0);
  });

  test("el gerente cancela un prospecto de su sucursal y se cierran sus seguimientos", async ({
    page,
  }) => {
    await login(page, USERS.sellerCentro1);
    const id = await createLeadWithCall(page);
    await page.getByRole("button", { name: "Programar seguimiento" }).click();
    const followUp = page.getByRole("dialog");
    await followUp.getByLabel("Título").fill("Seguimiento E2E");
    await followUp.getByRole("button", { name: "Programar" }).click();
    await expect(followUp).toBeHidden();
    expect(await pendingFollowUps(id)).toBe(1);

    await page.context().clearCookies();
    await login(page, USERS.branchManagerCentro);
    await page.goto(`/prospects/${id}`);
    await page.getByRole("combobox", { name: "Etapa" }).click();
    await page.getByRole("option", { name: "No interesado" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Motivo de la cancelación").fill("Compró en otra agencia (E2E)");
    await dialog.getByRole("button", { name: "Cancelar prospecto" }).click();
    await expect(dialog).toBeHidden();
    expect(await pendingFollowUps(id)).toBe(0);
    const history = page.getByRole("region", { name: "Historial de actividad" });
    await expect(history.getByText("Carla Centro").first()).toBeVisible();
    await expect(history.getByText("No interesado").first()).toBeVisible();

    // The manager of another branch cannot even open it.
    await page.context().clearCookies();
    await login(page, USERS.branchManagerNorte);
    await page.goto(`/prospects/${id}`);
    await expect(page.getByText("Página no encontrada")).toBeVisible();
  });
});
