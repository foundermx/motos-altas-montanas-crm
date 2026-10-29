# ADR 008 — Retención de la bitácora de actividad

## Contexto

`activity_logs` guarda "quién hizo qué, sobre qué registro y cuándo" para toda operación importante. La misma
tabla alimenta dos vistas: la bitácora global (`/activity`) y el "Historial de cambios" de cada prospecto
(filas `prospect.*`). El grueso del volumen diario es el eco de cada interacción y cada seguimiento
(`interaction.*`, `follow_up.*`: 1 fila por llamada registrada, 2–3 por seguimiento), que además es redundante
porque esas entidades viven en sus propias tablas y en la línea de tiempo del prospecto. El cliente pidió acotar
en el tiempo ese log sin perder el historial interno.

## Decisión

- **Una sola tabla**, sin archivado ni particiones: el volumen real (decenas de miles de filas/año, ~0.4 KB
  cada una) no lo justifica.
- **Retención por clase de acción**, declarada en `src/lib/audit/retention.ts` con un
  `Record<ActivityAction, "permanent" | "operational">` (TypeScript obliga a clasificar cada acción nueva):
  - `operational` = `interaction.*`, `follow_up.*` → se borran pasado el periodo del tenant.
  - `permanent` = `prospect.*` (historial de cambios), `user.*`, `branch.*`, `catalog.*`, `stage.*`,
    `product.*`, `tenant.*` → nunca se borran.
- **Periodo por tenant** en `tenants.settings.activityRetentionMonths` (2/3/6/12/24; 3 por defecto desde el ADR 012, antes 12), editable en
  Configuración. Nada del cliente hardcodeado.
- **Purga diaria con Vercel Cron** (`vercel.json` → `GET /api/cron/purge-activity`, `CRON_SECRET`), en lotes
  de 5 000 filas, idempotente. Cada purga con resultados deja una fila permanente `tenant.activity_purged`
  (conteo, fecha de corte, periodo) para que quede constancia en la propia bitácora.

## Consecuencias

- La ficha del prospecto nunca pierde historial; la bitácora global deja de crecer sin freno.
- El dashboard y las métricas no dependen de `activity_logs` (usan las tablas de negocio), así que la purga no
  altera ningún número.
- Sin `CRON_SECRET` en producción no se purga nada (falla cerrado); el estado se ve en Vercel → Cron Jobs.
- Alternativas descartadas: `pg_cron` (ata la lógica a Supabase; ADR 004 mantiene Postgres portable), purga
  perezosa al cargar `/activity` (acopla una lectura con un borrado masivo), tabla de archivo (complejidad sin
  necesidad a este volumen).
