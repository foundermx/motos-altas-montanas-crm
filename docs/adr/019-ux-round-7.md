# 019 — Ronda 7: teléfono del vendedor, guardar sin cambios, aviso de inactividad y esquinas

## Contexto

Mejoras pedidas el 2026-12-19: esquinas estilo Apple en toda la app; que el teléfono lo cambie cualquier rol salvo
los vendedores (lo capturan una vez y luego lo piden); que el aviso de inactividad no se pierda; que "Guardar" solo
se habilite cuando hay cambios; y revisar "recuperar contraseña".

## Decisión

- **Teléfono (WhatsApp de la membresía)**. Dos permisos nuevos, ninguno para el vendedor:
  `profile:change_phone` (cambiar el propio número cuando quieras) y `users:approve_phone_change` (resolver las
  solicitudes; el gerente de sucursal solo las de su sucursal, igual que las autorizaciones de alta).
  - Sin `profile:change_phone` el número se captura **una vez** desde Mi perfil; después `updateProfile` rechaza
    cambiarlo o vaciarlo (`canSetOwnPhoneDirectly`).
  - Para cambiarlo, el vendedor manda una solicitud (`phone_change_requests`: número anterior, número nuevo, motivo
    opcional, una pendiente por persona con índice único parcial). Se valida que el número sea de 10 dígitos, distinto
    al actual y que no lo tenga otro integrante.
  - La resuelven en **Autorizaciones → Cambios de WhatsApp**. Los contadores de solicitudes pendientes (menú lateral, barra inferior del celular y "Mi equipo hoy") suman los dos tipos de solicitud.
    Aprobar escribe el número nuevo en la membresía; el aviso de cada aprobador queda ligado por
    `dedupe_key = phone-change:<id>` y se reescribe al resolverse. El vendedor recibe
    aviso del resultado.
  - Bitácora (permanente): `user.phone_change_requested`, `user.phone_change_approved` (con el cambio de WhatsApp en
    `changes`) y `user.phone_change_rejected`.
  - Admin y gerente de sucursal siguen pudiendo editar el WhatsApp de un vendedor desde Usuarios, como antes.
- **Guardar sin cambios**: `SubmitButton` acepta `dirty` (`form.formState.isDirty`); en `false` queda deshabilitado.
  Se aplica a formularios de edición y alta: sucursal, producto, catálogos, etapas, temperaturas, alta de usuario
  ("Crear e invitar"), membresía, restablecer contraseña, perfil, cambiar contraseña, seguimiento y solicitud de
  teléfono. Los formularios de página hacen `reset(valores)` al guardar para volver a deshabilitarse.
  - No se aplica a "Registrar interacción" (sus valores por defecto ya son un registro válido) ni a las
    confirmaciones con motivo (cancelar, eliminar, dar de baja), que al enviarlas explican lo que falta.
  - Configuración usa la barra "N cambios sin guardar" de ADR 017, que solo aparece con cambios. El alta y la
    edición de prospecto se quedan como están en `main` (borrador guardado y barra fija). En los tres casos
    prevaleció `main` al integrar.
  - La revisión de duplicados del prospecto (al salir de Teléfono/Nombre) usa su propia transición: antes
    deshabilitaba "Crear prospecto" en el `mousedown` del clic y el clic se perdía.
- **Aviso de inactividad**: un diálogo modal con cuenta regresiva en lugar de un toast que desaparecía. Mientras
  está abierto, mover el mouse o hacer scroll ya no cuenta como actividad: solo "Seguir conectado" (o actividad en
  otra pestaña) mantiene la sesión; si nadie responde, se cierra y el login dice "Cerramos tu sesión por
  inactividad". El servidor suma al plazo los 30 s con los que limita las escrituras de `last_active_at`; sin ese
  margen, responder en los últimos segundos encontraba la sesión ya cerrada.
- **Esquinas Apple**: ya estaban con `corner-shape: superellipse(1.7)` y radios ×1.53. Una auditoría en Chromium
  de todas las páginas, menús, hojas, selects y toasts no encontró ningún elemento redondeado sin superelipse (las
  cápsulas y círculos siguen redondos a propósito). Safari (incluido todo navegador en iPhone) y Firefox aún no
  soportan `corner-shape`: ven los mismos radios como arcos normales y lo tomarán solos cuando lo soporten. Un
  sustituto con máscaras SVG recortaría sombras, anillos y el foco, así que no se agregó.
- **Recuperar contraseña**: el flujo (ADR 014) funciona; en producción faltan `RESEND_API_KEY` y `EMAIL_FROM`
  (dominio verificado en Resend). Sin ellas el login sigue diciendo "pide a un administrador". Es configuración,
  no código.

## Consecuencias

- Migración `0015_phone_change_requests` (después de las 0013 y 0014 de `main`).
