# Architecture Decision Records

Decisiones importantes del proyecto. Formato corto: contexto → decisión → consecuencias.

| #                                        | Decisión                                                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| [001](001-multi-tenancy-model.md)        | Multi-tenancy por `tenant_id` + memberships, integridad cross-tenant con FKs compuestas                        |
| [002](002-authentication-better-auth.md) | Better Auth solo para identidad; roles y tenant en el dominio del CRM                                          |
| [003](003-authorization-model.md)        | Permisos centralizados (`can`) + scope de datos único (`scopeCondition`)                                       |
| [004](004-database-drizzle-supabase.md)  | Drizzle como source of truth del schema; Supabase como infraestructura portable                                |
| [005](005-pipeline-stages-as-catalog.md) | Etapas de pipeline editables con `category` semántica para métricas                                            |
| [006](006-integrations-boundary.md)      | Integraciones externas (WhatsApp) tras una interfaz de proveedor                                               |
| [007](007-server-actions-pattern.md)     | Server Actions con `runAction` y `ActionResult`; sin APIs innecesarias                                         |
| [008](008-activity-log-retention.md)     | Bitácora: retención por clase de acción, periodo por tenant, purga con Vercel Cron                             |
| [009](009-client-requirements-part-1.md) | Requerimientos parte 1: folio, duplicados, temperatura, bloqueo por pendientes, retención                      |
| [010](010-client-requirements-part-2.md) | Requerimientos parte 2: cancelación con motivo, sesión por inactividad, bajas con transferencia, WhatsApp Meta |
| [011](011-multi-product-cash-leads.md)   | Varias motos por lead (con cantidad) solo de contado; `prospect_products` + moto principal                     |
| [012](012-client-requirements-part-3.md) | Parte 3: correo obligatorio, inactividad por temperatura (Frío se borra, Tibio/Caliente avisa), leads activos  |
| [013](013-client-review-hardening.md)    | Revisión: bloqueo por vencidos sin atajos, teléfono de 10 dígitos, ventas no se eliminan, topes y motivos      |
| [014](014-password-reset-email-code.md)  | Recuperar contraseña desde el login con código por correo (Better Auth emailOTP + Resend)                      |
| [015](015-qa-round-5.md)                 | Quinta ronda de QA: contacto, etapas, fechas, temperatura, bloqueados y bitácora                               |
| [016](016-ui-ux-review.md)               | Revisión de UI/UX: formulario único de contacto, portadas por rol, colores por categoría, barra móvil          |
| [017](017-admin-and-supervisor-ui.md)    | Interfaz de admin y supervisor: baja con reasignación, invitaciones, etapas, fotos; vidrio y color sutil       |
| [018](018-supervisor-qa-round-6.md)      | Sexta ronda (Supervisor): ningún cambio de temperatura sin registro en la bitácora                             |
| [019](019-ux-round-7.md)                 | Ronda 7: el vendedor pide cambiar su WhatsApp, Guardar solo con cambios, aviso de inactividad modal, esquinas  |
| [020](020-dismiss-member.md)             | Despedir a un usuario: sale de las listas y sus prospectos abiertos quedan en "Prospectos libres"              |
