# Flujo de trabajo del equipo

Tres personas, repo privado en la organización `foundermx`, sin planes de pago (GitHub Free + Vercel Hobby).
Lo que en planes de pago hace la integración nativa de Vercel lo hace `.github/workflows/deploy.yml`.

## Alta de un integrante

1. Acceso _write_ al repo en la organización `foundermx`.
2. Recibe por el canal seguro del equipo los archivos `.env.local` (desarrollo) y, si le toca operar
   producción, `.env.production`. Ambos están en `.gitignore`; `.env.example` documenta cada variable.
3. `pnpm install && pnpm setup` (Docker → migraciones → seed → `pnpm doctor`). Si `doctor` marca ✗, indica el comando.
4. Usuarios del seed: ver CLAUDE.md (`admin@demo.local` … `Password123!`).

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

Los previews usan las variables del entorno _preview_ de Vercel. Hoy apuntan a la misma base que producción salvo
que se defina `DATABASE_URL` para preview (recomendado: un segundo proyecto Supabase Free como staging).

## Secretos del repositorio (Settings → Secrets → Actions)

| Secreto                   | Valor                                                                      |
| ------------------------- | -------------------------------------------------------------------------- |
| `VERCEL_TOKEN`            | Token personal de Vercel (vercel.com/account/tokens, scope: team martinez) |
| `VERCEL_ORG_ID`           | `team_…` (de `.vercel/project.json`)                                       |
| `VERCEL_PROJECT_ID`       | `prj_…` (de `.vercel/project.json`)                                        |
| `DATABASE_URL_MIGRATIONS` | Cadena del _session pooler_ de Supabase (puerto 5432)                      |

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
