# WhatsApp único por usuario — Diseño

Fecha: 2026-12-16 · Estado: aprobado en conversación · Tamaño: cambio pequeño

## Por qué

Se capturó el mismo WhatsApp en dos cuentas (una de vendedor y una de gerente) y el CRM lo permitió. El aviso
diario de las 8:00 se paga por mensaje y debe llegarle a una sola persona. Regla pedida: si el número ya está en
la base, no se puede volver a usar.

## Regla

- Un número de WhatsApp (`memberships.whatsapp_phone`) solo puede estar en **una membresía por organización**,
  activa o inactiva.
- Se compara por los últimos 10 dígitos, igual que `normalizePhone`: `+52 271 225 3545`, `271-225-3545` y
  `2712253545` son el mismo número.
- Si choca: error en el campo WhatsApp, "Ese número de WhatsApp ya lo tiene otro usuario", sin decir quién (un
  vendedor en Mi perfil o un gerente de sucursal no deben ver datos de otros usuarios ni de otras sucursales).
- Aplica a crear usuario, editar usuario y Mi perfil.

## No-objetivos

- Unicidad entre organizaciones: revelaría si un número existe en otra, y una persona puede trabajar en dos.
- Validar el formato del número (sigue como hoy) o cruzarlo con teléfonos de prospectos.

## Enfoques considerados

1. **Índice único en Postgres sobre el número normalizado (elegido).** La base lo garantiza aun con dos guardados
   simultáneos, sin columna nueva ni backfill.
2. Columna `whatsapp_phone_normalized` + `unique`: mismo resultado, pero agrega una columna y un backfill.
3. Revisión en cada action (consulta previa + advisory lock, como en prospectos): tres lugares que mantener, y la
   regla queda solo en la app.

Contar solo usuarios activos (índice parcial) se descartó: se pidió bloquear si el número ya está en la base.

## Diseño

- Migración 0008: índice único `memberships_tenant_whatsapp_unique` sobre
  `(tenant_id, nullif(right(regexp_replace(whatsapp_phone, '\D', '', 'g'), 10), ''))`. El `nullif` evita que dos
  valores sin dígitos (p. ej. `-`) choquen entre sí. Es aditiva. Al 2026-12-16 no hay duplicados ni en dev ni en
  prod; hay que volver a revisarlo antes del merge a `main`, porque un duplicado haría fallar la migración del deploy.
- `handleActionError` (`lib/actions/run-action.ts`): Drizzle 0.45 envuelve los errores del driver en
  `DrizzleQueryError` (el de Postgres queda en `cause`), así que hoy el mapeo de 23505/23503 nunca se aplica y un
  duplicado sale como "Ocurrió un error inesperado (ref: …)". Se desenvuelve `cause`, y un 23505 en
  `memberships_tenant_whatsapp_unique` devuelve `CONFLICT` con `fieldErrors.whatsappPhone`.
- Los tres formularios ya pasan `fieldErrors` al campo (`applyFieldErrors`): sin cambios de UI.
- Prueba: test unitario de `handleActionError` (error envuelto de WhatsApp → error en el campo; 23505 genérico
  envuelto → mensaje genérico).

## Para quien lo construya

- Efecto colateral buscado: los nombres repetidos en sucursales, etapas y catálogos vuelven a mostrar "Ya existe un
  registro con esos datos", y las referencias inválidas "La operación hace referencia a un registro inválido o en
  uso", en vez del error inesperado.
