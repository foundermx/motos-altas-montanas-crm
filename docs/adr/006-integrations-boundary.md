# ADR 006 — Integraciones externas tras una interfaz

WhatsApp y cualquier proveedor externo se integran mediante `src/lib/integrations/<proveedor>/` con una interfaz
(`WhatsAppProvider`) seleccionada por variable de entorno (`WHATSAPP_PROVIDER`, por defecto `none`).
Fase 1 no envía mensajes: expone un deep link manual `wa.me` (claramente etiquetado como acción manual) y las
alertas de seguimiento se resuelven dentro del CRM (agenda del día, vencidos). Integrar un proveedor real requiere
credenciales, plantillas aprobadas y reglas del proveedor; nada de eso vive en el core.
