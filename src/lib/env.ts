import { z } from "zod";

/**
 * Server-side environment variables, validated once at import time.
 * Never import this file from client components.
 */
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_URL_MIGRATIONS: z.string().optional(),
  BETTER_AUTH_SECRET: z.string().min(16, "BETTER_AUTH_SECRET must be at least 16 chars"),
  BETTER_AUTH_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_APP_NAME: z.string().trim().max(80).optional(),
  NEXT_PUBLIC_BRAND_LOGO: z.string().trim().max(300).optional(),
  /** IANA zone used to FORMAT dates (server and browser alike). Business calculations use the tenant zone. */
  NEXT_PUBLIC_DEFAULT_TIMEZONE: z.string().trim().max(64).optional(),
  WHATSAPP_PROVIDER: z.enum(["none"]).default("none"),
  /** Vercel-injected: which environment this deployment runs in (used for preview auth URLs). */
  VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
  /** Vercel-injected: this deployment's unique host, e.g. `motos-xxx.vercel.app` (no protocol). */
  VERCEL_URL: z.string().optional(),
  /** Shared secret Vercel Cron sends as `Authorization: Bearer …`. Unset/empty ⇒ cron routes always 401. */
  CRON_SECRET: z.preprocess(
    emptyToUndefined,
    z.string().min(16, "CRON_SECRET must be at least 16 chars").optional(),
  ),
});

/** `.env` templates ship optional keys as `KEY=`; an empty value must behave like an absent one. */
function emptyToUndefined(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * The Vercel ↔ Supabase Marketplace integration injects `POSTGRES_URL` (pooled) and
 * `POSTGRES_URL_NON_POOLING` (direct). Our explicit names win when present; the fallback keeps
 * the app portable to any provider without renaming variables in the dashboard.
 */
function withProviderFallbacks(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return {
    ...env,
    DATABASE_URL: env.DATABASE_URL || env.POSTGRES_URL,
    DATABASE_URL_MIGRATIONS: env.DATABASE_URL_MIGRATIONS || env.POSTGRES_URL_NON_POOLING,
  };
}

function loadEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse(withProviderFallbacks(process.env));
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment variables:\n${issues.join("\n")}`);
  }
  return parsed.data;
}

export const env = loadEnv();
