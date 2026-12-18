-- Hallazgo 36 · Prospectos fuera de Nuevo sin ninguna interacción con contacto (dados de alta o movidos
-- antes de los hallazgos 28 y 35). Reemplaza a 2026-12-initial-last-contact.sql (hallazgo 28).
--
-- Decisión (2026-12-17): a cada uno se le agrega una interacción "Registro histórico" con la fecha de su
-- alta; conserva su etapa y, si "Último contacto" estaba vacío, toma esa fecha. Contacto = la misma regla
-- que la app: interacción no borrada cuyo resultado no lleva a una etapa Nuevo ("No contestó").
-- No incluye Nuevo ni No interesado (esas etapas no piden contacto). Autor: su vendedor, o quien lo dio de
-- alta; tipo: el primer tipo de interacción activo del catálogo. Un prospecto sin autor se lista y no se toca.
-- Diferencia con la app: esto no queda en la bitácora.
--
-- Uso (Supabase → SQL Editor): pegar todo y Run. Termina en ROLLBACK: el primer resultado es la lista con
-- el cambio propuesto y el segundo lo que quedaría escrito. Si está bien, cambia la última línea a COMMIT y
-- vuelve a correrlo.
begin;

create temporary table legacy_history on commit drop as
select p.id,
       p.tenant_id,
       p.folio,
       trim(p.first_name || ' ' || coalesce(p.last_name, '')) as prospecto,
       s.name as etapa,
       coalesce(p.assigned_user_id, p.created_by_user_id) as user_id,
       (select ci.id from catalog_items ci
         where ci.tenant_id = p.tenant_id and ci.type = 'interaction_type' and ci.is_active
         order by ci.sort_order, ci.label limit 1) as type_id,
       p.created_at as fecha_propuesta,
       p.last_contact_at
from prospects p
join tenants t on t.id = p.tenant_id
join pipeline_stages s on s.tenant_id = p.tenant_id and s.id = p.stage_id
where t.slug = 'motos-altas-montanas'
  and p.deleted_at is null
  and s.category not in ('new', 'not_interested')
  and not exists (
    select 1 from interactions i
    left join catalog_items o on o.tenant_id = i.tenant_id and o.id = i.outcome_id
    left join pipeline_stages os on os.tenant_id = o.tenant_id and os.id = o.stage_id
    where i.tenant_id = p.tenant_id and i.prospect_id = p.id and i.deleted_at is null
      and (os.category is null or os.category <> 'new'));

-- 1) Lista y cambio propuesto por prospecto.
select l.folio, l.prospecto, l.etapa,
       coalesce(u.name, 'SIN AUTOR: no se toca') as autor,
       tipo.label as tipo,
       l.fecha_propuesta,
       case when l.last_contact_at is null then 'se llena con la fecha propuesta' else 'se queda' end
         as ultimo_contacto
from legacy_history l
left join users u on u.id = l.user_id
left join catalog_items tipo on tipo.id = l.type_id
order by l.folio;

-- 2) El cambio (con ROLLBACK no se guarda).
with added as (
  insert into interactions (tenant_id, prospect_id, user_id, type_id, occurred_at, notes)
  select l.tenant_id, l.id, l.user_id, l.type_id, l.fecha_propuesta,
         'Registro histórico: el prospecto estaba en ' || l.etapa
           || ' sin interacciones registradas (hallazgo 36).'
  from legacy_history l
  where l.user_id is not null and l.type_id is not null
  returning prospect_id, occurred_at
)
update prospects p
set last_contact_at = coalesce(p.last_contact_at, a.occurred_at)
from added a
where p.id = a.prospect_id
returning p.folio, p.last_contact_at as ultimo_contacto;

rollback;
