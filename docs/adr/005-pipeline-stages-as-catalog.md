# ADR 005 — Etapas de pipeline como catálogo con categoría semántica

Las etapas (`pipeline_stages`) son editables por tenant (nombre, color, orden, activa, por defecto) — M08.
Cada etapa tiene una `category` fija (`new | contacted | interested | follow_up | not_interested | converted`)
que usan el embudo y las métricas (interesados, en seguimiento, no interesados, convertidos, tasa de conversión).
Así el cliente renombra/colorea estados sin romper reportes, y otro tenant puede tener un pipeline distinto.
Cambiar un prospecto a una etapa `converted` fija `converted_at`; salir de ella lo limpia.
