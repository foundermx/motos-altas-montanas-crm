/**
 * Deployment-level branding (pre-auth screens, favicon, document title).
 * Configured via public env vars so another tenant/deployment can rebrand without code changes;
 * inside the app the organization name always comes from the tenant context.
 */
export const branding = {
  appName: process.env.NEXT_PUBLIC_APP_NAME?.trim() || "CRM",
  /** Path under /public (or absolute URL) of the square logo shown in the sidebar and login. */
  logoSrc: process.env.NEXT_PUBLIC_BRAND_LOGO?.trim() || "/logo.png",
} as const;
