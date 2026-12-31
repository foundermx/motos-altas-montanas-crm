import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

// Guard against `shadcn add avatar --overwrite` bringing the blend back: with it, long lists of
// avatars in a card (Actividad, timelines) exhaust Chrome's GPU tile memory and render blank.
test("the avatar ring does not use mix-blend", () => {
  const source = readFileSync(path.join(__dirname, "../avatar.tsx"), "utf8");
  expect(source).not.toMatch(/mix-blend-/);
});
