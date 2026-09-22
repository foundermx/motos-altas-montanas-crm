# Architecture Decision Records

Decisiones importantes del proyecto. Formato corto: contexto → decisión → consecuencias.

| #                                        | Decisión                                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------------------- |
| [001](001-multi-tenancy-model.md)        | Multi-tenancy por `tenant_id` + memberships, integridad cross-tenant con FKs compuestas |
| [002](002-authentication-better-auth.md) | Better Auth solo para identidad; roles y tenant en el dominio del CRM                   |
| [003](003-authorization-model.md)        | Permisos centralizados (`can`) + scope de datos único (`scopeCondition`)                |
| [004](004-database-drizzle-supabase.md)  | Drizzle como source of truth del schema; Supabase como infraestructura portable         |
| [005](005-pipeline-stages-as-catalog.md) | Etapas de pipeline editables con `category` semántica para métricas                     |
| [006](006-integrations-boundary.md)      | Integraciones externas (WhatsApp) tras una interfaz de proveedor                        |
| [007](007-server-actions-pattern.md)     | Server Actions con `runAction` y `ActionResult`; sin APIs innecesarias                  |
| [008](008-activity-log-retention.md)     | Bitácora: retención por clase de acción, periodo por tenant, purga con Vercel Cron      |
