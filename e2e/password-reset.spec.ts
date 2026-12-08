import { expect, test } from "@playwright/test";

import { PASSWORD, USERS, login, passwordResetCode, uniqueSuffix } from "./helpers";

test.describe("recuperar contraseña desde el login", () => {
  test("un vendedor pide un código, lo valida y entra con su nueva contraseña", async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const email = `e2e-reset-${suffix}@demo.local`;
    const newPassword = `Nueva${suffix}!!`;

    // A dedicated seller so the seed credentials used by other specs stay untouched.
    await login(page, USERS.admin);
    await page.goto("/users");
    await page.getByRole("button", { name: "Nuevo usuario" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Nombre").fill(`Reset E2E ${suffix}`);
    await sheet.getByLabel("Correo").fill(email);
    await sheet.getByLabel("Contraseña inicial").fill(PASSWORD);
    await sheet.getByLabel("Rol").click();
    await page.getByRole("option", { name: "Vendedor", exact: true }).click();
    await sheet.getByLabel("Sucursal").click();
    await page.getByRole("option", { name: "Sucursal Centro" }).click();
    await sheet.getByRole("button", { name: /Crear/ }).click();
    await expect(sheet).toBeHidden();
    await page.context().clearCookies();

    // The email typed in the login form carries over to the dialog.
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(email);
    await page.getByRole("button", { name: "¿Olvidaste tu contraseña?" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Recupera tu acceso" })).toBeVisible();
    await expect(dialog.getByLabel("Correo electrónico")).toHaveValue(email);
    await dialog.getByRole("button", { name: "Enviar código" }).click();
    await expect(dialog.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /Reenviar código en \d+ s/ })).toBeDisabled();

    const code = await passwordResetCode(email);
    expect(code).toMatch(/^\d{6}$/);

    // A wrong code is rejected in place.
    const wrong = code === "000000" ? "111111" : "000000";
    await dialog.getByLabel("Código").fill(wrong);
    await dialog.getByRole("button", { name: "Validar código" }).click();
    await expect(dialog.getByText("Código incorrecto")).toBeVisible();

    await dialog.getByLabel("Código").fill(code!);
    await dialog.getByRole("button", { name: "Validar código" }).click();
    await expect(dialog.getByRole("heading", { name: "Crea tu nueva contraseña" })).toBeVisible();

    await dialog.getByLabel("Nueva contraseña").fill(newPassword);
    await dialog.getByLabel("Confirmar contraseña").fill(`${newPassword}x`);
    await dialog.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(dialog.getByText("Las contraseñas no coinciden")).toBeVisible();
    await dialog.getByLabel("Confirmar contraseña").fill(newPassword);
    await dialog.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(dialog.getByRole("heading", { name: "Contraseña actualizada" })).toBeVisible();
    await dialog.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(dialog).toBeHidden();

    // The code is single-use.
    expect(await passwordResetCode(email)).toBeNull();

    // Back on the login form with the email filled in: the old password no longer works.
    await expect(page.getByLabel("Correo electrónico")).toHaveValue(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByText("Correo o contraseña incorrectos")).toBeVisible();

    await page.getByLabel("Contraseña", { exact: true }).fill(newPassword);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await page.waitForURL((url) => url.pathname === "/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("un correo que no existe recibe la misma respuesta y ningún código", async ({ page }) => {
    const email = `e2e-nadie-${uniqueSuffix()}@demo.local`;
    await page.goto("/login");
    await page.getByRole("button", { name: "¿Olvidaste tu contraseña?" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Correo electrónico").fill(email);
    await dialog.getByRole("button", { name: "Enviar código" }).click();
    await expect(dialog.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
    expect(await passwordResetCode(email)).toBeNull();

    await dialog.getByLabel("Código").fill("123456");
    await dialog.getByRole("button", { name: "Validar código" }).click();
    await expect(dialog.getByText("Código incorrecto")).toBeVisible();
  });
});
