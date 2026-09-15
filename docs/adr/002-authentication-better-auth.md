# ADR 002 — Autenticación con Better Auth (solo identidad)

**Decisión.** Better Auth (email + password, sesiones en DB, cookies vía `nextCookies`) responde *quién es el usuario*.
No se usa Supabase Auth. No se usan los plugins `organization`/`admin` de Better Auth para no mezclar tenancy ni
roles con la capa de identidad: la relación usuario ↔ tenant ↔ rol ↔ sucursal pertenece al dominio (`memberships`).

- Sin registro público: `/api/auth/sign-up/*` se bloquea en `proxy.ts`; los administradores crean usuarios desde el
  CRM (`auth.api.signUpEmail` en servidor, `autoSignIn: false`). Contraseñas administradas con `setUserPassword`
  (hash del contexto interno de Better Auth).
- `proxy.ts` solo hace checks optimistas por cookie; la autorización real ocurre en `requireTenantContext`/`runAction`.
- Ids de usuario son `text` (generados por Better Auth); el resto del dominio usa `uuid`.
