import { env } from "@/lib/env";

/**
 * Every Vercel preview deployment gets a unique URL, so Better Auth's `baseURL` (and the origins
 * it accepts) must match the deployment being viewed or sign-in fails the origin check. On preview
 * we derive it from `VERCEL_URL`; production and local use the fixed `BETTER_AUTH_URL`.
 */
export function resolveAuthBaseURL(cfg: {
  vercelEnv?: string;
  vercelUrl?: string;
  betterAuthUrl: string;
}): string {
  if (cfg.vercelEnv === "preview" && cfg.vercelUrl) return `https://${cfg.vercelUrl}`;
  return cfg.betterAuthUrl;
}

/** Absolute URL of this deployment (auth callbacks, links and images in emails). */
export const appBaseURL = resolveAuthBaseURL({
  vercelEnv: env.VERCEL_ENV,
  vercelUrl: env.VERCEL_URL,
  betterAuthUrl: env.BETTER_AUTH_URL,
});
