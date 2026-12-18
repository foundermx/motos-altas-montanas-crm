-- REEMPLAZADO por 2026-12-legacy-history.sql (hallazgo 36): no correr este.
-- Hallazgo 28 · "Último contacto" de los prospectos dados de alta directamente pasados de Nuevo
-- antes del 2026-12-17 (#52). Desde entonces el alta guarda ese contacto; los viejos quedaron con "—".
-- Les pone como último contacto la hora de su alta.
-- Solo toca prospectos vivos, sin último contacto, cuya alta (bitácora `prospect.created`) fue en una
-- etapa distinta de Nuevo. No crea interacciones ni toca updated_at (la retención no cambia).
-- Diferencia con la app: esto no queda en la bitácora.
--
-- Uso (Supabase → SQL Editor): pegar todo y Run. Termina en ROLLBACK: revisa las filas que muestra
-- y, si están bien, cambia la última línea a COMMIT y vuelve a correrlo.
begin;

update prospects p
set last_contact_at = p.created_at
from tenants t, activity_logs a, pipeline_stages s0
where t.slug = 'motos-altas-montanas'
  and p.tenant_id = t.id
  and p.last_contact_at is null
  and p.deleted_at is null
  and a.tenant_id = p.tenant_id
  and a.action = 'prospect.created'
  and a.entity_id = p.id::text
  and s0.tenant_id = p.tenant_id
  and s0.id::text = a.metadata ->> 'stageId'
  and s0.category <> 'new'
returning p.folio, s0.name as etapa_inicial, p.last_contact_at as ultimo_contacto;

rollback;
