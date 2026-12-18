# 012 — Requerimientos parte 3: correo obligatorio, inactividad por temperatura, leads activos

## Contexto

El cliente cerró las dudas en la lista "Alvaro requerimientos" (workspace de Founder, proyecto CRM Altas Montañas,
2026-10-28). Casi todo ya estaba cubierto por los ADR 009–011. Cambian tres cosas y se agrega una métrica.

## Decisión

- **Correo obligatorio en todo lead** (la lista lo pone entre los campos requeridos, también en Frío). Servidor
  (`requiredEmailSchema` en `prospect-schema.ts`) y formulario. Los leads viejos sin correo lo piden al editarse.
  > **Revisado 2026-12-14** (pruebas internas): el correo vuelve a ser **opcional en Frío**; si viene se valida el
  > formato. Tibio y Caliente lo siguen pidiendo (`temperatureIssues`). Schema `prospectEmailSchema`.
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

## Respuestas del cliente (2026-10-28)

- **Crédito aprobado ⇒ Caliente automático.** Si el pago es financiado y el estatus del crédito es "Aprobado", el
  lead se guarda en Caliente sin importar lo que se haya elegido (`forcedTemperature` en `services/temperature.ts`,
  aplicado por los schemas del servidor y por el formulario). Al marcar "Aprobado" el formulario cambia la temperatura,
  bloquea las otras y avisa al vendedor (toast + nota). Caliente sigue pidiendo los datos de Tibio (fecha de compra…).
  La migración 0005 pasa a Caliente los leads existentes con crédito aprobado (sin entrada en la bitácora).
  > **Reemplazado el 2026-12-17** (aclaración del cliente: Tibio = autorizado por la financiera pero aún sin enganche
  > o fecha; Caliente = banco aprobado y ya tiene el dinero). Crédito aprobado ⇒ **al menos Tibio** (`effectiveTemperature`:
  > un Frío se guarda como Tibio y el formulario bloquea solo Frío). Caliente pide enganche/apartado y, si es
  > financiado, crédito aprobado. Sin migración: en producción solo 2 Calientes quedaban fuera (folios 3 y 11); el
  > formulario los baja a Tibio al tocar el crédito o pide el dato faltante al guardar.
  > **Ajustado el mismo día (hallazgo 42, decisiones del usuario):** un financiado con el crédito pendiente o
  > rechazado es **Frío**, con o sin enganche (Tibio empieza cuando la financiera autoriza); Caliente = Tibio +
  > enganche/apartado, de contado o financiado; la fecha de compra sola nunca hace Caliente. Tabla de casos en
  > `services/__tests__/temperature.test.ts`. Leads de producción afectados: `docs/sql/2026-12-temperature-unapproved-credit.sql`
  > (escrito, sin correr).
- **Forma de pago (tarjeta / efectivo).** Columna nueva `prospects.payment_instrument` (`card | cash`). Financiado ⇒
  siempre tarjeta (`commercialColumns` la fija; el formulario la muestra fija). Contado ⇒ el vendedor elige tarjeta o
  efectivo y es obligatoria. Sin método de pago queda vacía. La 0005 rellena tarjeta en los financiados; los de contado
  existentes la piden al editarse.
- **Actividad de usuarios: 3 meses.** `DEFAULT_ACTIVITY_RETENTION_MONTHS = 3` (opciones 2/3/6/12/24, configurable en
  Configuración). La 0005 mueve a 3 los tenants que tenían guardado 12 (el default anterior). En la siguiente corrida
  del cron se purgan de la bitácora las interacciones y seguimientos con más de 3 meses.

## Retención de todo lo demás (revisado)

| Dato                                                                                                                  | Cuánto se guarda                           | Por qué                                                                                        |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Actividad de usuarios en la bitácora (`interaction.*`, `follow_up.*`)                                                 | 3 meses (configurable)                     | Alto volumen y redundante: la interacción/seguimiento sigue en su tabla y en la ficha del lead |
| Interacciones y seguimientos (tablas propias)                                                                         | Lo que viva el lead                        | Son el historial comercial del lead; se van con él                                             |
| Historial de cambios del lead (`prospect.*`: temperatura, etapa, responsable, eliminación)                            | Indefinido                                 | Crítico: ficha del lead y gráficas de cambios de temperatura / eliminados por mes              |
| Autorizaciones de alta con pendientes (`prospect_exception.*`)                                                        | Indefinido                                 | Crítico: quién autorizó saltarse el bloqueo                                                    |
| Administración y seguridad (usuarios, roles, bajas, contraseñas, sucursales, catálogos, motos, configuración, purgas) | Indefinido                                 | Crítico y de muy bajo volumen (decenas de filas al mes)                                        |
| Notificaciones in-app                                                                                                 | 90 días leídas, 180 sin leer               | Avisos efímeros (ya existía en `daily-reminders.ts`)                                           |
| Leads Fríos sin cambios                                                                                               | Se eliminan a los 6 meses (configurable)   | Requerimiento: "los leads en frío que no han cambiado en 6 meses se borran en automático"      |
| Leads Tibios / Calientes sin cambios                                                                                  | No se eliminan; aviso a vendedor y gerente | Requerimiento                                                                                  |
| Leads eliminados                                                                                                      | Soft delete (no visibles)                  | Alimentan "eliminados por mes" y permiten restaurar                                            |

Lo indefinido no necesita límite por fecha: el volumen es bajo (ADR 008) y su valor es justamente poder auditar
hacia atrás. Si algún día crece, se reclasifica en `ACTION_RETENTION` sin cambiar el schema.
