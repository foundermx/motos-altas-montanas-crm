-- Hallazgo 42 · Regla del cliente (2026-12-17): un financiado cuyo crédito aún no aprueba la financiera es
-- Frío (Tibio empieza cuando la financiera autoriza; Caliente pide además el enganche). Los leads que ya
-- estaban en Tibio o Caliente con el crédito pendiente o rechazado pasan a Frío. No toca updated_at (la
-- retención no cambia). Diferencia con la app: esto no queda en la bitácora.
-- Al 2026-12-17 (consulta de solo lectura) eran los folios 7, 10, 11, 13 y 17.
--
-- Uso (Supabase → SQL Editor): pegar todo y Run. Termina en ROLLBACK: revisa las filas que muestra y, si
-- están bien, cambia la última línea a COMMIT y vuelve a correrlo.
begin;

update prospects p
set temperature = 'cold'
from tenants t
where t.slug = 'motos-altas-montanas'
  and p.tenant_id = t.id
  and p.deleted_at is null
  and p.temperature <> 'cold'
  and p.payment_method = 'financed'
  and p.credit_status is distinct from 'approved'
returning p.folio, p.credit_status as credito, p.has_down_payment as enganche, 'cold' as nueva_temperatura;

rollback;
