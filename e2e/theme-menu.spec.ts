import { expect, test } from "@playwright/test";

import { USERS, login } from "./helpers";

// On a desktop screen the "Tema" submenu used to be clipped by the user menu's glass: it showed
// nothing and a click on "Oscuro" fell through to the page, so dark mode could not be turned on.
// The mouse travels like a person's (a locator click skips the clipping check).
test.use({ viewport: { width: 1920, height: 1080 }, colorScheme: "light" });

test("el menú de usuario cambia al tema oscuro", async ({ page }) => {
  await login(page, USERS.admin);
  await page.locator('[data-sidebar="footer"] [data-sidebar="menu-button"]').last().click();
  await page.getByRole("menuitem", { name: "Tema" }).hover();
  const box = await page.getByRole("menuitemradio", { name: "Oscuro" }).boundingBox();
  if (!box) throw new Error("No se abrió el submenú de Tema");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 15 });
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});
