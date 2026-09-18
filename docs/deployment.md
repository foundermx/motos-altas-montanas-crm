# Despliegue (Vercel + Supabase)

**Estado actual (2026-09-17)**: producción en https://motos-altas-montanas-crm.vercel.app (proyecto Vercel
`motos-altas-montanas-crm`, team `soyymartinez`), base Supabase Free (`ptngnetkotwixvfwdtqs`, us-east-1),
tenant `motos-altas-montanas` provisionado con su primer admin. Repo: github.com/foundermx/motos-altas-montanas-crm.

## 1. Base de datos (Supabase)

1. Crea un proyecto de Supabase (región cercana a los usuarios). Supabase solo aporta PostgreSQL; **no** se usa
   Supabase Auth ni se modifica el schema desde su dashboard.
2. En _Project Settings → Database → Connection string_ copia:
   - **Transaction pooler** (puerto `6543`) → `DATABASE_URL` (runtime de la app; el driver usa `prepare: false`).
   - **Session pooler** (mismo host `…pooler.supabase.com`, puerto `5432`) → `DATABASE_URL_MIGRATIONS` (solo para
     `drizzle-kit`). La "Direct connection" (`db.<ref>.supabase.co:5432`) solo resuelve por IPv6 en el plan Free, así
     que desde redes sin IPv6 falla con *Network is unreachable*; el pooler en modo sesión es equivalente y funciona por IPv4.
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
vercel --prod
```

Repite las variables para `preview` apuntando a una base de datos de **staging** (nunca a producción).
`vercel env pull .env.local` sincroniza variables al entorno local si prefieres no usar Docker.

Notas:

- Runtime Node.js (Fluid Compute) por defecto; no usar `runtime = "edge"` (Better Auth y `postgres` requieren Node).
- `proxy.ts` corre en cada request: solo lee la cookie de sesión, sin acceso a base de datos.
- Plan Free de Supabase: el proyecto se **pausa tras 7 días sin actividad**; reactívalo desde el dashboard (o sube a Pro)
  antes de la entrega al cliente.
- Las migraciones **no** se ejecutan en el build de Vercel; aplícalas antes de promover un deploy que las necesite
  (en CI con `pnpm db:migrate` o manualmente). Las migraciones son aditivas y versionadas en `drizzle/migrations`.

## 3. Checklist antes de producción

- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm build` en verde.
- [ ] Migraciones aplicadas en la base de datos destino.
- [ ] Variables de entorno cargadas en Vercel (production/preview separadas).
- [ ] Primer tenant y admin provisionados con `pnpm tenant:create`.
- [ ] Sign-up público bloqueado (verificar `POST /api/auth/sign-up/email` → 404).
- [ ] Pruebas de aislamiento: vendedor no ve prospectos ajenos, gerente de sucursal no ve otra sucursal.
