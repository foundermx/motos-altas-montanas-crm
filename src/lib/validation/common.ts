import { z } from "zod";

/** Shared Zod primitives so every feature validates the same way. */

export const uuidSchema = z.uuid({ error: "Identificador inválido" });

/** Better Auth user ids are opaque strings (not UUIDs). */
export const userIdSchema = z.string().trim().min(1, "Usuario requerido").max(64);

export const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

export const requiredTrimmed = (max: number, label = "Campo") =>
  z.string().trim().min(1, `${label} es requerido`).max(max, `Máximo ${max} caracteres`);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Correo inválido" }));

export const optionalEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.email({ error: "Correo inválido" }).nullable())
  .nullable()
  .optional();

/** Phones are stored as typed; only length + charset are validated. */
export const optionalPhoneSchema = z
  .string()
  .trim()
  .max(30, "Máximo 30 caracteres")
  .regex(/^[0-9+()\-\s.]*$/, "Teléfono inválido")
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const colorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Usa un color hexadecimal, ej. #22c55e");

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(25),
});
export type PaginationInput = z.infer<typeof paginationSchema>;

/** Accepts ISO strings or Date and yields a Date. */
export const dateSchema = z.coerce.date({ error: "Fecha inválida" });

export const dateRangeSchema = z
  .object({
    from: dateSchema,
    to: dateSchema,
  })
  .refine((r) => r.from <= r.to, { message: "El rango de fechas es inválido", path: ["to"] });

export const periodPresetSchema = z.enum(["today", "week", "month", "custom"]);
export type PeriodPreset = z.infer<typeof periodPresetSchema>;
