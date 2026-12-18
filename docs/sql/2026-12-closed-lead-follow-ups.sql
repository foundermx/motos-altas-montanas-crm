-- Hallazgo 50 (nota) · Seguimientos pendientes de prospectos ya Convertidos o No interesados.
--
-- Al convertir o cancelar un prospecto la app cancela sus pendientes, pero hasta este cambio se podía programar
-- uno nuevo después (p. ej. "Entregar moto…" o QA11 de "Prueba Rodolfo Ya Compró Convertido"). Esos pendientes
-- cuentan como vencidos y bloquean al vendedor. Decisión (2026-12-17): ya no se pueden crear, y los que existen
-- se cancelan igual que lo hace la app (estado cancelado, nota "Cancelado automáticamente: …" y una entrada
-- follow_up.cancelled en la bitácora, sin autor, marcada como automática).
--
-- Uso (Supabase → SQL Editor): pegar todo y Run. Termina en ROLLBACK: el primer resultado es la lista y el
-- segundo lo que quedaría escrito. Si está bien, cambia la última línea a COMMIT y vuelve a correrlo.
begin;

create temporary table closed_lead_follow_ups on commit drop as
select f.id,
       f.tenant_id,
       f.title,
       f.due_at,
       p.id as prospect_id,
       p.folio,
       trim(p.first_name || ' ' || coalesce(p.last_name, '')) as prospecto,
       p.branch_id,
       s.name as etapa,
       u.name as vendedor
from follow_ups f
join prospects p on p.tenant_id = f.tenant_id and p.id = f.prospect_id
join tenants t on t.id = p.tenant_id
join pipeline_stages s on s.tenant_id = p.tenant_id and s.id = p.stage_id
left join users u on u.id = f.assigned_user_id
where t.slug = 'motos-altas-montanas'
  and f.status = 'pending'
  and p.deleted_at is null
  and s.category in ('converted', 'not_interested');

-- 1) Lista: qué se cancela.
select folio, prospecto, etapa, title as seguimiento,
       due_at at time zone 'America/Mexico_City' as vence_mx,
       case when due_at < now() then 'vencido: hoy bloquea' else 'aún no vence' end as estado,
       vendedor
from closed_lead_follow_ups
order by folio, due_at;

-- 2) El cambio (con ROLLBACK no se guarda).
with cancelled as (
  update follow_ups f
  set status = 'cancelled',
      notes = concat_ws(E'\n', f.notes,
                        'Cancelado automáticamente: el prospecto pasó a ' || c.etapa || ' (hallazgo 50).')
  from closed_lead_follow_ups c
  where f.id = c.id and f.status = 'pending'
  returning c.*
), logged as (
  insert into activity_logs (tenant_id, actor_user_id, branch_id, action, entity_type, entity_id,
                             entity_label, changes, metadata)
  select tenant_id, null, branch_id, 'follow_up.cancelled', 'follow_up', id::text, title,
         jsonb_build_object('status', jsonb_build_object('from', 'pending', 'to', 'cancelled')),
         jsonb_build_object('prospectId', prospect_id, 'reason', 'el prospecto pasó a ' || etapa,
                            'automatic', true)
  from cancelled
  returning entity_id
)
select c.folio, c.prospecto, c.title as seguimiento, 'cancelado' as queda
from cancelled c
order by c.folio;

rollback;
