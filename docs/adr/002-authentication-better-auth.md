# ADR 002 — Autenticación con Better Auth (solo identidad)

**Decisión.** Better Auth (email + password, sesiones en DB, cookies vía `nextCookies`) responde _quién es el usuario_.
No se usa Supabase Auth. No se usan los plugins `organization`/`admin` de Better Auth para no mezclar tenancy ni
roles con la capa de identidad: la relación usuario ↔ tenant ↔ rol ↔ sucursal pertenece al dominio (`memberships`).

- Sin registro público: `/api/auth/sign-up/*` se bloquea en `proxy.ts`; los administradores crean usuarios desde el
  CRM (`auth.api.signUpEmail` en servidor, `autoSignIn: false`). Contraseñas administradas con `setUserPassword`
  (hash del contexto interno de Better Auth).
- `proxy.ts` solo hace checks optimistas por cookie; la autorización real ocurre en `requireTenantContext`/`runAction`.
- Ids de usuario son `text` (generados por Better Auth); el resto del dominio usa `uuid`.

**Propiedad de la identidad (auditoría 2026-09-16).** La identidad es global y las membresías por tenant, así que un
tenant solo puede mutar datos de identidad (contraseña, nombre) o adjuntar una identidad existente cuando esa identidad
no tiene membresías en otros tenants (`features/users/queries/identity-ownership.ts`). Si el correo pertenece a otra
organización, el alta devuelve un CONFLICT opaco. Compartir una persona entre tenants será un flujo de invitación con
consentimiento (SaaS). Además: sin `cookieCache` (la revocación de sesiones es inmediata) y el bloqueo de sign-up vive
también dentro de Better Auth (`hooks.before` rechaza `/sign-up/*` cuando hay `ctx.request`), no solo en `proxy.ts`.
