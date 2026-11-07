# Flujo de trabajo del equipo

Tres personas, repo privado en la organización `foundermx`, sin planes de pago (GitHub Free + Vercel Hobby).
Lo que en planes de pago hace la integración nativa de Vercel lo hace `.github/workflows/deploy.yml`.

## Alta de un integrante

1. Acceso _write_ al repo en la organización `foundermx`.
2. Recibe por el canal seguro del equipo los archivos `.env.local` (desarrollo) y, si le toca operar
   producción, `.env.production`. Ambos están en `.gitignore`; `.env.example` documenta cada variable.
3. Base de datos de desarrollo, dos opciones:
   - **Con Docker (recomendado si tu Mac tiene espacio)**: `pnpm install && pnpm setup`
     (Docker → migraciones → seed → `pnpm doctor`). Postgres local aislado. Si `doctor` marca ✗, indica el comando.
   - **Sin Docker (base compartida)**: pon en tu `.env.local` la `DATABASE_URL` de la **Supabase de desarrollo compartida**
     (transaction pooler, puerto 6543) y corre `pnpm install && pnpm doctor` (sin `pnpm db:up`). Es la MISMA base que usan
     los previews de PR. Reglas de convivencia: **nunca** `pnpm db:reset` ni `pnpm db:seed` contra ella (borrarías datos de
     los demás); las migraciones las aplica **una** persona cuando cambia el schema
     (`DATABASE_URL_MIGRATIONS="<session pooler 5432>" pnpm db:migrate`), no cada quien.
4. Usuarios del seed (solo en la base con Docker): ver CLAUDE.md (`admin@demo.local` … `Password123!`).

## Ramas y PRs

- `main` = producción. **Nunca push directo**: todo cambio entra por Pull Request.
  (GitHub Free no permite proteger ramas en repos privados de organización; es un acuerdo del equipo y el
  pipeline lo refuerza: producción solo se despliega si `quality` pasa.)
- **Todo cambio empieza en una rama nueva** creada desde `main` actualizado, antes de tocar el primer archivo:
  `feat/<tema>`, `fix/<tema>`, `chore/<tema>`, `docs/<tema>`. Aplica también a cambios triviales (docs, config).
- Cada PR: descripción corta, 1 revisión de otro miembro, CI en verde (`quality`: typecheck + lint + tests + build)
  y preview de Vercel revisado. Commits en formato convencional sin trailers (ver CLAUDE.md).

## Pipeline (`.github/workflows/`)

| Evento                   | Job                                   | Qué hace                                                                                                    |
| ------------------------ | ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| PR abierto / actualizado | `ci.yml → quality`                    | typecheck, lint, vitest, `next build`                                                                       |
| PR abierto / actualizado | `deploy.yml → preview`                | `vercel build` + deploy preview; comenta la URL en el PR (se actualiza en cada push)                        |
| Push a `main` (merge)    | `deploy.yml → quality` → `production` | CI de nuevo; aplica migraciones pendientes en Supabase (`drizzle-kit migrate`); build y deploy a producción |

Los previews usan las variables del entorno _preview_ de Vercel, apuntando a la **base de desarrollo compartida** (la misma Supabase que usan los compañeros sin Docker,
separada de producción). Para que un preview corra contra staging y NO contra producción:

1. En Vercel → Project → Settings → Environment Variables, define `DATABASE_URL` (y, si quieres sesiones aisladas,
   `BETTER_AUTH_SECRET`) para el entorno **Preview** con la cadena del _transaction pooler_ (puerto 6543) de staging.
   Esto es lo que determina la base en runtime del preview.
2. Agrega el secreto de repositorio `DATABASE_URL_STAGING` (build del preview); si falta, el build cae al de producción.
3. Aplica las migraciones a staging cuando cambie el schema: `DATABASE_URL_MIGRATIONS="<session pooler staging>" pnpm db:migrate`
   (los previews no migran solos, igual que producción migra en su propio job). Ver `docs/deployment.md`.

Sin el paso 1, el preview cae al fallback del marketplace (`POSTGRES_URL`) y puede tocar la base de producción.

## Secretos del repositorio (Settings → Secrets → Actions)

| Secreto                   | Valor                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| `VERCEL_TOKEN`            | Token personal de Vercel (vercel.com/account/tokens, scope: team del proyecto)                     |
| `VERCEL_ORG_ID`           | `team_…` (de `.vercel/project.json`)                                                               |
| `VERCEL_PROJECT_ID`       | `prj_…` (de `.vercel/project.json`)                                                                |
| `DATABASE_URL_MIGRATIONS` | Cadena del _session pooler_ de Supabase (puerto 5432)                                              |
| `DATABASE_URL_STAGING`    | Cadena del _transaction pooler_ de **staging** (build de previews; opcional, cae a `DATABASE_URL`) |

## Previews desactivados

El job `preview` de `deploy.yml` solo corre con la variable de repositorio `PREVIEWS_ENABLED=true`. Está apagado porque
en Vercel el entorno _Preview_ comparte `DATABASE_URL` con producción. Para reactivarlo, primero dale a _Preview_ su propia
base de staging.

## Variables del repositorio (Settings → Variables → Actions)

`APP_URL`, `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_BRAND_LOGO` y `NEXT_PUBLIC_DEFAULT_TIMEZONE`. Son valores públicos que el
build necesita porque `vercel pull` enmascara las variables _Sensitive_ de Vercel. Al cambiarlos en Vercel, cámbialos aquí
también: lo `NEXT_PUBLIC_*` queda fijo en el bundle al compilar.

Rotación: si un miembro sale del equipo, regenerar `VERCEL_TOKEN` y la contraseña de la base (Supabase → Settings →
Database → Reset password) y actualizar `DATABASE_URL`/`DATABASE_URL_MIGRATIONS` en Vercel y en los secretos.

## Migraciones

1. Editar `src/db/schema/*` → `pnpm db:generate` → revisar el SQL generado → commit del schema **y** de la migración.
2. Probar localmente (`pnpm db:migrate` contra Docker).
3. Al hacer merge, el job `production` aplica la migración antes del deploy. Las migraciones deben ser aditivas y
   compatibles con el código anterior (la versión vieja sigue viva unos segundos).

## Entrega al cliente

Al final se transfiere el proyecto de Vercel al team del cliente (Settings → Transfer) o Founder lo sigue operando;
el repo puede transferirse igual desde GitHub. Antes de entregar: rotar secretos, revisar el plan de Supabase
(el Free se pausa a los 7 días sin uso) y decidir si Vercel pasa a Pro (uso comercial).
