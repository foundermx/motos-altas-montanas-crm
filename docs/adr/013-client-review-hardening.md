# 013 — Revisión de requerimientos: reglas que cerraron huecos

## Contexto

Al revisar de punta a punta y atacar directo al servidor las tareas "En revisión" del proyecto CRM Altas Montañas
(workspace de Founder, 2026-11-04), aparecieron huecos de reglas. El usuario decidió cada uno.

## Decisión

- **Un vendedor no se quita solo el bloqueo por vencidos** (`follow-ups/services/follow-up-limits.ts`). Con un
  seguimiento vencido (antes de hoy, zona del tenant) solo puede completarlo escribiendo qué pasó, o reprogramarlo con
  motivo escrito (queda en las notas y en la bitácora) y hasta `tenants.settings.followUpRescheduleDays` días (7 por defecto; opciones
  1/3/7/15/30/60/90 en Configuración → Configuración avanzada), con un máximo de `MAX_OVERDUE_RESCHEDULES` (2) veces por
  seguimiento (`follow_ups.overdue_reschedule_count`) para que el plazo no se renueve sin fin; después solo queda
  completarlo o que un gerente lo mueva. Cancelar o eliminar un vencido le toca a un gerente. Estas reglas siguen
  aplicando después de reprogramarlo, aunque ya no esté vencido; si no, moverlo a mañana las quitaría todas.
  Quien tiene `prospects:bypass_overdue_block` queda exento.
- **Teléfono**: 10 dígitos, con o sin prefijo mexicano (`isValidPhone` en `lib/utils/phone.ts`). Quedan fuera los números
  extranjeros y los dígitos de más, que con la regla de "últimos 10" pasaban por un número nuevo. Los leads viejos con
  otro formato lo piden al editarse.
- **Una venta cerrada no se elimina** (etapa con categoría `converted`), ni a mano ni con el cron.
- **Seguimientos a máximo 12 meses** (`MAX_FOLLOW_UP_MONTHS_AHEAD`), para todos los roles: un pendiente cuenta como
  actividad hasta su fecha, así que uno a 2099 hacía imposible eliminar el lead. Solo se valida cuando la fecha cambia.
- **Eliminar pide motivo escrito** (`prospects.deletion_note`, migración 0006), visible en la bitácora.
- **Asignar a un vendedor bloqueado se permite pero queda marcado** en la bitácora (`blockedAssigneeAudit`), al crear y
  al reasignar.
- **Datos de otra sucursal**: quien no puede ver esa sucursal solo lee "en otra sucursal" en los avisos de teléfono y
  nombre repetido (`describeMatch`). La detección sigue siendo en todo el tenant.
- **Fecha estimada de compra** no puede estar en el pasado; solo se valida cuando cambia.
- **Nombre invertido** ("Núñez" + "María") también avisa como repetido.
- **Agenda**: si hay más de `AGENDA_MAX_ITEMS` filas, la pantalla lo dice en vez de cortar en silencio.

## Fuera de alcance, a propósito

- Un vendedor puede cancelar un seguimiento el mismo día que vence, si nunca ha estado vencido: todavía no bloquea.
- Reprogramar un seguimiento que nunca ha estado vencido no cuenta para el máximo de 2: todavía no bloquea.
