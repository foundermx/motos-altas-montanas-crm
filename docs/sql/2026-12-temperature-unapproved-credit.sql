-- Hallazgo 42 · Regla del cliente (2026-12-17): un financiado cuyo crédito aún no aprueba la financiera es
-- Frío (Tibio empieza cuando la financiera autoriza; Caliente pide además el enganche). Los leads que ya
-- estaban en Tibio o Caliente con el crédito pendiente o rechazado pasan a Frío. No toca updated_at (la
-- retención no cambia). Al 2026-12-17 (consulta de solo lectura) eran los folios 7, 10, 11, 13 y 17.
--
-- Ronda 6 (2026-12-17): la primera versión de este script no dejaba rastro en la bitácora y en producción
-- aparecieron leads en Frío cuyo último cambio registrado era otro (#11: Tibio → Caliente; #13: Tibio).
-- Ahora cada cambio se registra en la misma transacción como "Cambió la temperatura" (Sistema), marcado
-- automático y con el motivo. Si la versión anterior ya se corrió, esto no encuentra nada que cambiar:
-- registra esos cambios con 2026-12-temperature-audit-backfill.sql.
--
-- Uso (Supabase → SQL Editor): pegar todo y Run. Termina en ROLLBACK: revisa las filas que muestra y, si
-- están bien, cambia la última línea a COMMIT y vuelve a correrlo.
begin;

create temporary table unapproved_credit on commit drop as
select p.id,
       p.tenant_id,
       p.branch_id,
       p.folio,
       trim(p.first_name || ' ' || coalesce(p.last_name, '')) as prospecto,
       p.temperature::text as antes,
       p.credit_status as credito,
       p.has_down_payment as enganche
from prospects p
join tenants t on t.id = p.tenant_id
where t.slug = 'motos-altas-montanas'
  and p.deleted_at is null
  and p.temperature <> 'cold'
  and p.payment_method = 'financed'
  and p.credit_status is distinct from 'approved'
for update of p;

update prospects p
set temperature = 'cold'
from unapproved_credit u
where p.id = u.id and p.tenant_id = u.tenant_id;

-- Same shape the app writes (`recordActivity`): raw values in `changes`, the reason in `metadata`.
insert into activity_logs (tenant_id, actor_user_id, branch_id, action, entity_type, entity_id,
                           entity_label, changes, metadata)
select u.tenant_id,
       null,
       u.branch_id,
       'prospect.temperature_changed',
       'prospect',
       u.id::text,
       left(u.prospecto, 200),
       jsonb_build_object('temperature', jsonb_build_object('from', u.antes, 'to', 'cold')),
       jsonb_build_object(
         'automatic', true,
         'reason', 'Regla del cliente (2026-12-17): un financiado sin crédito aprobado es Frío'
       )
from unapproved_credit u;

select folio, antes, 'cold' as nueva_temperatura, credito, enganche
from unapproved_credit
order by folio;

rollback;
