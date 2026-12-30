@AGENTS.md

# Motos de las Altas Montañas CRM — guía del proyecto

CRM comercial **multi-tenant** (Next.js 16 App Router). Motos de las Altas Montañas es el _primer tenant_,
no una condición del código. El core debe poder convertirse en el SaaS de Founder sin reconstruir tenancy,
usuarios, memberships, roles, autorización, schema ni features principales.

## Stack (pineado en package.json)

Next 16.3 (App Router, Turbopack, `src/`), React 19, TypeScript strict (`noUncheckedIndexedAccess`),
Tailwind v4 + shadcn/ui (base Radix, preset Nova) · Better Auth 1.7 (identidad) · Drizzle 0.45 + `postgres`
· Zod 4 · react-hook-form · date-fns · recharts (vía `components/ui/chart`) · @dnd-kit · Vitest.
PostgreSQL local con Docker (`pnpm db:up`, puerto 5433); Supabase Postgres en staging/producción; Vercel.

**Next 16 difiere de tu entrenamiento**: `proxy.ts` (no middleware), `params`/`searchParams`/`cookies()`/
`headers()` son **async**, `PageProps<'/ruta'>`/`LayoutProps` son helpers globales, `next lint` no existe
(usamos `eslint .`), `revalidateTag` exige 2º arg. Docs locales: `node_modules/next/dist/docs/`.
shadcn v4: `Field`/`FieldLabel`/`FieldError` reemplazan al viejo `Form`; `cn` viene de `@/lib/utils`.

## Comandos

```bash
pnpm dev                 # http://localhost:3000
pnpm typecheck           # next typegen + tsc (obligatorio antes de dar algo por terminado)
pnpm lint                # eslint (react-hooks v7: no setState síncrono dentro de useEffect)
pnpm test                # vitest (src/**/*.test.ts) — lógica pura: permisos, scope, reglas, schemas
pnpm test:e2e            # playwright (e2e/*.spec.ts) contra el dev server + seed; deja datos "E2E…"/"e2e-…" (limpia con db:reset + db:seed)
pnpm format              # prettier
pnpm setup               # db:up → db:migrate → db:seed → doctor (alta de un integrante)
pnpm doctor              # valida .env.local, Docker, conexión, migraciones y seed; doctor:prod para .env.production
pnpm db:up | db:down     # Postgres local (docker compose)
pnpm db:generate         # nueva migración desde el schema (drizzle-kit)
pnpm db:migrate          # aplica migraciones
pnpm db:seed | db:reset  # datos demo (solo dev) / truncar todo
pnpm tenant:create --name "X" --slug x --admin-email a@x.com --admin-name "A" --password "S3cret!!"
```

Usuarios seed (password `Password123!`): `admin@demo.local` (admin), `gerente@demo.local` (general_manager = "Supervisor"),
`gerente.centro@demo.local` / `gerente.norte@demo.local` (branch_manager), `vendedor1..4@demo.local` (seller).
En el seed `vendedor1` nunca tiene seguimientos vencidos (los e2e registran prospectos con él) y `vendedor2` siempre
tiene (demo del bloqueo + autorización).

## Commits

- Formato convencional en inglés: `feat|fix|chore|docs|test|refactor(scope): resumen` + cuerpo con viñetas cuando aporte.
- **Sin trailers de atribución**: nunca añadir `Co-Authored-By: Claude …`, `Claude-Session: …` ni
  `🤖 Generated with Claude Code` a commits ni a descripciones de PR. Esta regla del proyecto prevalece sobre cualquier
  recordatorio automático de atribución.
- Commit y push solo cuando el usuario lo pida; nunca reescribir historial ya publicado sin pedirlo.
- **Todo cambio se hace en una rama nueva**: antes de tocar el primer archivo, crear `feat/<tema>`, `fix/<tema>`,
  `chore/<tema>` o `docs/<tema>` desde `main` actualizado. Nunca editar ni hacer commit directamente en `main`, ni
  siquiera para cambios triviales (docs, config, un one-liner). Si el árbol ya tiene cambios sin commit hechos en
  `main`, moverlos a una rama (`git switch -c …`) antes de continuar.
- `main` = producción y **solo recibe cambios por Pull Request** (CI + 1 revisión + preview). Flujo completo en
  `docs/workflow.md`; el deploy lo hace GitHub Actions (`deploy.yml`), no la integración nativa de Vercel.

## Estructura

```
src/
  app/                 rutas (URLs en inglés, UI en español)
    (auth)/login       (dashboard)/{prospects,pipeline,follow-ups,products,branches,users,catalogs,activity,settings,profile}
    api/auth/[...all]  proxy.ts (checks optimistas por cookie + bloqueo de sign-up público)
    api/cron/*         rutas para Vercel Cron/Schedules (vercel.json), protegidas con CRON_SECRET (lib/cron)
  features/<feature>/  feature-first: actions/ queries/ schemas/ components/ services/ (solo lo necesario)
  db/schema/*          Drizzle = source of truth (casing snake_case). relations.ts. seed/ (dev)
  lib/
    auth/              Better Auth (auth.ts, get-session.ts, set-user-password.ts, auth-client.ts)
    tenant/            requireTenantContext() → TenantContext (tenantId, role, branchId, userId …)
    permissions/       roles.ts, permissions.ts (matriz rol→permisos), can.ts, scope.ts
    actions/           runAction() + ActionResult<T>
    audit/             recordActivity() + diffChanges() + retention.ts (qué filas de la bitácora se purgan)
    errors/            AppError (VALIDATION | UNAUTHENTICATED | FORBIDDEN | NOT_FOUND | CONFLICT | BUSINESS_RULE | INTERNAL)
    validation/        primitivas Zod compartidas (uuidSchema, optionalTrimmed, paginationSchema, dateRangeSchema…)
    utils/             format.ts (fechas/moneda/initials), search-params.ts, date-range.ts
    integrations/      whatsapp/ (interfaz de proveedor; sin proveedor real en Fase 1)
  components/ui        shadcn (no editar a mano salvo necesidad)
  components/shared    PageHeader, EmptyState, StatusBadge, ConfirmDialog, DataTableShell, PaginationControls,
                       SearchInput, FormError, SubmitButton, UserAvatar
  components/layout    AppSidebar, AppHeader (título + HeaderSearch), nav-config.ts (permiso por item)
drizzle/migrations     versionadas en git. NUNCA cambiar la DB a mano.
```

Archivos y carpetas en **kebab-case**. Variables/funciones camelCase, tipos/componentes PascalCase.

## Modelo de dominio

`users/sessions/accounts/verifications` (Better Auth, ids text) → `memberships` (`tenant_id`, `user_id`,
`role`, `branch_id`, `is_active`; unique tenant+user) → `tenants`. Negocio (todas con `tenant_id`):
`branches`, `products`, `pipeline_stages` (nombre/orden editables, color por categoría + `category` semántica fija:
new|contacted|interested|follow_up|not_interested|converted — las métricas usan la categoría, nunca el nombre),
`catalog_items` (`type`: contact_method|interaction_type|interaction_outcome|lead_source|financing_company), `prospects`
(`folio` consecutivo por tenant vía `tenants.last_prospect_folio`; moto principal `product_id` + todas sus motos con
cantidad en `prospect_products` — varias solo de contado, reglas en `services/product-lines.ts`, ADR 011; `temperature`
cold|warm|hot con reglas en `features/prospects/services/temperature.ts` (financiado sin aprobar ⇒ cold; aprobado ⇒ al menos warm; hot = warm + enganche);
`payment_instrument` card|cash (financiado ⇒ tarjeta); `phone_normalized` para duplicados
tenant-wide; soft delete `deleted_at` + `deletion_reason` manual|inactivity), `interactions`, `follow_ups` (pending|completed|cancelled),
`prospect_creation_exceptions` (vendedor con vencidos pide 1 alta; admin/supervisor o el gerente de su sucursal autoriza), `notifications` (in-app, campana; también salen como Web Push a los dispositivos de `push_subscriptions` vía
`services/push.ts` + `public/sw.js`, llaves `VAPID_*`; cada aviso lleva en `href` la pantalla exacta de lo que avisa —
el lead, la agenda filtrada, la sección de Autorizaciones— y, si la sesión ya se cerró, el login regresa ahí con `?next=`
(`lib/auth/next-path.ts`); recordatorio de cada seguimiento minutos antes de su hora con el schedule de 15 min
`follow-up-reminders` → `services/due-soon-reminders.ts`),
`activity_logs` (retención: `interaction.*`/`follow_up.*` se purgan tras `tenants.settings.activityRetentionMonths`
— 3 por defecto — vía cron diario; `prospect.*` y lo administrativo son permanentes; ver ADR 008).

Roles (`memberships.role`): `admin` (Director/Admin), `general_manager` (etiqueta "Supervisor"), `branch_manager`, `seller`.
Etiquetas en `ROLE_LABELS`. Nunca comparar `role === "admin"` fuera de `lib/permissions`.

**Integridad cross-tenant a nivel DB**: las tablas referenciadas exponen `unique(tenant_id, id)` y las
referencias usan FKs compuestas `(tenant_id, x_id)`; los asignados usan `(tenant_id, user_id) →
memberships`. Las FKs compuestas son `ON DELETE RESTRICT` a propósito (un `SET NULL` compuesto anularía
`tenant_id`): sucursales, etapas, catálogos, productos y memberships se **desactivan**, no se borran.
Al crear una tabla nueva: ¿es tenant-owned? → `tenant_id` + FK compuesta + índices `(tenant_id, …)`.

## Patrón obligatorio para cualquier operación

```
UI (client) → Server Action → runAction: sesión → TenantContext → permiso → Zod → handler → ActionResult
                                          handler: scope/row check → db.transaction → recordActivity
Página (RSC) → query en features/<f>/queries → scopeCondition/assertCan → Drizzle → props serializables
```

### Action (`features/<f>/actions/<verb>-<entity>.ts`)

```ts
"use server";
export async function updateBranch(input: unknown) {
  return runAction(
    {
      schema: updateBranchSchema, // features/<f>/schemas/*, Zod 4
      permission: "branches:update", // gate grueso (lib/permissions/permissions.ts)
      handler: async ({ input, ctx }) => {
        const before = await getBranchOrThrow(ctx, input.id); // SIEMPRE filtra por ctx.tenantId
        if (!canAccessBranch(ctx, before.id)) throw AppError.notFound("Sucursal"); // fuera de scope ⇒ NOT_FOUND
        await db.transaction(async (tx) => {
          await tx
            .update(branches)
            .set(fields)
            .where(and(eq(branches.id, input.id), eq(branches.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "branch.updated",
            entityType: "branch",
            entityId: input.id,
            entityLabel: fields.name,
            branchId: input.id,
            changes: diffChanges(before, fields, AUDITED_FIELDS),
          });
        });
        revalidatePath("/branches");
        return { id: input.id };
      },
    },
    input,
  );
}
```

- `input: unknown` siempre; la validación real es la del servidor. `tenantId`/`userId` **nunca** vienen del cliente.
- Errores esperados: `throw AppError.xxx()`; `runAction` los convierte en `{ status: "error", error }`. No hagas try/catch para eso.
- Toda mutación importante registra `recordActivity` dentro de la misma transacción. Nuevas acciones → añadir al union `ActivityAction` en `lib/audit/record-activity.ts`, a `ACTIVITY_ACTIONS`/`ACTION_LABELS` y clasificarla en `ACTION_RETENTION` (`lib/audit/retention.ts`). Nuevos campos en `changes` → union `AuditedField` (mismo archivo) + `FIELD_LABELS`; sin etiqueta no compila.
- Añade `permission` nuevo en `permissions.ts` + matriz `ROLE_PERMISSIONS` + test en `__tests__/can.test.ts` si hace falta.

### Query (`features/<f>/queries/*.ts`, con `import "server-only"`)

```ts
const where = and(
  scopeCondition(ctx, {
    tenantId: prospects.tenantId,
    branchId: prospects.branchId,
    assignedUserId: prospects.assignedUserId,
    deletedAt: prospects.deletedAt,
  }),
  filters.branchId
    ? eq(prospects.branchId, resolveBranchFilter(ctx, filters.branchId)!)
    : undefined,
);
```

- `scopeCondition` es la ÚNICA fuente del scope tenant/sucursal/vendedor: úsala en listados, búsqueda,
  pipeline, seguimientos, dashboard y métricas. Los filtros solo _reducen_; `resolveBranchFilter` impide ampliar.
- Detalle por id: cargar con `eq(tenantId, ctx.tenantId)` y luego `assertCanAccessRecord(ctx, row, "Prospecto")`.
- Paginar en servidor (`paginationSchema`), seleccionar solo columnas necesarias, evitar N+1 (joins/subqueries).
- Opciones para selects (`getBranchOptions`, vendedores asignables…) también respetan el scope.

### Página (`src/app/(dashboard)/<ruta>/page.tsx`, Server Component)

```tsx
export default async function ProspectsPage(props: PageProps<"/prospects">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "prospects:view")) forbidden();
  const sp = await props.searchParams; // filtros desde la URL (server-side)
  const data = await listProspects(ctx, parseFilters(sp));
  return (
    <>
      <AppHeader title="Prospectos" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader description actions />…
      </div>
    </>
  );
}
```

El título va en `AppHeader`; las páginas de detalle ponen ahí el breadcrumb y el título en `PageHeader`.
Pasa a los client components solo datos serializables y flags `canX` derivados de `can(ctx, …)`
(la UI oculta, el servidor autoriza). Tras una acción: `router.refresh()` en cliente y/o `revalidatePath` en la action.

### Formulario (client) — copiar `features/branches/components/branch-form-sheet.tsx`

react-hook-form + `zodResolver(formSchema)` (schema de formulario = strings) → action → `applyFieldErrors(form.setError, error)`

- `FormError` para el mensaje general + `toast` (sonner). Sheets/Dialogs montan el formulario solo cuando
  `open` (sin `useEffect` para resetear). Componentes `Field*` de shadcn; `SubmitButton` con `pending` y
  `dirty={form.formState.isDirty}` (Guardar solo se habilita con cambios; los formularios de página hacen
  `form.reset(values)` al guardar).

## Reglas no negociables

1. **Tenant isolation**: ninguna query/mutación sin `tenant_id = ctx.tenantId`. Un id de otro tenant ⇒ `NOT_FOUND`.
2. **Autorización en servidor**: `{can && <Button/>}` es solo UX. Vendedor solo ve/edita sus prospectos;
   gerente de sucursal solo su sucursal; los filtros no amplían permisos.
3. **Validar con Zod en servidor** todo input de actions/filtros/searchParams.
4. **Auditar** creación/edición/desactivación/cambios de estado, responsable o sucursal con `recordActivity`.
5. **No hardcodear** nada del cliente: nombres, ids, sucursales, estados. Todo por datos/catálogos/config del tenant.
   Nunca `if (tenant.slug === "...")`.
6. **Drizzle = schema**: cambios estructurales ⇒ editar `src/db/schema/*` + `pnpm db:generate` + commit de la migración.
7. **No añadir dependencias** sin justificación; el stack actual resuelve casi todo.
8. **Consistencia**: un solo patrón para actions, queries, errores, tablas, formularios, nombres.
9. **Sin overengineering**: preparado para SaaS (tenancy/memberships/permissions) sin construir billing, planes, etc.
10. Antes de dar por terminada una feature: `pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e` en verde
    y el checklist: ¿otro tenant? ¿otro vendedor? ¿otra sucursal? ¿cambiar un id a mano? — si alguna respuesta es "sí", está incompleta.
11. Fechas dentro de `sql\`…\``crudo: serializa con`.toISOString()`+`::timestamptz`(postgres-js no mapea`Date`ahí);
con`eq/gte/lte(columna, date)` Drizzle sí lo hace.
12. Componentes puros: nada de `Date.now()`/`new Date()` dentro del render (regla `react-hooks/purity`); calcula
    en la query (`now()` de Postgres) o en el servidor y pásalo como prop.

## Branding y tema

Paleta derivada del emblema del primer tenant (naranja `#FE7E01`, negro, blanco) en `src/app/globals.css`
(tokens `:root` / `.dark`; botones primarios naranja con texto oscuro por contraste AA). El naranja del logo no llega a AA como
texto sobre blanco: para texto usa `--primary-text`. Tipografía Instrument Sans (`next/font`).
Superficies de vidrio (ADR 017): tarjetas y paneles translúcidos (`--card`) sobre una luz ambiente fija y sutil (`--ambient`, en
`[data-slot=sidebar-inset]::before`); `--tint` (naranja suave) para lo elegido y los avisos; `StatCard` con `tone`. No quitar el
vidrio ni el medidor de conversión (`ConversionGauge`): los pidió el cliente. El marco naranja no regresa; `--shell` es solo de
login y páginas de error. El naranja es la marca y el botón primario (uno por pantalla), nunca un estado; el
rojo es vencido o error. El scroll se queda en `window`: `IdleGuard` lo escucha ahí (la excepción es el tablero del pipeline).
Colores de estado por categoría, nunca por tenant: `--stage-*` (`features/catalogs/stage-color.ts`) y `--temp-*`.
En celular (<768px): `MobileNav` fija abajo (`variant` seller|manager|supervisor|admin); la ficha y el alta tienen su propia barra. Teléfonos siempre con `PhoneLink` /
`PhoneActions`; fechas en inputs con `DateInput` (se leen "17 dic 2026" en cualquier navegador).
Escala de la app: controles de 44px (`h-11`) y texto base de 16px; `text-sm` solo para datos secundarios. Piezas compartidas en
`globals.css`: `.filter-rail` (riel de filtros con controles en píldora), `.data-rows` (tablas como filas redondeadas,
vía `DataTableShell`; siguen siendo `<table>` reales; encabezados ordenables con `SortableHead`) y `.form-cards` (formularios de
página con cada sección en tarjeta). Los KPIs usan `StatCard` y los catálogos cortos (productos, sucursales) son tarjetas; productos tiene además vista de tabla para quien los administra.
Esquinas estilo Apple: curva continua con `corner-shape: superellipse(1.7)` y radios ×1.53 (`--corner`), solo en navegadores que
la soportan; el resto ve los mismos radios como arcos normales. Radios concéntricos: interior = exterior − separación (tarjeta 20 → item de menú 14; diálogo 36 → control 12; grupo 28 → tarjeta 20). Usa los tokens `rounded-*`, no valores
sueltos; círculos y cápsulas son `rounded-full`/`rounded-rail` y se quedan redondos. Separación entre tarjetas = margen de página = 16px.
El logo y el nombre de la app en pantallas pre-auth vienen de `NEXT_PUBLIC_APP_NAME` / `NEXT_PUBLIC_BRAND_LOGO`
(`src/lib/branding.ts`); dentro de la app el nombre siempre es `ctx.tenant.name`. Favicon: `src/app/icon.png`.
Tema claro/oscuro/sistema con `next-themes` (`components/layout/theme-provider.tsx`, toggle en el menú de usuario).
Branding por tenant (colores/logo en `tenants.settings`) queda como evolución SaaS; no hay condiciones por cliente en el core.

## Estado de la Fase 1

Todos los módulos M00–M09 están implementados: sucursales, usuarios, prospectos (+búsqueda/filtros), interacciones,
pipeline Kanban, seguimientos (agenda lista/semana), productos, dashboard (métricas + gráficas), catálogos
editables (etapas + listas), configuración del tenant, perfil propio (nombre + contraseña) y bitácora de actividad.
Export CSV de listas filtradas (prospectos, usuarios, productos, seguimientos y bitácora) vía `GET /api/<módulo>/export`
con permiso `<módulo>:export` (solo admin + gerente general); helpers en `lib/utils/csv.ts`, botón `components/shared/export-csv-button.tsx`.
Requerimientos del cliente parte 1 (ADR 009): folio, duplicados por teléfono (bloquea) / nombre (advierte) en todas
las sucursales, campos obligatorios (teléfono, origen, moto), temperatura frío/tibio/caliente + financiera/crédito/método
de pago, bloqueo de alta por seguimientos vencidos con autorización (`/authorizations`), notificaciones in-app + cron
diario `daily-prospect-jobs` (recordatorios y auto-eliminación por inactividad), eliminación manual solo tras N meses
sin actividad, gráficas de temperatura y eliminados por mes. Parte 2 (ADR 010): cancelar un lead = etapa
`not_interested`, su vendedor o un gerente en su alcance (`prospects:cancel_any`), siempre con motivo
(`cancel-rules.ts`); convertir exige vendedor asignado; temperaturas renombrables (Catálogos →
Temperaturas, `TemperatureLabelsProvider`); cierre de sesión por inactividad (`lib/auth/session-idle.ts`,
`sessions.last_active_at` + `IdleGuard`); baja de usuario con transferencia de leads/pendientes; tablero de
seguimientos; desempeño por vendedor, cambios de temperatura y cancelados en el dashboard; WhatsApp vía Meta Cloud
API listo sin envío (`WHATSAPP_PROVIDER=meta` + `META_*`), cron diario a las 8:00 CDMX. Varias motos por lead
con cantidad, solo de contado (ADR 011). Parte 3 (ADR 012): correo obligatorio en Tibio y Caliente (opcional en Frío desde 2026-12); la auto-eliminación por
inactividad solo aplica a Fríos y de Tibios/Calientes se notifica a vendedor y gerente (`stale-lead-alerts.ts`);
leads activos por vendedor/sucursal en el dashboard; financiado sin aprobar ⇒ Frío, aprobado ⇒ al menos Tibio, Caliente = Tibio + enganche (aclaración 2026-12-17); forma de pago
tarjeta/efectivo; actividad de usuarios 3 meses por defecto. Revisión (ADR 013): vencidos del vendedor solo se completan con nota o se reprograman con motivo, hasta N días
(`followUpRescheduleDays`, en Configuración avanzada) y 2 veces como máximo, y siguen así después de reprogramarlos; teléfono de 10 dígitos con o sin prefijo de México; ventas no se eliminan;
seguimientos a máximo 12 meses; eliminar pide motivo; datos de otra sucursal ocultos en avisos de duplicado. Ronda 5 (ADR 015): contacto = interacción
cuyo resultado no lleva a Nuevo (`countContactInteractions`); toda etapa salvo Nuevo/cancelación lo exige; regresar a
Nuevo con contacto pide motivo; interacciones desde el día del alta; fecha de compra hasta 12 meses; completar un
seguimiento registra una interacción; tenants nuevos con bitácora de 2 meses. Revisión de UI/UX (ADR 016): portadas "Mi día" (vendedor) y "Mi equipo hoy"
(gerente), formulario único de contacto con próximo paso, autorizaciones con Deshacer, recordatorios del gerente, reasignación múltiple. Admin y supervisor (ADR 017): baja = desactivar + reasignar
los prospectos abiertos, alta de usuarios por enlace de invitación (`/invite/[token]`), tipo y foto de producto, etapas con "Guardar orden", efecto de los plazos antes de guardar. Ronda 6 (ADR 018): ningún cambio de temperatura sin
registro (`prospect.temperature_changed` automático con motivo; los scripts de datos también registran). Ronda 7 (ADR 019): el vendedor
captura su WhatsApp una vez y luego lo pide (`phone_change_requests`, `profile:change_phone` / `users:approve_phone_change`, se
resuelve en Autorizaciones); `SubmitButton dirty={form.formState.isDirty}` deshabilita Guardar sin cambios; aviso de inactividad
modal con cuenta regresiva. Despedir (ADR 020): solo admin (`users:remove`); marca `memberships.removed_at`, sale de todas las
listas y solo vuelve con un alta nueva del mismo correo. Sus prospectos abiertos quedan sin vendedor en `/free-prospects`
("Prospectos libres", `prospects:assign`) y la eliminación por inactividad no los toca. Pendiente de negocio: plantilla/cuenta de WhatsApp Business, importación masiva.

## Decisiones registradas (ver docs/adr/)

- Better Auth = identidad; roles/tenant en `memberships` (no plugin organization/admin).
- Supabase = infraestructura Postgres portable (`prepare: false` por el pooler); sin Supabase Auth ni dashboard como fuente del schema.
- RLS opcional como defensa extra; la aplicación aplica el aislamiento explícitamente.
- `cacheComponents` desactivado (todo es por usuario/tenant); `experimental.authInterrupts` activo para `forbidden()`.
- Etapas de pipeline = catálogo editable con `category` semántica para métricas estables.
- WhatsApp: solo interfaz de proveedor + deep link manual `wa.me` hasta tener proveedor/credenciales/plantillas.
- Recuperar contraseña (ADR 014): código de 6 dígitos por correo vía plugin `emailOTP` de Better Auth, solo desde las
  Server Actions de `features/auth/actions/*password-reset*` (endpoints HTTP del plugin bloqueados en
  `lib/auth/blocked-paths.ts`). Correo con Resend (`RESEND_API_KEY` + `EMAIL_FROM`, `lib/integrations/email`); sin
  ellas, en dev el código sale en la terminal y en producción el login vuelve a "pide a un administrador".
- Correos con React Email (`react-email`): todo correo nuevo usa `EmailLayout` + `renderEmail` de
  `lib/integrations/email/layout.tsx` (logo, colores y pie) y lleva también su versión en texto (`text`).
- Bitácora: una sola tabla; retención por clase de acción (operativa vs permanente) configurable por tenant, purga con Vercel Cron.
