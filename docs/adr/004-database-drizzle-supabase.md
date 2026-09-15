# ADR 004 — Drizzle como source of truth, Supabase como infraestructura

- El schema vive en `src/db/schema/*` (casing `snake_case`), las migraciones en `drizzle/migrations` (git).
  Nunca se modifica la estructura desde el dashboard de Supabase.
- Driver `postgres` (postgres-js) con `prepare: false` para compatibilidad con el pooler de Supabase (PgBouncer).
  `DATABASE_URL` para runtime; `DATABASE_URL_MIGRATIONS` (conexión directa) opcional para drizzle-kit.
- Desarrollo local con Docker (`docker-compose.yml`, puerto 5433) para no depender de Supabase.
- Supabase Storage se añadirá solo cuando exista una necesidad de archivos; el dominio no depende de la plataforma.
