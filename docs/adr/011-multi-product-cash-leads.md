# 011 — Varias motos por lead, solo de contado

## Contexto

La parte 1 (ADR 009) dejó una sola moto por lead (`prospects.product_id`) y la "autorización especial" para
varias motos pendiente de definir. El cliente la definió así:

- Por defecto un lead lleva **una sola moto** (del catálogo).
- Con **financiamiento**, más de una moto o más de una unidad se considera fraudulento: no se permite.
- De **contado** sí: varios modelos (cotiza dos motos) o varias unidades (flotilla). Sin límite de motos, con un
  campo de cantidad por moto.
- No hace falta autorización: la regla depende solo del método de pago. (La autorización que sí existe es la del
  bloqueo por seguimientos vencidos, ADR 009.)

## Decisión

- Nueva tabla `prospect_products(tenant_id, prospect_id, product_id, quantity, position)`: todas las motos del
  lead con su cantidad. PK `(prospect_id, product_id)` (cada moto una vez; se ajusta la cantidad), FKs compuestas
  al prospecto (cascade) y al producto (restrict). La migración 0004 crea la tabla y copia la moto actual de
  cada prospecto como su única línea (1 unidad).
- `prospects.product_id` se mantiene como **moto principal** (línea `position = 0`), escrita en la misma
  transacción. Lista, pipeline, filtros, CSV, reglas de temperatura y bitácora siguen leyéndola sin joins extra.
- Reglas puras en `features/prospects/services/product-lines.ts`, compartidas por formulario y servidor: al menos
  una moto, sin repetir, cantidad entera 1–999 por línea, y **más de una unidad en total ⇒ método de pago
  "Contado"** (sin definir o financiado ⇒ error en `products`).
- Formulario: `ProductLinesField` (moto + cantidad por fila). "Agregar otra moto" solo se habilita con Contado.
- Métricas: un lead cuenta **una vez por cada moto que lleva** (conteo de interesados en el catálogo, filtro por
  moto en la lista). Lista y pipeline muestran la principal con "+N" (más modelos) o "×N" (más unidades).
- Bitácora: `prospect.updated` registra el cambio de `products` como texto legible ("Urbana 150 ×2, …").

## Consecuencias

- Migración aditiva: el código anterior sigue funcionando mientras se despliega.
- Si un lead de contado con varias motos cambia a financiado, no se puede guardar hasta dejar una sola moto
  (1 unidad): es intencional.
- El dashboard no tiene todavía una gráfica de unidades por moto; si se pide, se suma `quantity` de
  `prospect_products`.
