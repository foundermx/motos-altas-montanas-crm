# 012 — Requerimientos parte 3: correo obligatorio, inactividad por temperatura, leads activos

## Contexto

El cliente cerró las dudas en la lista "Alvaro requerimientos" (workspace de Founder, proyecto CRM Altas Montañas,
2026-10-28). Casi todo ya estaba cubierto por los ADR 009–011. Cambian tres cosas y se agrega una métrica.

## Decisión

- **Correo obligatorio en todo lead** (la lista lo pone entre los campos requeridos, también en Frío). Servidor
  (`requiredEmailSchema` en `prospect-schema.ts`) y formulario. Los leads viejos sin correo lo piden al editarse.
- **Inactividad según temperatura** (mismo plazo `prospectAutoDeleteMonths`, 6 meses por defecto):
  - Frío ⇒ se elimina automáticamente (`auto-delete-inactive.ts`, ahora filtra `temperature = 'cold'`).
  - Tibio / Caliente (etapas abiertas) ⇒ **no** se eliminan; `stale-lead-alerts.ts` notifica in-app (`stale_lead`)
    al vendedor asignado y a los gerentes de la sucursal. Una notificación por lead, usuario y episodio de
    inactividad (`dedupeKey` con la fecha de la última actividad). Corre en el cron diario `daily-prospect-jobs`.
- **Dashboard: leads activos por vendedor y por sucursal** (abiertos hoy: no eliminados, etapa distinta de
  convertido/cancelado; `isOpenLead` en `dashboard/queries/shared.ts`), independiente del periodo. Columna "Activos" en
  Desempeño por vendedor y barra "Leads activos" en la comparación de sucursales.

## Sin cambio (ya cubierto)

Teléfono único en todas las sucursales y nombre repetido como advertencia (homónimos, decisión de la parte 1);
bloqueo por pendientes con autorización de admin/supervisor y aviso al gerente; folio, origen, moto, financiera y su
estatus; alta de usuarios por gerente de sucursal y bajas con transferencia por admin/supervisor; un rol por usuario;
sesión de 5 minutos configurable; motivo de cancelación; gráficas de origen, cambios de temperatura y eliminados por
mes; WhatsApp para todos menos administradores (pendiente de cuenta Meta); alcance del gerente a su sucursal.

## Abierto

- "Cambio de status automático: si se aceptó la financiera cambia a tibio": hoy el sistema sugiere la temperatura y el
  vendedor la confirma. Falta confirmar si debe aplicarse sola y a qué nivel (la misma lista dice que "banco aprobado"
  es Caliente).
- "Método de pago (tarjeta)": hoy es Financiado / Contado; falta confirmar si "Tarjeta" es una opción aparte.
- "Actividad de usuarios máximo 2 meses": la bitácora conserva lo operativo 12 meses por defecto (configurable).
