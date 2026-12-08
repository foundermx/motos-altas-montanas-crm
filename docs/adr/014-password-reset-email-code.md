# 014 — Recuperar contraseña desde el login con código por correo

## Contexto

"¿Olvidaste tu contraseña?" solo mostraba "pide a un administrador o a tu gerente". Un vendedor que no recordaba su
contraseña quedaba fuera hasta que alguien se la reasignara desde Usuarios. El cliente pidió el flujo de siempre:
llega un código, se valida y se crea una contraseña nueva. No había proveedor de correo.

## Decisión

- **Plugin `emailOTP` de Better Auth** (ya incluido en `better-auth`, sin dependencias nuevas), solo con el tipo
  `forget-password`: código de 6 dígitos, vence en 10 minutos, 3 intentos por código, `disableSignUp`. Constantes en
  `lib/auth/password-reset.ts`. Restablecer revoca todas las sesiones (`revokeSessionsOnPasswordReset`).
- **Tres Server Actions públicas** (`runPublicAction`: Zod → handler → `ActionResult`, sin tenant):
  `requestPasswordReset` → `verifyPasswordResetCode` → `resetPasswordWithCode`. Los endpoints HTTP del plugin (incluido el
  inicio de sesión sin contraseña `/sign-in/email-otp`) y el reset por enlace quedan bloqueados en
  `lib/auth/blocked-paths.ts` (proxy + hook de Better Auth). Así cada solicitud pasa por nuestras reglas:
  - Solo recibe código quien tiene una membresía activa en un tenant activo (misma regla que `getTenantContext`).
  - Respuesta idéntica exista o no el correo (sin enumeración de cuentas).
  - Máximo un correo por dirección cada 60 s, medido en la base (`verifications.expires_at`), no en memoria: funciona en
    serverless, donde el rate limit en memoria de Better Auth no protege (y no aplica a llamadas `auth.api.*`).
- **Correo con Resend** (proveedor del Marketplace de Vercel) por REST con `fetch`, detrás de
  `lib/integrations/email` como WhatsApp. Se activa con `RESEND_API_KEY` + `EMAIL_FROM` (dominio verificado). Sin ellas:
  en desarrollo el correo se imprime en la terminal; en producción el login muestra el aviso anterior (pedir a un
  administrador) en vez de un flujo que no puede entregar el código. El nombre en el correo es `NEXT_PUBLIC_APP_NAME`.
- **Auditoría**: `user.password_changed` con `metadata.method = "email_code"` en cada tenant donde la persona está activa.

## Consecuencias

- Producción necesita una cuenta de Resend con el dominio verificado (SPF/DKIM) y las dos variables en Vercel.
- El reset administrativo desde Usuarios sigue igual (para quien no tiene acceso a su correo).
- El e2e lee el código desde `verifications` (en dev no hay bandeja); por eso los códigos se guardan sin hash, igual que
  Better Auth guarda los tokens de sesión. Duran 10 minutos y son de un solo uso.
