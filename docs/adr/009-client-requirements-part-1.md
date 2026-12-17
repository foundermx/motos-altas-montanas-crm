# ADR 009 — Requerimientos del cliente (parte 1): alta de prospectos, temperatura y ciclo de vida

## Contexto

En la reunión de requerimientos el primer tenant pidió: no duplicar prospectos entre sucursales, un folio
consecutivo, campos obligatorios, clasificación frío/tibio/caliente, una sola moto por lead, bloquear el alta
a vendedores con pendientes (con excepción autorizada), recordatorios, reglas de eliminación (mínimo 2–3 meses
sin actividad, automática a los 6) y un reporte de eliminados por mes. También roles: supervisor, baja de
usuarios solo por admin/supervisor, catálogo de motos editable por admin/supervisor.

## Decisión

- **Supervisor = rol `general_manager`** (solo cambia la etiqueta en `ROLE_LABELS`; la clave interna no se
  toca). Gana `products:manage`, `users:set_active` (baja/reactivación de roles inferiores) y
  `prospects:authorize_exception`. El gerente de sucursal sigue dando de alta vendedores pero pierde la baja
  (evita "dar de baja y volver a dar de alta" para limpiar restricciones). _Actualización 2026-11:_ el gerente de
  sucursal también tiene `prospects:authorize_exception`, limitado a las solicitudes de su sucursal.
- **Folio**: `prospects.folio` consecutivo por tenant, asignado desde `tenants.last_prospect_folio` con un
  `UPDATE … RETURNING` dentro de la transacción de alta (bloquea la fila del tenant; sin huecos).
- **Duplicados tenant-wide** (a propósito fuera de `scopeCondition`): el teléfono se normaliza a sus últimos 10
  dígitos (`normalizePhone`, columna `phone_normalized`) y **bloquea**; el nombre completo normalizado (sin
  acentos ni mayúsculas) solo **advierte** y el usuario confirma (homónimos). Se valida al salir del campo
  (action `checkProspectDuplicates`) y otra vez al guardar, con `pg_advisory_xact_lock` por teléfono para
  carreras. Índice no único: datos previos con duplicados siguen siendo editables (el teléfono solo se revalida
  si cambia). Los prospectos eliminados liberan el teléfono.
- **Una moto por prospecto**: `prospects.product_id` (FK compuesta) reemplaza a `prospect_products`
  (migración 0001 copia el principal, 0002 borra la tabla). Renombrar la moto en el catálogo se refleja en todos
  los leads por la FK. La "autorización especial" para varias motos queda pendiente de definir (parte 2).
- **Temperatura** (`cold|warm|hot`) la fija el vendedor; reglas puras en
  `features/prospects/services/temperature.ts` compartidas por formulario y servidor: Tibio exige correo, fecha
  estimada de compra, moto y método de pago (financiado ⇒ financiera + estatus de crédito); Caliente además
  crédito aprobado o enganche (desde 2026-12-17: enganche y, si es financiado, crédito aprobado; ADR 012). El formulario sugiere la temperatura que soportan los datos. Financieras =
  catálogo editable `financing_company` (sin valores por defecto).
- **Bloqueo por pendientes**: solo seguimientos **vencidos** (antes de hoy, zona del tenant) bloquean, y solo a
  quien no tiene `prospects:bypass_overdue_block` (vendedores). El vendedor solicita autorización
  (`prospect_creation_exceptions`); admin/supervisor o el gerente de su sucursal la aprueban en `/authorizations`; vale para **1 alta** y
  vence al final del día. Se audita (`prospect_exception.*`, permanente).
- **Notificaciones in-app** (`notifications`, campana en el header). Las generan las solicitudes/decisiones y
  un cron diario (`/api/cron/daily-prospect-jobs`, 13:00 UTC ≈ 7:00 CDMX): "hoy tienes N", "tienes N
  vencidos", y digest a gerentes de sucursal (su sucursal) y a autorizadores (todo el tenant). `dedupe_key` ⇒
  una por usuario/tipo/día. Email/WhatsApp quedan para cuando haya proveedor.
- **Ciclo de vida**: última actividad = máx(alta, edición, último contacto, cambios en seguimientos y fecha de
  los pendientes). Eliminación manual (`prospects:delete`, nunca vendedores) solo tras
  `prospectDeleteAfterMonths` (2 por defecto); el mismo cron elimina los no convertidos tras
  `prospectAutoDeleteMonths` (6). Ambos en `tenants.settings`, editables en Configuración. Es soft delete con
  `deletion_reason` (`manual|inactivity`) y alimenta la gráfica "Prospectos eliminados por mes".

## Consecuencias

- Prospectos legados sin teléfono/origen/moto deben completarse al editarlos (el formulario ya los exige).
- Si producción tiene teléfonos duplicados previos, no se fusionan automáticamente; se pueden detectar con
  `select phone_normalized, count(*) from prospects where deleted_at is null group by 1 having count(*) > 1`.
- Los vendedores dejan de ver el botón de alta útil mientras tengan vencidos: es el comportamiento pedido.
- Las ventas convertidas nunca se auto-eliminan; las métricas históricas de conversión se conservan.
