import { execSync } from "node:child_process";
import { existsSync } from "node:fs";

import postgres from "postgres";

/**
 * `pnpm doctor` — checks the local setup before `pnpm dev`:
 *   env file present → required variables → database reachable → migrations applied → seed present.
 * Prints one line per check; exit code 1 when something blocks development.
 */
type Check = { name: string; ok: boolean; detail?: string; hint?: string };
const checks: Check[] = [];
const push = (c: Check) => checks.push(c);

const envFile = process.env.DOCTOR_ENV_FILE ?? ".env.local";
push({
  name: `Archivo ${envFile}`,
  ok: existsSync(envFile),
  hint: `cp .env.example ${envFile} y pega los valores del equipo`,
});

const required = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "NEXT_PUBLIC_APP_URL",
] as const;
for (const key of required) {
  const value = process.env[key] ?? "";
  const ok = key === "BETTER_AUTH_SECRET" ? value.length >= 16 : value.length > 0;
  push({
    name: key,
    ok,
    hint:
      key === "BETTER_AUTH_SECRET"
        ? "openssl rand -base64 32 → BETTER_AUTH_SECRET=…"
        : `define ${key} en ${envFile}`,
  });
}
for (const key of [
  "NEXT_PUBLIC_APP_NAME",
  "NEXT_PUBLIC_BRAND_LOGO",
  "NEXT_PUBLIC_DEFAULT_TIMEZONE",
]) {
  push({
    name: key,
    ok: Boolean(process.env[key]),
    detail: process.env[key] ? undefined : "(opcional, usa el valor por defecto)",
  });
}

{
  const resend = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  push({
    name: "RESEND_API_KEY + EMAIL_FROM",
    ok: true,
    detail: resend
      ? undefined
      : "(opcional en local: el código de recuperar contraseña sale en la terminal; en producción sin ellas no hay recuperación por correo)",
  });
}

{
  const webPush = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
  push({
    name: "VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY",
    ok: true,
    detail: webPush
      ? undefined
      : "(opcional: sin ellas los avisos solo salen en la campana, no en el celular; pnpm exec web-push generate-vapid-keys)",
  });
}

{
  const cronSecret = process.env.CRON_SECRET ?? "";
  push({
    name: "CRON_SECRET",
    ok: cronSecret.length === 0 || cronSecret.length >= 16,
    detail: cronSecret
      ? undefined
      : "(opcional en local; obligatorio en producción para /api/cron/*)",
    hint: "openssl rand -hex 24 → CRON_SECRET=… (mínimo 16 caracteres) o déjalo vacío",
  });
}

try {
  execSync("docker info", { stdio: "ignore" });
  const running = execSync("docker ps --filter name=motos_crm_db --format '{{.Status}}'")
    .toString()
    .trim();
  push({
    name: "Docker / contenedor motos_crm_db",
    ok: running.length > 0,
    detail: running || undefined,
    hint: "pnpm db:up",
  });
} catch {
  push({
    name: "Docker",
    ok: false,
    detail: "daemon no disponible (ok si usas un Postgres externo)",
    hint: "abre Docker Desktop o apunta DATABASE_URL a otro Postgres",
  });
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 5 });
    try {
      const [tablesRow] = await sql<{ tables: number }[]>`
        select count(*)::int as tables from information_schema.tables where table_schema = 'public'`;
      const tables = tablesRow?.tables ?? 0;
      push({ name: "Conexión a la base de datos", ok: true, detail: `${new URL(url).host}` });
      const migrated = tables >= 15;
      push({
        name: "Migraciones aplicadas",
        ok: migrated,
        detail: `${tables} tablas`,
        hint: "pnpm db:migrate",
      });
      if (migrated) {
        const [tenantsRow] = await sql<
          { tenants: number }[]
        >`select count(*)::int as tenants from tenants`;
        const tenants = tenantsRow?.tenants ?? 0;
        const [usersRow] = await sql<{ users: number }[]>`select count(*)::int as users from users`;
        const users = usersRow?.users ?? 0;
        push({
          name: "Datos iniciales",
          ok: tenants > 0 && users > 0,
          detail: `${tenants} tenant(s), ${users} usuario(s)`,
          hint: "pnpm db:seed (desarrollo) o pnpm tenant:create (producción)",
        });
      }
    } catch (error) {
      push({
        name: "Conexión a la base de datos",
        ok: false,
        detail: (error as Error).message.split("\n")[0],
        hint: "revisa DATABASE_URL / pnpm db:up",
      });
    } finally {
      await sql.end({ timeout: 2 });
    }
  }

  let failed = 0;
  for (const c of checks) {
    if (!c.ok) failed++;
    const mark = c.ok ? "✓" : "✗";
    const extra = [c.detail, !c.ok && c.hint ? `→ ${c.hint}` : ""].filter(Boolean).join("  ");
    console.log(`${mark} ${c.name}${extra ? `  ${extra}` : ""}`);
  }
  console.log(
    failed === 0
      ? "\nTodo listo: pnpm dev"
      : `\n${failed} problema(s). Corrige lo marcado con ✗ y vuelve a correr pnpm doctor.`,
  );
  process.exitCode = failed === 0 ? 0 : 1;
}

main();
