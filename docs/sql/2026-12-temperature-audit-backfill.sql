-- Ronda 6 · Hallazgo 1 · Ningún cambio de temperatura sin registro.
--
-- Concilia la bitácora con la temperatura guardada: para cada prospecto vivo cuya temperatura actual no es
-- la última que registró la bitácora (último `changes.temperature.to`, o la del alta), agrega una entrada
-- "Cambió la temperatura" (Sistema), marcada automática y con el motivo. No cambia ninguna temperatura ni
-- updated_at: solo deja escrito lo que ya pasó.
--
-- Quién cambió temperaturas fuera de la app sin dejar rastro:
--   · 2026-12-temperature-unapproved-credit.sql en su primera versión (hallazgo 42: financiado sin crédito
--     aprobado ⇒ Frío). Al 2026-12-17 eran los folios 7, 10, 11, 13 y 17: #11 y #13 son los del reporte.
--   · La migración 0005 (2026-10-28): crédito aprobado ⇒ Caliente, la regla de entonces.
-- La fecha real del cambio no quedó guardada: la entrada lleva la fecha en que se corre este script y el
-- motivo lo dice. Un prospecto sin ninguna temperatura en la bitácora (alta muy antigua) no se toca.
-- Volver a correrlo no duplica nada: después de la primera vez la bitácora ya coincide.
--
-- Uso (Supabase → SQL Editor): pegar todo y Run. Termina en ROLLBACK: revisa la lista (antes = lo último
-- registrado, actual = lo guardado) y, si está bien, cambia la última línea a COMMIT y vuelve a correrlo.
begin;

create temporary table temperature_gaps on commit drop as
select p.id,
       p.tenant_id,
       p.branch_id,
       p.folio,
       trim(p.first_name || ' ' || coalesce(p.last_name, '')) as prospecto,
       last_logged.temperature as antes,
       p.temperature::text as actual,
       case
         when p.temperature = 'cold' and p.payment_method = 'financed'
              and p.credit_status is distinct from 'approved'
           then 'Regla del cliente (2026-12-17): un financiado sin crédito aprobado es Frío. '
                || 'Se aplicó con SQL fuera de la app y se registra después'
         when p.temperature = 'hot' and p.payment_method = 'financed' and p.credit_status = 'approved'
           then 'Migración de datos 0005 (2026-10-28): crédito aprobado ⇒ Caliente. '
                || 'Se aplicó fuera de la app y se registra después'
         else 'Cambio hecho fuera de la app sin registro; se detectó al conciliar la bitácora'
       end as motivo
from prospects p
join tenants t on t.id = p.tenant_id
cross join lateral (
  select coalesce(a.changes -> 'temperature' ->> 'to', a.metadata ->> 'temperature') as temperature
  from activity_logs a
  where a.tenant_id = p.tenant_id
    and a.entity_type = 'prospect'
    and a.entity_id = p.id::text
    and (a.changes ? 'temperature' or (a.action = 'prospect.created' and a.metadata ? 'temperature'))
  order by a.created_at desc, a.id desc
  limit 1
) last_logged
where t.slug = 'motos-altas-montanas'
  and p.deleted_at is null
  and last_logged.temperature is distinct from p.temperature::text;

insert into activity_logs (tenant_id, actor_user_id, branch_id, action, entity_type, entity_id,
                           entity_label, changes, metadata)
select g.tenant_id,
       null,
       g.branch_id,
       'prospect.temperature_changed',
       'prospect',
       g.id::text,
       left(g.prospecto, 200),
       jsonb_build_object('temperature', jsonb_build_object('from', g.antes, 'to', g.actual)),
       jsonb_build_object('automatic', true, 'reason', g.motivo)
from temperature_gaps g;

select folio, antes, actual, motivo from temperature_gaps order by folio;

rollback;
