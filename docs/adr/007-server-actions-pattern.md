# ADR 007 — Server Actions con `runAction` y `ActionResult`

Prioridad: Server Actions → (React Query solo si aporta) → Route Handlers solo con razón clara.
Toda action pasa por `runAction({ schema, permission, handler }, input)`: sesión → contexto de tenant → permiso →
Zod → handler → `ActionResult<T>` (`success | error{code,message,fieldErrors}`). Errores esperados son `AppError`
y se devuelven, no se lanzan al cliente; errores inesperados se registran con un id y se devuelven genéricos.
Los formularios usan react-hook-form + Zod en cliente para feedback inmediato, pero la validación que cuenta es la del servidor.
