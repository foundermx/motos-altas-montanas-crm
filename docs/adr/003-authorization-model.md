# ADR 003 — Autorización centralizada

**Decisión.** Dos niveles, ambos en `src/lib/permissions`:

1. **Permisos gruesos** por rol (`ROLE_PERMISSIONS`, `can(actor, permission)`): si un rol puede ejecutar una acción.
2. **Scope de datos** (`getDataScope` → tenant | branch | own; `scopeCondition` produce el `WHERE` de Drizzle):
   qué filas ve. Admin y Gerente General: todo el tenant; Gerente de Sucursal: su sucursal; Vendedor: sus asignados.

Reglas: la UI solo oculta; cada action valida permiso y scope en servidor; los filtros reducen, nunca amplían
(`resolveBranchFilter`); registros fuera de scope se reportan como `NOT_FOUND`; dashboard y métricas reutilizan
`scopeCondition` para no duplicar lógica de autorización.
