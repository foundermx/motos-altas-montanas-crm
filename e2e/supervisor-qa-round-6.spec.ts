import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";

import {
  fillProspectForm,
  login,
  purchaseDateAhead,
  uniquePhone,
  uniqueSuffix,
  USERS,
} from "./helpers";

/** Reads the database of the app under test (`DATABASE_URL`). */
async function query<T extends Record<string, unknown>>(
  run: (sql: postgres.Sql) => Promise<T[]>,
): Promise<T[]> {
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1 });
  try {
    return await run(sql);
  } finally {
    await sql.end();
  }
}

/** The lead's history as the seller's manager (sellers do not see the activity log). */
async function historyAsManager(page: Page, id: string) {
  await page.context().clearCookies();
  await login(page, USERS.branchManagerCentro);
  await page.goto(`/prospects/${id}`);
  return page.getByRole("region", { name: "Historial de actividad" });
}

async function openEdit(page: Page) {
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  return page.getByRole("dialog");
}

/** Supervisor QA, round 6 (2026-12-17): what survived the merge with the UI/UX review. */
test.describe("supervisor: sexta revisión", () => {
  test("temperatura: el cambio automático queda en la bitácora y editar otro campo no la toca", async ({
    page,
  }) => {
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects/new");
    await fillProspectForm(page, { firstName: `E2E${uniqueSuffix()}`, phone: uniquePhone() });
    await page.getByLabel("Fecha estimada de compra").fill(purchaseDateAhead());
    await page.getByLabel("Método de pago").click();
    await page.getByRole("option", { name: "Financiado" }).click();
    await page.getByLabel("Financiera").click();
    await page.getByRole("option").nth(1).click();
    await page.getByLabel("Estatus del crédito").click();
    await page.getByRole("option", { name: "Pendiente" }).click();
    await page.getByRole("button", { name: "Crear prospecto" }).click();
    await page.waitForURL(/\/prospects\/[0-9a-f-]{36}$/);
    const id = page.url().split("/").pop()!;

    // The financiera approves: the form lifts it to Tibio and the log says so, with why.
    let sheet = await openEdit(page);
    await sheet.getByLabel("Estatus del crédito").click();
    await page.getByRole("option", { name: "Aprobado" }).click();
    await expect(page.getByText(/el prospecto cambió automáticamente a Tibio/)).toBeVisible();
    await sheet.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(sheet).toBeHidden();
    const history = await historyAsManager(page, id);
    await expect(
      history.getByText("(automático: Crédito aprobado por la financiera)"),
    ).toBeVisible();
    await expect(history.getByTitle("Temperatura: Frío → Tibio")).toBeVisible();

    // Editing another field keeps Tibio.
    sheet = await openEdit(page);
    await sheet.getByLabel("Notas").fill("Solo cambia la nota (E2E)");
    await sheet.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(sheet).toBeHidden();
    const [row] = await query<{ temperature: string }>(
      (sql) => sql`select temperature from prospects where id = ${id}`,
    );
    expect(row?.temperature).toBe("warm");
    const logged = await query<{ n: number }>(
      (sql) => sql`
        select count(*)::int as n from activity_logs
        where entity_id = ${id} and changes ? 'temperature'`,
    );
    expect(logged[0]?.n).toBe(1);
  });
});
