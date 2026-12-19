# 016 — Revisión de UI/UX (U1–U18)

## Contexto

Revisión de interfaz como vendedor y gerente de sucursal en computadora y celular (2026-12-19). Objetivo: menos
decoración, una jerarquía clara y menos pasos en las tareas diarias, sin cambiar reglas de negocio ni permisos. Las
decisiones marcadas como DECISIÓN las tomó el usuario ese día.

## Decisión

- **Superficies neutras** (U1): sin marco ni degradados en la app; naranja solo para la marca y los botones primarios.
- **Un formulario de contacto** (U7, U8): `ContactForm` registra una interacción o completa un seguimiento y, en la
  misma transacción, mueve la etapa sugerida y crea el próximo seguimiento (`services/log-contact.ts`,
  `services/schedule-follow-up.ts`). Qué resultados son "sin contacto" sale de su etapa en Catálogos, nunca del nombre.
- **Autorizaciones** (U5): aprobar es un clic con "Deshacer" (5 s en pantalla, 30 s en el servidor, solo quien aprobó y
  nunca si ya se usó). El gerente **no** autoriza sin una solicitud del vendedor.
- **"Sin tocar"** (U9): prospecto abierto sin contacto hace más de 7 días (`UNTOUCHED_DAYS`); igual para Calientes.
- **Seguimientos ajenos** (U15): el gerente ve "Recordar" en vez de "Completar" (un aviso por seguimiento y día).
  Reprogramar y Cancelar siguen en el menú. Es una regla de pantalla: el servidor sigue aceptando completarlos.
- **Colores por categoría** (U12): etapas, resultados y temperaturas usan tokens fijos (`--stage-*`, `--temp-*`). Se
  quitaron los selectores de color de Catálogos; los colores guardados se conservan pero no se usan.
- **Último acceso** (U17): `memberships.last_seen_at` (migración 0013), porque las sesiones se borran al salir.
- **Cotizar** (U18): abre WhatsApp con el mensaje listo; no guarda nada.

## Pendiente

- Foto de producto: hoy es una silueta según el nombre; una foto real necesita columna y almacenamiento de archivos.
- "Lo pensará" y "Número equivocado" no existen como resultados: se agregan en Catálogos → Resultados (el segundo con
  "Lleva a la etapa" = Nuevo, para que cuente como sin contacto).
