# 018 — Sexta ronda de pruebas (cuenta de Supervisor)

## Contexto

Ronda de QA con la cuenta de Supervisor en producción (2026-12-17), con seis hallazgos. Se trabajó en paralelo a
la revisión de UI/UX (ADR 016) y a la interfaz de admin y supervisor (ADR 017). Al juntarlas, prevaleció lo que
ya estaba en `main`, y de esta ronda solo quedó lo que no chocaba con eso. No cambia ningún permiso de rol.

## Decisión

- **Ningún cambio de temperatura sin registro** (hallazgo 1). En la app solo "Editar prospecto" escribe la
  temperatura, y siempre lo registró. Los cambios sin historial (#11, #13) vienen de
  `docs/sql/2026-12-temperature-unapproved-credit.sql` (hallazgo 42), que en su primera versión no escribía en la
  bitácora. Desde ahora:
  - Si la temperatura la cambia la regla del crédito (aprobado ⇒ al menos Tibio; deja de estar aprobado ⇒ baja),
    se registra aparte como `prospect.temperature_changed`, con `metadata.automatic = true` y el motivo
    (`creditRuleTemperatureReason`). La bitácora, el historial del prospecto y el CSV muestran "(automático:
    motivo)".
  - Al editar un prospecto, la temperatura es obligatoria: ya no hay un `default("cold")` que sobrescriba la
    guardada.
  - Los scripts de datos registran sus cambios en la misma transacción. El script
    `2026-12-temperature-audit-backfill.sql` concilia la bitácora con la temperatura guardada (está escrito, pero
    no se ha corrido).
- **Fecha estimada de compra** (hallazgo 6): el mensaje de error dice el rango con fecha de México ("entre hoy y
  el 4 nov 2027"). Una fecha más allá del máximo, guardada antes de que existiera la regla (por ejemplo 2099), ya no
  pasa al editar el prospecto sin cambiarla. Una fecha que con el tiempo quedó en el pasado sí pasa.

## Quedó fuera al integrarse con `main`

La revisión de UI/UX rehízo esas pantallas, así que se descartaron:

- "Aprobada por" y "Utilizada por" en Autorizaciones, y los avisos de solicitudes ligados por `dedupe_key`. Los
  sustituyen `exception-lists`, `exception-decision` y `exception-notices` de `main`.
- Pendientes y vencidos por separado en la lista de prospectos.
- El aviso de prospectos sin vendedor en el dashboard. Ahora está en "Mi equipo hoy".
- El formato de las fechas de calendario en la bitácora y los límites del selector de fecha de compra.

## Datos de producción (escritos, sin correr)

`docs/sql/2026-12-temperature-audit-backfill.sql` registra los cambios de temperatura que no tienen historial.
