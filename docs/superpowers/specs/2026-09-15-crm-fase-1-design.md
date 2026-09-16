# CRM Fase 1 — Diseño técnico

Fecha: 2026-09-15 · Estado: aprobado (spec del cliente + decisiones de arquitectura en `docs/adr/`)

## Objetivo

Sustituir el proceso comercial en Excel de Motos de las Altas Montañas por un CRM web multi-tenant que
gestione sucursales, usuarios/roles, prospectos, interacciones, pipeline, seguimiento, productos, catálogos,
dashboard/métricas/gráficas y bitácora de actividad, preparado para evolucionar al SaaS de Founder.

## Alcance (módulos)

M00 setup/arquitectura/deploy · M01 roles y permisos · M02 sucursales · M03 usuarios · M04 prospectos ·
M04B interacciones · M04C pipeline (Kanban) · M04D búsqueda/filtros · M05 productos · M06 seguimiento ·
M07 dashboard · M07B métricas · M07C gráficas · M08 catálogos editables · M09 log de actividad.
Fuera de alcance: billing, onboarding SaaS, multi-idioma, integración real de WhatsApp, importación masiva.

## Arquitectura

- Next.js 16 App Router (`src/`), Server Components para lectura, Server Actions para mutaciones, sin APIs extra.
- Feature-first: `src/features/<feature>/{actions,queries,schemas,components,services}`.
- Capas transversales en `src/lib`: auth (Better Auth), tenant (contexto confiable), permissions (`can` + scope),
  actions (`runAction`/`ActionResult`), audit (`recordActivity`), errors (`AppError`), validation (Zod), integrations.
- Datos: PostgreSQL (Docker local / Supabase), Drizzle como source of truth, migraciones versionadas.

## Modelo de datos

Ver `src/db/schema/*` y ADR 001. Tablas: users, sessions, accounts, verifications (identidad); tenants,
memberships (tenancy); branches, products, pipeline_stages, catalog_items, prospects, prospect_products,
interactions, follow_ups, activity_logs (negocio, todas con `tenant_id` y FKs compuestas).

Prospecto (mínimo, ampliable): nombre, apellido, teléfono, email, método de contacto (catálogo), fuente
(catálogo), sucursal, vendedor asignado, etapa, productos de interés, notas, último contacto, cambio de etapa,
conversión, creado por, soft delete. Los campos exactos del Excel del cliente se incorporan cuando se reciban.

## Roles y visibilidad

| Rol             | Scope     | Extras                                                                               |
| --------------- | --------- | ------------------------------------------------------------------------------------ |
| admin           | tenant    | sucursales, usuarios, productos, catálogos, configuración, comparación de sucursales |
| general_manager | tenant    | operación comercial global, asignación/transferencia, actividad, comparación         |
| branch_manager  | sucursal  | prospectos y vendedores de su sucursal, alta de vendedores, actividad de su sucursal |
| seller          | asignados | crear/actualizar sus prospectos, interacciones, seguimientos, métricas propias       |

La matriz exacta está en `src/lib/permissions/permissions.ts` y está cubierta por tests.

## Flujos clave

1. Login (Better Auth) → contexto de tenant (membership activa) → shell con navegación por permisos.
2. Prospectos: listado paginado con búsqueda/filtros server-side dentro del scope; detalle con línea de tiempo
   de interacciones y seguimientos; crear/editar/asignar/transferir/cambiar etapa/eliminar (soft) con auditoría.
3. Pipeline: Kanban por etapas activas; mover tarjeta = cambio de etapa auditado, respetando scope.
4. Seguimiento: agenda "hoy / vencidos / próximos" del vendedor; completar/cancelar/reprogramar.
5. Dashboard: métricas y 7 gráficas alimentadas por queries reales con `scopeCondition`; periodos día/semana/mes/rango.
6. Catálogos: etapas (nombre/color/orden/categoría/por defecto) y catálogos genéricos editables por admin.
7. Actividad: bitácora filtrable por entidad/acción/usuario/fecha dentro del tenant (y sucursal para gerentes).

## Manejo de errores

`AppError` tipado → `ActionResult.error` en actions; `forbidden()`/`notFound()` en páginas; `error.tsx` por
segmento; errores inesperados con id de referencia en logs, sin exponer internos.

## Testing

Vitest sobre lógica pura (permisos, scope, schemas, reglas de negocio). Verificación end-to-end manual/automatizada
del flujo con usuarios seed de cada rol antes de cerrar la fase.

## Plan de implementación

1. Fundación (M00, M01 base, M02) — hecho.
2. Features en paralelo sobre el contrato: usuarios (M03), prospectos + búsqueda (M04/M04D), interacciones +
   seguimiento (M04B/M06), pipeline (M04C), productos + catálogos (M05/M08), dashboard (M07/B/C), actividad (M09).
3. Integración, revisión adversarial de aislamiento/autorización, QA, docs de despliegue.
