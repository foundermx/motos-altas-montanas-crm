# WhatsApp único por usuario — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que un número de WhatsApp solo pueda estar en una membresía por organización, y que el choque se vea
debajo del campo.

**Architecture:** Un índice único de Postgres sobre `tenant_id` y los últimos 10 dígitos del número.
`handleActionError` desenvuelve el `DrizzleQueryError` y convierte la violación de ese índice en un error del
campo `whatsappPhone`; los formularios ya muestran `fieldErrors` con `applyFieldErrors`.

**Tech Stack:** Drizzle 0.45 + drizzle-kit, Postgres (Supabase), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-16-unique-whatsapp-design.md`

## Global Constraints

- Nombre del índice: `memberships_tenant_whatsapp_unique`.
- Expresión: `nullif(right(regexp_replace(whatsapp_phone, '\D', '', 'g'), 10), '')`.
- Mensaje exacto: `Ese número de WhatsApp ya lo tiene otro usuario` (nunca nombra al otro usuario).
- Migración `0008`, solo aditiva. Nada a mano en la base; la base compartida de dev se migra solo con permiso del
  usuario.
- Sin dependencias nuevas. Commits convencionales en inglés, sin trailers de atribución, solo cuando el usuario lo pida.
- Cierre: `pnpm typecheck && pnpm lint && pnpm test` en verde (el e2e completo corre en el CI del PR a `main`).

## Review Focus

1. Mismo número con otro formato (`+52 1 271 225 3545` contra `271 225 3545`): debe chocar → Task 2, Step 3.
2. Varios usuarios sin número, o con un valor sin dígitos (`-`): no deben chocar → Task 2, Step 3.
3. Un usuario vuelve a guardar su propio número con otro formato: no choca consigo mismo → Task 2, Step 5c.
4. Crear un usuario con un número tomado: error bajo el campo, la identidad recién creada se borra (compensación
   que ya existe) y no sale correo de bienvenida → Task 2, Step 5d.
5. Entra un duplicado a prod antes del merge: la migración del deploy falla → Task 2, Step 6.

---

### Task 1: Convertir la violación del índice en un error del campo

**Files:**

- Modify: `src/db/schema/memberships.ts` (exportar el nombre del índice)
- Modify: `src/lib/actions/run-action.ts` (`handleActionError`)
- Create: `src/lib/actions/__tests__/run-action.test.ts`

**Interfaces:**

- Produces: `export const WHATSAPP_PHONE_UNIQUE = "memberships_tenant_whatsapp_unique"` en
  `src/db/schema/memberships.ts`. Task 2 lo usa como nombre del índice.

- [ ] **Step 1: Escribir el test que falla** (`vi.mock("server-only", () => ({}))`, como en los demás tests)

```ts
const pgError = (code: string, constraint_name: string) =>
  new DrizzleQueryError(
    "update ...",
    [],
    Object.assign(new Error("pg"), { code, constraint_name }),
  );

it("maps a duplicate WhatsApp number to the whatsappPhone field", () => {
  const message = "Ese número de WhatsApp ya lo tiene otro usuario";
  expect(handleActionError(pgError("23505", WHATSAPP_PHONE_UNIQUE))).toEqual({
    status: "error",
    error: { code: "CONFLICT", message, fieldErrors: { whatsappPhone: [message] } },
  });
});

it("unwraps Drizzle errors for any other unique violation", () => {
  expect(handleActionError(pgError("23505", "branches_tenant_id_name_unique"))).toEqual({
    status: "error",
    error: { code: "CONFLICT", message: "Ya existe un registro con esos datos" },
  });
});
```

- [ ] **Step 2: Correrlo y ver que falla**

Run: `pnpm vitest run src/lib/actions/__tests__/run-action.test.ts`
Expected: FAIL (hoy los dos casos salen con `code: "INTERNAL"`, y `WHATSAPP_PHONE_UNIQUE` no existe).

- [ ] **Step 3: Implementar**

En `handleActionError`, revisar `error.cause` cuando `error instanceof DrizzleQueryError` (de `drizzle-orm`) y
después aplicar las reglas `PgError` que ya existen. Un 23505 con `constraint_name === WHATSAPP_PHONE_UNIQUE`
devuelve `CONFLICT` con el mensaje exacto en `message` y en `fieldErrors.whatsappPhone`.

- [ ] **Step 4: Correrlo y ver que pasa**

Run: `pnpm vitest run src/lib/actions/__tests__/run-action.test.ts`
Expected: PASS (2 tests).

### Task 2: Índice único y migración 0008

**Files:**

- Modify: `src/db/schema/memberships.ts` (índice + comentario de `whatsappPhone`)
- Create (generado): `drizzle/migrations/0008_unique_whatsapp_phone.sql`, `meta/0008_snapshot.json`, entrada en
  `meta/_journal.json`

**Interfaces:**

- Consumes: `WHATSAPP_PHONE_UNIQUE` (Task 1).

- [ ] **Step 1: Declarar el índice** en el callback de la tabla:
      `uniqueIndex(WHATSAPP_PHONE_UNIQUE).on(t.tenantId, sql`…`)` con la expresión de Global Constraints. Dentro del
      template literal la regex va como `'\\D'` para que el SQL reciba `'\D'`. El comentario de la columna dice que el
      número es único por organización (últimos 10 dígitos), esté activa o no la membresía.

- [ ] **Step 2: Generar la migración**

Run: `pnpm db:generate --name unique_whatsapp_phone`
Expected: `0008_unique_whatsapp_phone.sql` contiene solo
`CREATE UNIQUE INDEX "memberships_tenant_whatsapp_unique" ON "memberships" USING btree ("tenant_id",nullif(right(regexp_replace("whatsapp_phone", '\D', '', 'g'), 10), ''));`
con una sola barra invertida.

- [ ] **Step 3: Probar la expresión en dev, solo lectura**

```sql
select v, nullif(right(regexp_replace(v, '\D', '', 'g'), 10), '') as n
from unnest(array['+52 1 271 225 3545', '271-225-3545', '2712253545', '-']) as v;
```

Expected: las tres primeras dan `2712253545`; `-` da `null`.

- [ ] **Step 4: Verificación completa**

Run: `pnpm typecheck && pnpm lint && pnpm test`
Expected: todo en verde.

- [ ] **Step 5: Probar en la app (solo con permiso del usuario: migra la base compartida de dev)**

`pnpm db:migrate`, y en http://localhost:3000 como `admin@demo.local`: (a) ponerle un número a `vendedor1`;
(b) el mismo número con otro formato a `vendedor2` → error bajo el campo; (c) `vendedor1` guarda su propio número
con otro formato en Mi perfil → se guarda; (d) crear un usuario con ese número → error bajo el campo y el usuario
no aparece en la lista. Al final, borrar los números de prueba.

- [ ] **Step 6: Antes del merge a `main`, contar duplicados en prod (solo lectura)**

```sql
select count(*) from (
  select 1 from memberships
  where nullif(right(regexp_replace(whatsapp_phone, '\D', '', 'g'), 10), '') is not null
  group by tenant_id, right(regexp_replace(whatsapp_phone, '\D', '', 'g'), 10)
  having count(*) > 1) d;
```

Expected: `0`. Si sale más, el usuario quita el duplicado desde Usuarios antes de mergear.

- [ ] **Step 7: Commit (solo cuando el usuario lo pida)**

```bash
git add src/db/schema/memberships.ts src/lib/actions/run-action.ts src/lib/actions/__tests__/run-action.test.ts \
  drizzle/migrations docs/superpowers
git commit -m "feat(users): make WhatsApp numbers unique per organization"
```
