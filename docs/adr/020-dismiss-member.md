# 020 — Despedir a un usuario y prospectos libres

## Contexto

El director podía desactivar usuarios, pero seguían en la lista como "Inactiva". Pidió (2026-12-29) poder
despedirlos y que se borren. Después pidió que sus clientes no se pierdan: que queden en un apartado para que
gerentes, supervisores y directores los reasignen.

## Decisión

- "Despedir" es un permiso aparte, `users:remove`, solo de `admin`. El supervisor sigue pudiendo desactivar.
- La membresía se marca con `removed_at`; no se borra la fila. Prospectos, interacciones, seguimientos y bitácora la
  referencian con FKs `RESTRICT`, y borrar a la persona se llevaría el historial de sus clientes. Un `CHECK` impide
  que alguien despedido quede activo.
- No a uno mismo ni al último administrador activo; se cierran sus sesiones. Además libera su número de WhatsApp y
  rechaza su solicitud de cambio de número, si tenía una.
- **Prospectos libres** (`/free-prospects`, permiso `prospects:assign`): despedir no pide a quién pasar la cartera
  (desactivar sí). Sus prospectos abiertos quedan sin vendedor (`assigned_user_id = null`), con `prospect.released`
  en la bitácora, y la página los lista con "Era de X". No hay tabla ni estado nuevos: libre = abierto y sin
  vendedor, así que también salen los antiguos "Sin asignar". El gerente de sucursal solo ve los de la suya.
  - Los seguimientos pendientes esperan con el prospecto y pasan al nuevo vendedor al asignarlo.
  - Quien puede asignar recibe un aviso (`leads_released`) y ve el número en el menú y en "Mi equipo hoy".
  - La eliminación automática por inactividad ya no toca prospectos sin vendedor.
  - Los vendidos y cancelados se quedan a nombre de quien los atendió, para no alterar el desempeño histórico.
- Un despedido no aparece en Usuarios (ni con "todos"), en la sucursal ni en el CSV, y ninguna acción lo alcanza
  (`getMembershipOrThrow` responde `NOT_FOUND`). Su página solo se lee desde la bitácora.
- No se reactiva. Si regresa, un admin lo da de alta con el mismo correo: vuelve la misma membresía con el rol y la
  sucursal nuevos, y conserva su contraseña, pero no recupera sus prospectos. Un gerente de sucursal no puede hacerlo.
- Bitácora: `user.removed`, permanente.

## Consecuencias

- Migración `0017_member_removed_at`.
- Toda consulta nueva que liste membresías inactivas debe excluir `removed_at`.
