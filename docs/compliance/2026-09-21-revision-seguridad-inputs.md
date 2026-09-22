# Revisión de seguridad — entradas, SQL injection y XSS (2026-09-21)

Alcance: todo `src/` (29 Server Actions, 31 queries, 17 páginas, `lib/`, `proxy.ts`, componentes con `href`/`dangerouslySetInnerHTML`).
Fuera de alcance: `src/db/seed/*`, `scripts/*`, tests. Método: 5 buscadores independientes por dimensión (SQLi, XSS/salida,
validación de entrada, autorización/tenant, exposición de datos) → deduplicación → 3 verificadores adversariales por
hallazgo (explotabilidad, mitigaciones existentes, impacto) → crítico de cobertura con una ronda extra sobre los huecos.
Umbral para reportar como vulnerabilidad: mediana de confianza ≥ 8/10 y ≥ 2 verificadores en "true positive".

**Resultado: 0 vulnerabilidades HIGH/MEDIUM confirmadas.** 7 candidatos se descartaron tras verificación (§4). Se aplicaron 2
endurecimientos de entrada (§3) y quedan 3 recomendaciones fuera del alcance de esta revisión (§5).

## 1. SQL injection

| Sitio                                                                    | Estado | Evidencia                                                                                                                                                                    |
| ------------------------------------------------------------------------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 30 plantillas `` sql`…` `` en 12 archivos                                | ✅     | Toda interpolación es columna/tabla (identificador) o valor (parámetro `$n`); ninguna concatena strings antes del template                                                   |
| `sql.raw` (`dashboard/queries/get-charts.ts` `bucketExpr`)               | ✅     | Único `sql.raw` del proyecto; recibe `Bucket = "day" \| "week"`, calculado en servidor por `chooseBucket(range)` — nunca del cliente. `tz` va como parámetro (`${tz}::text`) |
| `sql.join` (`catalogs/queries/list-catalog-items-with-usage.ts`)         | ✅     | Une subconsultas construidas con el builder; `type` es `z.enum` del catálogo                                                                                                 |
| `ilike` en prospectos, pipeline, productos, usuarios, bitácora           | ✅     | Patrón ligado como parámetro; `%`, `_` y `\` escapados en los 5 sitios                                                                                                       |
| Orden dinámico (`list-prospects.ts` `SORT_COLUMNS`, productos, usuarios) | ✅     | Clave de orden validada con `z.enum` y mapeada a columnas Drizzle (allow-list), sin `sql.raw`                                                                                |
| Paginación / rangos de fechas desde `searchParams`                       | ✅     | `paginationSchema` y `dateRangeSchema` (Zod) antes de cualquier query; fechas con `eq/gte/lte` o `.toISOString()::timestamptz`                                               |

## 2. XSS y salida

| Sitio                                                                           | Estado | Evidencia                                                                                                                                                                                    |
| ------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components/ui/chart.tsx` (`<style dangerouslySetInnerHTML>` con `ChartConfig`) | ✅     | Único `dangerouslySetInnerHTML` (shadcn). Claves = `stageId` (UUID) o literales; colores = `colorSchema` `^#[0-9a-fA-F]{6}$` en etapas y catálogos; `seller-bar-chart` usa `var(--…)`        |
| `href` con datos del usuario (`tel:`, `mailto:`, `wa.me`)                       | ✅     | `prospect-info-cards.tsx`: teléfono `optionalPhoneSchema` (`^[0-9+()\-\s.]*$`), correo `optionalEmailSchema`; `buildWhatsAppLink` deja solo dígitos y usa `encodeURIComponent` para el texto |
| `Link href` con ids, `router.push/replace`, `SearchInput`, filtros              | ✅     | Rutas fijas + `usePathname()` + `URLSearchParams`; ningún esquema de URL controlado por el usuario llega a un `href`                                                                         |
| Notas, nombres, etiquetas, mensajes de error del servidor                       | ✅     | Renderizados como texto por React (sin `innerHTML`/`eval`/`new Function` en `src/`)                                                                                                          |
| Página `/api/auth/error` de Better Auth (`?error=`)                             | ✅     | Better Auth 1.7.5 sanitiza `error`/`error_description`                                                                                                                                       |
| Cabeceras de seguridad / CSP                                                    | 🟡     | No hay CSP en `next.config.ts` (defensa en profundidad; sin sink explotable hoy). Ver §5                                                                                                     |

## 3. Validación de entrada y autorización (resumen)

- Las 29 actions pasan por `runAction` (sesión → tenant → permiso → Zod → handler); `input: unknown`; ningún schema
  acepta `tenantId`/`userId`/`role` del cliente (excepto `switchTenant`, validado contra las membresías activas del usuario).
- Ids = `uuidSchema`; enums = `z.enum`; strings acotados/trimmed; fechas con tope de futuro; sin `z.any()`/`passthrough`.
- Las 31 queries filtran por `ctx.tenantId` y usan `scopeCondition`/`assertCanAccessRecord`; `resolveBranchFilter` impide
  ampliar el alcance por filtro. Ids relacionados (sucursal, vendedor, etapa, productos, catálogos) se verifican contra el
  tenant **y** el alcance del actor antes de usarse. Reglas de rol centralizadas y testeadas (`membership-rules.ts`).
- `handleActionError` no filtra internos: `AppError` → mensaje esperado; PG `23505/23503` → mensaje genérico; resto →
  `INTERNAL` con id de referencia (el detalle solo va a `console.error` del servidor).

### Endurecimientos aplicados en esta revisión

| Cambio                                                                                | Motivo                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bloquear `POST /api/auth/update-user` (proxy + hook `before` de Better Auth)          | Endpoint por defecto de Better Auth que permitía a **cualquier miembro** cambiar su `name` (suplantar "Admin" en bitácora/listados) y poner en `image` una URL arbitraria que los navegadores de los demás usuarios cargan (`UserAvatar` → `<img src>`), fuera de Zod y de la auditoría. La app gestiona identidad solo vía Server Actions validadas y auditadas (`profile/update-profile` para el nombre propio, `users/update-membership` para admins). Test e2e añadido |
| Validar `timezone` (Intl) y `currency` (`^[A-Z]{3}$`) en `updateTenantSettingsSchema` | Ambos alimentan `Intl`/`TZDate` en todas las páginas y `at time zone` en SQL; un valor inválido rompía todo el tenant al renderizar (autoinfligido por el admin, pero es entrada sin sanitizar). Tests unitarios añadidos                                                                                                                                                                                                                                                  |

## 4. Candidatos descartados por los verificadores

| Candidato                                                                            | Mediana   | Por qué no es vulnerabilidad                                                                                                                                                   |
| ------------------------------------------------------------------------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/api/auth/update-user` accesible (3 variantes: authz, validación, exposición)       | 6 / 3 / 6 | No cruza tenant ni rol (solo `name`/`image` propios; `email`, rol y tenant inalcanzables). Se endureció igualmente (§3)                                                        |
| Login sin rate limit (`auth.api.signInEmail` evita el limitador HTTP de Better Auth) | 8*        | Excluido por criterio (rate limiting / fuerza bruta). *Los verificadores lo marcan como cierto pero fuera de alcance. Ver §5                                                   |
| Oráculo de existencia de correo cross-tenant en `createUser`                         | 5 / 3     | Solo un admin del tenant puede consultarlo; revela "existe en la plataforma", no a qué tenant pertenece ni datos. Inherente al diseño de identidad global sin adjuntar. Ver §5 |
| Desactivar membresía revoca sesiones en todos los tenants de esa identidad           | 3         | Molestia de disponibilidad para identidades multi-tenant; no da acceso a nada. Coherente con "revocación inmediata"                                                            |

## 5. Recomendaciones (fuera del alcance de esta revisión)

1. **Throttle de login** (prioridad alta, ~1 h): la Server Action llama a `auth.api.signInEmail` directamente, por lo que el
   `rateLimit` de Better Auth (solo en la ruta HTTP) no aplica y no hay bloqueo por intentos. Opciones: llamar al endpoint
   HTTP desde el cliente (`authClient.signIn.email`) y configurar `rateLimit.customRules["/sign-in/email"]`, o un contador
   por correo+IP en DB dentro de la action.
2. **CSP y cabeceras** (`next.config.ts` `headers()`): `Content-Security-Policy` con nonce, `X-Content-Type-Options`,
   `Referrer-Policy`, `frame-ancestors 'none'`. Defensa en profundidad para el `<style>` de recharts y futuros sinks.
3. **Mensaje único en `createUser`** cuando el correo existe (mismo tenant u otro) si se prefiere cerrar el oráculo a costa de
   una pista menos clara para el admin.

## 6. Verificación

`pnpm typecheck` ✅ · `pnpm lint` ✅ (2 warnings preexistentes) · `pnpm test` ✅ 158 · `pnpm test:e2e` ✅ 7 ·
Hook de Better Auth probado sin proxy: `/update-user` → 404, `/sign-up/email` → 404, `/get-session` → 200.
