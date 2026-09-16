# ADR 001 — Modelo multi-tenant

**Contexto.** El CRM nace para un cliente pero debe convertirse en la base de un SaaS (Founder) sin rehacer tenancy.

**Decisión.**

- Un solo esquema de base de datos compartido; todas las entidades de negocio llevan `tenant_id`.
- Identidad global (`users`) separada de la pertenencia (`memberships`: `tenant_id`, `user_id`, `role`, `branch_id`).
  El rol vive en la membresía, no en el usuario, así un usuario puede pertenecer a varios tenants con distinto rol.
- El tenant activo se deriva **en servidor** de sesión → memberships (cookie `crm_active_tenant` solo elige entre
  membresías válidas). Nunca se confía en un `tenantId` del cliente.
- Integridad cross-tenant a nivel DB: las tablas referenciadas tienen `unique(tenant_id, id)` y las referencias son
  FKs compuestas `(tenant_id, x_id)`. Un prospecto no puede apuntar a sucursal/etapa/catálogo/producto/vendedor de otro tenant.
- FKs compuestas con `ON DELETE RESTRICT` (un `SET NULL` compuesto pondría `tenant_id` en NULL); las entidades de
  configuración se desactivan (`is_active`) en vez de borrarse; los prospectos usan soft delete (`deleted_at`).
- Provisionar un tenant = `provisionTenant()` (crea catálogos y etapas por defecto). CLI `pnpm tenant:create`.

**Consecuencias.** Sin cambios de arquitectura para agregar tenants. Platform admin (Founder) queda como concepto
futuro separado del tenant admin. RLS puede añadirse como capa extra sin tocar el dominio.
