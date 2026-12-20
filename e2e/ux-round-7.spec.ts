import { expect, type Page, test } from "@playwright/test";

import {
  PASSWORD,
  USERS,
  acceptInvite,
  inviteSeller,
  login,
  uniquePhone,
  uniqueSuffix,
} from "./helpers";

async function loginWith(page: Page, email: string, password: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL((url) => url.pathname === "/");
}

test.describe("ronda 7: teléfono, guardar sin cambios e inactividad", () => {
  test("el vendedor captura su WhatsApp una vez y pide el cambio; lo aprueba el gerente de su sucursal", async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const email = `e2e-tel-${suffix}@demo.local`;
    const name = `Tel E2E ${suffix}`;
    const ownPassword = `Propia${suffix}!!`;
    const firstPhone = uniquePhone();
    const newPhone = uniquePhone();

    // A dedicated seller in Sucursal Norte, without a WhatsApp number.
    await login(page, USERS.admin);
    const link = await inviteSeller(page, { name, email, branch: "Sucursal Norte" });
    await acceptInvite(page, link, ownPassword);
    await page.goto("/profile");

    // Nothing changed yet: nothing to save.
    const save = page.getByRole("button", { name: "Guardar cambios" });
    await expect(save).toBeDisabled();
    await expect(page.getByText("Solo lo capturas una vez")).toBeVisible();
    const whatsapp = page.getByLabel("WhatsApp");
    await whatsapp.fill(firstPhone);
    await expect(save).toBeEnabled();
    await whatsapp.fill("");
    await expect(save).toBeDisabled();
    await whatsapp.fill(firstPhone);
    await save.click();
    await expect(page.getByText("Perfil actualizado")).toBeVisible();
    await expect(save).toBeDisabled();

    // Captured: from now on it only changes through a request.
    await page.reload();
    await expect(whatsapp).toBeDisabled();
    await expect(whatsapp).toHaveValue(firstPhone);
    await page.getByRole("button", { name: "Solicitar cambio" }).click();
    const dialog = page.getByRole("dialog", { name: "Solicitar cambio de WhatsApp" });
    const send = dialog.getByRole("button", { name: "Enviar solicitud" });
    await expect(send).toBeDisabled();
    await dialog.getByLabel("Número nuevo").fill(firstPhone);
    await send.click();
    await expect(dialog.getByText("Es el número que ya tienes")).toBeVisible();
    await dialog.getByLabel("Número nuevo").fill(newPhone);
    await dialog.getByLabel("Motivo (opcional)").fill("Cambié de número");
    await send.click();
    await expect(page.getByText("Solicitud enviada")).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(`Solicitaste cambiarlo a ${newPhone}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Solicitar cambio" })).toHaveCount(0);

    // Another branch's manager never sees it.
    await loginWith(page, USERS.branchManagerCentro, PASSWORD);
    await page.goto("/authorizations");
    const phoneSection = page.getByRole("region", { name: "Cambios de WhatsApp" });
    await expect(phoneSection).toBeVisible();
    await expect(phoneSection.getByText(name)).toHaveCount(0);

    // The seller's branch manager approves it.
    await loginWith(page, USERS.branchManagerNorte, PASSWORD);
    await page.goto("/authorizations");
    const row = page
      .getByRole("region", { name: "Cambios de WhatsApp" })
      .getByRole("row")
      .filter({ hasText: name });
    await expect(row).toContainText(newPhone);
    await row.getByRole("button", { name: "Aprobar" }).click();
    await expect(page.getByText("Número actualizado")).toBeVisible();
    await expect(row).toContainText("Aprobado por");

    // The seller now has the new number and is told so.
    await loginWith(page, email, ownPassword);
    await page.goto("/profile");
    await expect(page.getByLabel("WhatsApp")).toHaveValue(newPhone);
    await expect(page.getByRole("button", { name: "Solicitar cambio" })).toBeVisible();
  });

  test("Guardar solo se habilita cuando hay cambios", async ({ page }) => {
    await login(page, USERS.admin);
    // Settings shows its own bar, with Guardar, only while something changed.
    await page.goto("/settings");
    const save = page.getByRole("button", { name: "Guardar cambios" });
    await expect(save).toHaveCount(0);
    const name = page.getByLabel("Nombre de la organización");
    const original = await name.inputValue();
    await name.fill(`${original} x`);
    await expect(save).toBeEnabled();
    await name.fill(original);
    await expect(save).toHaveCount(0);

    await page.goto("/users");
    await page.getByRole("button", { name: "Nuevo usuario" }).first().click();
    await expect(
      page.getByRole("dialog").getByRole("button", { name: "Crear e invitar" }),
    ).toBeDisabled();

    await page.goto("/branches");
    await page.getByRole("button", { name: "Acciones" }).first().click();
    await page.getByRole("menuitem", { name: "Editar" }).click();
    const sheet = page.getByRole("dialog", { name: "Editar sucursal" });
    await expect(sheet.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
  });

  test("el aviso de inactividad se queda en pantalla hasta que respondes o se cierra la sesión", async ({
    page,
  }) => {
    await page.clock.install();
    await login(page, USERS.sellerCentro1);
    await page.goto("/prospects");
    await expect(page.getByRole("heading", { level: 1, name: "Prospectos" })).toBeVisible();

    // 4 of the 5 idle minutes: the warning opens and stays, even if the mouse moves.
    await page.clock.fastForward("04:05");
    const warning = page.getByRole("alertdialog", { name: "¿Sigues ahí?" });
    await expect(warning).toBeVisible();
    await page.mouse.move(200, 200);
    await page.mouse.move(400, 300);
    await page.clock.runFor(3_000);
    await expect(warning).toBeVisible();

    await warning.getByRole("button", { name: "Seguir conectado" }).click();
    await expect(warning).toBeHidden();

    // No answer this time: the session closes and the login says why.
    await page.clock.fastForward("04:05");
    await expect(warning).toBeVisible();
    await page.clock.fastForward("01:00");
    await page.waitForURL(/\/login\?reason=idle/);
    await expect(page.getByText("Cerramos tu sesión por inactividad")).toBeVisible();
  });
});
