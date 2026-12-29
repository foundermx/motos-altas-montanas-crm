# Despliegue (Vercel + Supabase)

**Estado actual (2026-11-06)**: producción en https://motosdelasaltasmontanas.com (proyecto Vercel
`motos-altas-montanas-crm`, team `motosdelasaltasmontanas`), base Supabase Free (`ptngnetkotwixvfwdtqs`, us-east-1),
tenant `motos-altas-montanas` provisionado con su primer admin. Repo: github.com/foundermx/motos-altas-montanas-crm.

## 1. Base de datos (Supabase)

1. Crea un proyecto de Supabase (región cercana a los usuarios). Supabase solo aporta PostgreSQL; **no** se usa
   Supabase Auth ni se modifica el schema desde su dashboard.
2. En _Project Settings → Database → Connection string_ copia:
   - **Transaction pooler** (puerto `6543`) → `DATABASE_URL` (runtime de la app; el driver usa `prepare: false`).
   - **Session pooler** (mismo host `…pooler.supabase.com`, puerto `5432`) → `DATABASE_URL_MIGRATIONS` (solo para
     `drizzle-kit`). La "Direct connection" (`db.<ref>.supabase.co:5432`) solo resuelve por IPv6 en el plan Free, así
     que desde redes sin IPv6 falla con _Network is unreachable_; el pooler en modo sesión es equivalente y funciona por IPv4.
3. Aplica las migraciones desde tu máquina o CI:
   ```bash
   DATABASE_URL_MIGRATIONS="postgresql://…:5432/postgres" pnpm db:migrate
   ```
4. Provisiona el primer tenant real (nunca uses el seed en producción):
   ```bash
   DATABASE_URL="postgresql://…" BETTER_AUTH_SECRET="…" BETTER_AUTH_URL="https://tu-dominio" \
     pnpm tenant:create --name "Motos de las Altas Montañas" --slug motos-altas-montanas \
     --admin-email admin@cliente.com --admin-name "Nombre" --password "ContraseñaSegura!"
   ```
   Después, el admin crea sucursales, usuarios, productos y ajusta catálogos desde el CRM.

## 2. Vercel

```bash
vercel link            # vincula el repo al proyecto (framework: Next.js, root: ./)
vercel env add DATABASE_URL production
vercel env add DATABASE_URL_MIGRATIONS production
vercel env add BETTER_AUTH_SECRET production      # openssl rand -base64 32
vercel env add BETTER_AUTH_URL production         # https://tu-dominio
vercel env add NEXT_PUBLIC_APP_URL production     # https://tu-dominio
vercel env add NEXT_PUBLIC_APP_NAME production    # nombre mostrado en login/título
vercel env add NEXT_PUBLIC_BRAND_LOGO production  # /logo.png
vercel env add NEXT_PUBLIC_DEFAULT_TIMEZONE production  # America/Mexico_City
vercel env add CRON_SECRET production             # openssl rand -hex 24 (protege /api/cron/*; +secreto en GitHub Actions)
vercel env add RESEND_API_KEY production          # Resend (o la integración del Marketplace): código de recuperar contraseña
vercel env add EMAIL_FROM production              # "Nombre <no-reply@tu-dominio>" (dominio verificado en Resend)
vercel env add VAPID_PUBLIC_KEY production        # pnpm exec web-push generate-vapid-keys: avisos push de la PWA
vercel env add VAPID_PRIVATE_KEY production       # (cambiarlas obliga a todos a reactivar los avisos)
vercel --prod
```

Repite las variables para `preview` apuntando a una base de datos de **staging** (nunca a producción):
`DATABASE_URL` del entorno _Preview_ debe usar el _transaction pooler_ de staging. Ese valor es el que fija la base en
runtime de cada preview; sin él, el preview cae al fallback del marketplace (`POSTGRES_URL`) y puede tocar producción.
Además, el build del preview usa el secreto de repositorio `DATABASE_URL_STAGING` (si falta, cae a `DATABASE_URL`), y las
migraciones de staging se aplican a mano cuando cambia el schema:
`DATABASE_URL_MIGRATIONS="<session pooler staging>" pnpm db:migrate` (los previews no migran solos).
`vercel env pull .env.local` sincroniza variables al entorno local si prefieres no usar Docker.

Notas:

- Runtime Node.js (Fluid Compute) por defecto; no usar `runtime = "edge"` (Better Auth y `postgres` requieren Node).
- `proxy.ts` corre en cada request: solo lee la cookie de sesión, sin acceso a base de datos.
- Plan Free de Supabase: el proyecto se **pausa tras 7 días sin actividad**; reactívalo desde el dashboard (o sube a Pro)
  antes de la entrega al cliente.
- Las migraciones **no** se ejecutan en el build de Vercel; aplícalas antes de promover un deploy que las necesite
  (en CI con `pnpm db:migrate` o manualmente). Las migraciones son aditivas y versionadas en `drizzle/migrations`.

### Tareas programadas (retención de la bitácora)

`vercel.json` declara un cron diario (`0 9 * * *` UTC ≈ 3:00 en México) que llama a
`GET /api/cron/purge-activity`. La ruta borra de `activity_logs` el eco operativo (`interaction.*`,
`follow_up.*`) más antiguo que la retención configurada por cada tenant (Configuración → _Retención de la
bitácora_, 12 meses por defecto); el historial de cambios de los prospectos y las acciones administrativas se
conservan siempre. Cada purga con resultados deja una fila permanente `tenant.activity_purged` con el conteo.

- Requiere `CRON_SECRET` en **dos** lugares (el mismo valor, `openssl rand -hex 24`):
  1. **Vercel _production_** (runtime): Vercel lo envía como `Authorization: Bearer …` al invocar el cron; sin él la
     ruta responde 401 y no se purga nada (falla cerrado). Créalo _Sensitive_ solo si ya lo guardaste fuera de Vercel.
  2. **GitHub → Settings → Secrets → Actions** (build del CI): `vercel pull` trae las variables _Sensitive_ como un
     placeholder enmascarado que no pasa la validación de `lib/env.ts`, así que `deploy.yml` inyecta el valor real
     desde este secreto (igual que `DATABASE_URL` y `BETTER_AUTH_SECRET`). `gh secret set CRON_SECRET`.
     Tras crear o rotar el valor hay que **redesplegar** (relanzar el workflow `Deploy` del último commit de `main`:
     `gh run rerun <id>`) para que el nuevo deployment lo tome; los deployments existentes no se actualizan solos.
- Los crons solo corren en producción (nunca en previews). En plan Hobby se ejecutan una vez al día en algún
  momento de la hora indicada. Estado y logs: Vercel → Settings → Cron Jobs.
- Probar en local: `CRON_SECRET` en `.env.local` y
  `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/purge-activity`.

## 3. Checklist antes de producción

- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm build` en verde.
- [ ] Migraciones aplicadas en la base de datos destino.
- [ ] Variables de entorno cargadas en Vercel (production/preview separadas), incluido `CRON_SECRET`; `DATABASE_URL` de _Preview_ apunta a staging, no a producción.
- [ ] Primer tenant y admin provisionados con `pnpm tenant:create`.
- [ ] Sign-up público bloqueado (verificar `POST /api/auth/sign-up/email` → 404).
- [ ] Pruebas de aislamiento: vendedor no ve prospectos ajenos, gerente de sucursal no ve otra sucursal.
