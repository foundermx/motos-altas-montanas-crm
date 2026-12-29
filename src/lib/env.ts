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
  WHATSAPP_PROVIDER: z.enum(["none", "meta"]).default("none"),
  /** Meta WhatsApp Cloud API (direct, no intermediaries). Only read when WHATSAPP_PROVIDER=meta. */
  META_WHATSAPP_TOKEN: z.preprocess(emptyToUndefined, z.string().optional()),
  META_WHATSAPP_PHONE_NUMBER_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  /** Approved template for the daily digest (body {{1}} name, {{2}} today, {{3}} overdue, {{4}} list). */
  META_WHATSAPP_DIGEST_TEMPLATE: z.preprocess(emptyToUndefined, z.string().optional()),
  META_WHATSAPP_TEMPLATE_LANG: z.string().default("es_MX"),
  META_WHATSAPP_API_VERSION: z.string().default("v23.0"),
  /** Prefixed to 10-digit local numbers (Mexico = 52). */
  WHATSAPP_DEFAULT_COUNTRY_CODE: z
    .string()
    .regex(/^\d{1,3}$/)
    .default("52"),
  /** Resend (transactional email, e.g. password reset codes). Both keys needed to send. */
  RESEND_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  /** Sender on a domain verified in Resend, e.g. `Mi CRM <no-reply@midominio.com>`. */
  EMAIL_FROM: z.preprocess(emptyToUndefined, z.string().trim().max(200).optional()),
  /** Web Push (bell notices as phone/desktop notifications). Both needed; without them the
   *  "Activar avisos" button is hidden. Generate with `pnpm exec web-push generate-vapid-keys`. */
  VAPID_PUBLIC_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  VAPID_PRIVATE_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  /** CI only: `console` prints emails (and their codes) to the server log so e2e can run the reset
   *  flow on a production build. Never set it in a real deployment. */
  EMAIL_PROVIDER: z.enum(["console"]).optional(),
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
