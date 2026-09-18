# Motos de las Altas Montañas CRM

CRM comercial **multi-tenant** para gestionar sucursales, usuarios y roles, prospectos, interacciones, pipeline,
seguimiento comercial, productos, catálogos, dashboard y bitácora de actividad. Motos de las Altas Montañas es el
primer tenant; la arquitectura está preparada para convertirse en la base del SaaS de Founder.

Stack: Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · shadcn/ui · Better Auth · Drizzle ORM ·
PostgreSQL (Docker en local, Supabase en producción) · Zod · Vitest · Vercel.

La guía de arquitectura, patrones y reglas está en [`CLAUDE.md`](./CLAUDE.md); las decisiones en [`docs/adr/`](./docs/adr/).

## Requisitos

- Node.js ≥ 20.9, pnpm 10 (`corepack enable`)
- Docker Desktop (Postgres local) — o una `DATABASE_URL` de Supabase

## Puesta en marcha

```bash
pnpm install
cp .env.example .env.local          # completa BETTER_AUTH_SECRET: openssl rand -base64 32
pnpm db:up                          # Postgres 16 en localhost:5433 (docker compose)
pnpm db:migrate                     # aplica drizzle/migrations
pnpm db:seed                        # tenant demo + usuarios de cada rol + datos ficticios
pnpm dev                            # http://localhost:3000
```

Usuarios del seed (contraseña `Password123!`):

| Rol                 | Correo                                              |
| ------------------- | --------------------------------------------------- |
| Director / Admin    | admin@demo.local                                    |
| Gerente General     | gerente@demo.local                                  |
| Gerente de Sucursal | gerente.centro@demo.local, gerente.norte@demo.local |
| Vendedor            | vendedor1@demo.local … vendedor4@demo.local         |

## Scripts

| Comando                                                                            | Descripción                                                      |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `pnpm dev` / `pnpm build` / `pnpm start`                                           | Next.js                                                          |
| `pnpm typecheck` · `pnpm lint` · `pnpm test` · `pnpm test:e2e` · `pnpm format`     | Calidad (unitarios con Vitest, E2E con Playwright sobre el seed) |
| `pnpm db:generate`                                                                 | Genera una migración a partir de `src/db/schema`                 |
| `pnpm db:migrate`                                                                  | Aplica migraciones pendientes                                    |
| `pnpm db:seed` / `pnpm db:reset`                                                   | Datos de desarrollo (rechazado en producción)                    |
| `pnpm tenant:create --name … --slug … --admin-email … --admin-name … --password …` | Provisiona un tenant real con su primer admin                    |

## Estructura

```
src/app          rutas (App Router)          src/lib        auth · tenant · permissions · actions · audit · validation
src/features     módulos feature-first       src/db         schema Drizzle · relations · seed
src/components   ui (shadcn) · shared · layout
drizzle/migrations  migraciones versionadas  docs/          ADRs · specs · despliegue
```

## Flujo de trabajo

`main` es producción y solo cambia por PR (CI + revisión + preview automático). Ver [`docs/workflow.md`](./docs/workflow.md).

## Despliegue

Ver [`docs/deployment.md`](./docs/deployment.md) (Vercel + Supabase, variables de entorno, migraciones y provisión del primer tenant).
