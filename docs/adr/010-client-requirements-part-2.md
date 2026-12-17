# ADR 010 — Requerimientos del cliente (parte 2): cancelación, sesiones, bajas y WhatsApp

## Contexto

La segunda parte de la reunión añadió: motivo obligatorio al cancelar un lead, kanban de
seguimientos, métricas de desempeño y cambios de temperatura, temperaturas configurables, baja de
usuarios con transferencia de su trabajo, cierre de sesión por inactividad y aviso diario por
WhatsApp a las 8:00. El usuario aclaró permisos: altas de usuarios = admin y gerente de sucursal;
bajas y transferencia = admin y supervisor; **cancelar** un lead = solo su vendedor, con motivo;
**eliminar** un prospecto = gerente/supervisor/admin (ADR 009).

## Decisión

- **Cancelar = pasar a una etapa de categoría `not_interested`**. Regla única en
  `features/prospects/services/cancel-rules.ts`, aplicada en `applyStageChange` (detalle y Kanban):
  el responsable (`assignedUserId === ctx.userId`) o, desde la tercera revisión de QA (2026-12-17), un
  gerente o admin con `prospects:cancel_any` en su alcance (también sin vendedor); motivo de texto ≥ 10
  caracteres, y el historial registra quién lo hizo. Se guarda en
  `prospects.lost_reason/lost_at` y en la metadata de `prospect.stage_changed`; salir de la categoría
  limpia el campo (el historial lo conserva). Un prospecto nuevo no puede iniciar cancelado.
- **Temperaturas configurables**: siguen siendo 3 niveles con reglas fijas (`temperature.ts`); el
  tenant edita nombre y color en Catálogos → Temperaturas (`tenants.settings.temperatureLabels`). Los
  componentes cliente las leen de `TemperatureLabelsProvider` (layout del dashboard); los mensajes de
  validación no nombran el nivel.
- **Retención**: se mantiene "mínimo 2 meses" (bitácora operativa 12 meses por defecto; historial del
  prospecto permanente; prospectos 2/6 meses — ADR 008/009).
- **Baja con transferencia**: `setMembershipActive` acepta `transferToUserId` (miembro activo; uno con
  rol de sucursal solo recibe prospectos de su sucursal). Mueve prospectos vivos y seguimientos
  pendientes en la misma transacción, con un `prospect.assigned` por prospecto. El diálogo muestra
  antes cuántos leads activos y pendientes tiene.
- **Sesión por inactividad** (`lib/auth/session-idle.ts`): `tenants.settings.sessionIdleMinutes`
  (5/10/15/30/60, 5 por defecto). Servidor: columna propia `sessions.last_active_at` (Better Auth la
  ignora); `resolveTenantContext` borra la sesión vencida y la refresca a lo sumo cada 30 s. Cliente:
  `IdleGuard` comparte actividad entre pestañas (localStorage), avisa 1 min antes, cierra sesión y hace
  ping (`touchSession`) mientras el usuario trabaja sin navegar.
- **Seguimientos**: vista "Tablero" (Vencidos · Hoy · Próximos 7 días · Después) con las mismas tarjetas
  y acciones de la lista.
- **Dashboard**: cambios de temperatura del periodo (desde el historial permanente `prospect.updated`),
  cancelados con motivo, y tabla de desempeño por vendedor (nuevos, ventas, cancelados, seguimientos
  completados, vencidos actuales) con los mismos filtros de sucursal/vendedor.
- **WhatsApp (Meta Cloud API directo, listo sin envío)**: `memberships.whatsapp_phone` editable en
  usuarios; `whatsapp-digest.ts` arma la plantilla ({{1}} nombre, {{2}} hoy, {{3}} vencidos, {{4}}
  detalle + botón URL a `/follow-ups`); `meta-cloud-provider.ts` envía plantillas aprobadas. El cron
  diario pasa a 14:00 UTC (8:00 CDMX) y, si `WHATSAPP_PROVIDER=meta` + token + phone id + plantilla
  existen, envía a vendedores, gerentes y supervisores con número (administradores excluidos).
- **Correos corporativos**: los compra y administra el cliente; no requieren código por ahora.

## Consecuencias

- Para activar WhatsApp falta: cuenta de WhatsApp Business en Meta, número verificado, plantilla
  aprobada (categoría utilidad) con 4 variables y botón URL `{APP_URL}/{{1}}`, y las variables
  `META_*` en Vercel. Verificar en ese momento la versión vigente de la Graph API.
- ~~Un gerente ya no puede "cancelar" leads de su equipo~~. Desde 2026-12-17 el gerente cancela leads de
  su sucursal (con motivo): un lead "Sin asignar" no tenía quién lo cancelara. Convertir sí exige un
  vendedor asignado, para que la venta se le acredite (`stageConversionBlocker`).
- Con 5 minutos por defecto, formularios largos se protegen con el ping del `IdleGuard`.
