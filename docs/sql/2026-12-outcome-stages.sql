-- Hallazgo 27 · "Lleva a la etapa" de los resultados de interacción en un tenant que ya existe.
-- Hace lo mismo que un admin en Catálogos → Resultados: Contestó → Contactado,
-- Interesado → Interesado, Cita agendada → En seguimiento, No interesado → No interesado (pide motivo),
-- No contestó / Incontactable → Nuevo (no cuentan como contacto: no sirven para avanzar la etapa)
-- (por categoría de etapa, no por nombre).
-- Solo toca resultados SIN etapa; no borra nada. Los tenants nuevos ya nacen así (default-catalogs.ts).
-- Diferencia con hacerlo desde la app: esto no queda en la bitácora.
--
-- Uso (Supabase → SQL Editor): pegar todo y Run. Termina en ROLLBACK: revisa las filas que muestra
-- y, si están bien, cambia la última línea a COMMIT y vuelve a correrlo.
begin;

update catalog_items c
set stage_id = (
      select s.id from pipeline_stages s
      where s.tenant_id = c.tenant_id and s.category::text = m.category and s.is_active
      order by s.sort_order
      limit 1
    ),
    updated_at = now()
from tenants t,
     (values ('Contestó', 'contacted'), ('Interesado', 'interested'), ('Cita agendada', 'follow_up'),
             ('No interesado', 'not_interested'), ('No contestó', 'new'), ('Incontactable', 'new'))
       as m(label, category)
where t.slug = 'motos-altas-montanas'
  and c.tenant_id = t.id
  and c.type = 'interaction_outcome'
  and c.label = m.label
  and c.stage_id is null
returning c.label as resultado, (select name from pipeline_stages where id = c.stage_id) as lleva_a;

rollback;
