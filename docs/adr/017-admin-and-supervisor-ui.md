# 017 — Interfaz de administrador y supervisor (U19–U31) y superficies de vidrio

## Contexto

Segunda vuelta de la revisión de interfaz (2026-12-19), ahora como administrador y supervisor. El usuario pidió además
recuperar el medidor de conversión y el efecto de vidrio que se habían quitado en la ADR 016 (U1, U9), y un poco más de
color, sutil, en toda la app. Las DECISIONES las tomó el usuario ese día.

## Decisión

- **Vidrio y color** (cambia U1 y U9 de la ADR 016): tarjetas y paneles translúcidos sobre una luz ambiente fija
  (`--ambient`), selección y avisos en `--tint` (naranja suave), etapas y temperaturas con fondo teñido, medidor de
  conversión de vuelta. El marco naranja alrededor de la app **no** regresa.
- **Baja de un miembro** (U21, U27): se desactiva, nunca se borra. Un solo paso: lo que tiene abierto, a quién se le
  pasa (uno o repartido por igual, `services/split-portfolio.ts`) y "Reasignar y desactivar". Solo se mueven los
  prospectos **abiertos** con sus seguimientos pendientes; ventas y cancelados se quedan como historial del vendedor. Los
  prospectos solo pasan a vendedores de su misma sucursal. Sus solicitudes pendientes se cancelan. "Pasar cartera" hace
  lo mismo sin dar de baja.
- **Invitación por enlace** (U24): el admin ya no escribe una contraseña; el enlace (`/invite/[token]`) vale una vez.
  "Restablecer contraseña" conserva la contraseña temporal con cambio obligatorio.
- **Plazos** (U22): retención y eliminación automática muestran su efecto con las mismas condiciones que usan los cron y
  piden confirmación. El cierre por inactividad sigue en 5 min por defecto; el alta de prospecto guarda un borrador en
  la pestaña (por usuario, 12 h).
- **Etapas** (U23): el orden se prueba y se aplica con "Guardar orden". Desactivar una etapa abierta con prospectos exige
  elegir a cuál pasan; cada uno cambia con `applyStageChange` (mismas reglas, historial y bitácora) en una transacción.
- **Productos** (U20, U25): `products.type` (moto, scooter, trabajo) y foto opcional en `product_photos`, reducida en el
  navegador y servida por `/api/products/[id]/photo` con sesión y tenant (migración 0014).
- **Supervisor** (U28–U31): no autoriza un alta sin solicitud, igual que el gerente; escribe al vendedor por WhatsApp. Se
  confirmó que sí administra productos y sí registra prospectos: no cambió ningún permiso.
- **Barra móvil por tipo de usuario** (U26, U31): `MobileNav` `variant` = seller | manager | supervisor | admin.
- **Campana** (A8): una solicitud pendiente muestra los vencidos de hoy, no los del día en que se pidió.

## Límites conocidos

- Las fotos viven en la base de datos (unos 35 KB cada una); con miles de productos conviene un almacén de archivos.
- Vaciar una etapa mueve los prospectos uno por uno; con miles habría que hacerlo por lotes.
