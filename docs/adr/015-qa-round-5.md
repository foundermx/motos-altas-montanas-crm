# 015 — Quinta ronda de pruebas (hallazgos 34–47)

## Contexto

Ronda de QA como vendedor y gerente (2026-12-17) contra los requerimientos del cliente. Las decisiones marcadas
como DECISIÓN las tomó el usuario ese día.

## Decisión

- **Contacto = interacción cuyo resultado no lleva a Nuevo.** En Catálogos → Resultados, "Lleva a la etapa" puede
  ser Nuevo (no hubo contacto: No contestó, Incontactable) o la etapa de cancelación (No interesado: el diálogo
  ofrece mover con motivo). Regla única en `countContactInteractions` / `hasContactSql`.
- **Toda etapa salvo Nuevo y cancelación exige una interacción con contacto**, venga de donde venga (detalle,
  "Mover a", arrastrar) (35); el alta fuera de Nuevo no acepta una primera interacción sin contacto (45).
- **No se borra la última interacción con contacto** de un prospecto fuera de Nuevo (34). El gerente sigue
  pudiendo borrar las de sus vendedores.
- **Regresar a Nuevo con contacto pide motivo** (mín. 10 caracteres, en la bitácora) (40).
- **Fechas**: interacción entre el día del alta (hora de México) y ahora (38); fecha estimada de compra hasta 12
  meses (39).
- **Temperatura** (42): financiado sin aprobar ⇒ Frío; aprobado ⇒ al menos Tibio; Caliente = Tibio + enganche,
  de contado o financiado; la fecha sola nunca da Caliente. Tabla de casos en `temperature.test.ts`.
- **Vendedor bloqueado** (43): el selector muestra sus vencidos y avisa antes de guardar; se puede asignar igual.
  El aviso del gerente se actualiza al cargar la campana y vuelve a no leído solo si alguien nuevo se atrasa.
- **Homónimos** (44): siguen siendo aviso; el alta registra en la bitácora con qué folio coincidía.
- **Bitácora** (46): tenants nuevos con 2 meses; los existentes sin valor siguen en 3 hasta que un admin elija 2
  en Configuración. Borrar una interacción guarda resultado y notas; el detalle se muestra sin JSON ni ids.
- **Completar un seguimiento registra una interacción** con su tipo (o el elegido) y la nota (47).

### Flujo de autorización (48–51, 2026-12-17)

- **Ambos lados explican**: la solicitud del vendedor exige motivo y rechazar exige motivo (mín. 10 caracteres,
  servidor); el motivo del rechazo llega al aviso del vendedor y a la bitácora. Autorizar pide una confirmación
  con el vendedor y "1 alta, válida hasta las 23:59 de hoy" en la zona del tenant (48).
- **La campana cierra la solicitud** (49): el aviso de cada autorizador se reescribe con "autorizada/rechazada",
  quién la resolvió y el motivo, y queda leído, la resuelva quien la resuelva.
- **Vencidos en vivo** (50): el aviso "Tienes N vencidos" del vendedor se reescribe al cargar la campana con el
  mismo conteo que el bloqueo y el aviso del gerente, con la hora del cambio.
- **Prospecto cerrado, agenda cerrada** (50): no se programan seguimientos en Convertido ni No interesado; los
  pendientes que ya existen se cancelan con `docs/sql/2026-12-closed-lead-follow-ups.sql`.

## Sin cambio (decidido)

Correo opcional en Frío (decisión del 2026-12-14); el gerente sigue autorizando altas; el alta ofrece todas las
etapas.

## Datos de producción (escritos, sin correr)

`docs/sql/2026-12-outcome-stages.sql` (resultados → etapa), `docs/sql/2026-12-legacy-history.sql` (prospectos fuera
de Nuevo sin contacto, 36), `docs/sql/2026-12-temperature-unapproved-credit.sql` (42).
