"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * next-themes injects a blocking inline <script> that applies the stored theme before the
 * first paint (this is what prevents the white flash when loading in dark mode).
 *
 * React 19 warns about <script> inside components because a script rendered on the *client*
 * never executes. That is a false positive here: the script only matters in the server HTML,
 * where it does run. Once on the client the theme is driven by the provider's effects, so we
 * relabel the (already-executed) tag with a non-executable `type` to silence the warning —
 * React skips it for "data block" scripts. The server render keeps the default type, so the
 * anti-flash behaviour is untouched.
 */
const SCRIPT_PROPS =
  typeof window === "undefined" ? undefined : { type: "application/json" as const };

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      scriptProps={SCRIPT_PROPS}
    >
      {children}
    </NextThemesProvider>
  );
}
