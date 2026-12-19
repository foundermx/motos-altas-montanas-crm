import { z } from "zod";

import type { ProductType } from "@/db/schema/products";

import {
  optionalTrimmed,
  paginationSchema,
  requiredTrimmed,
  uuidSchema,
} from "@/lib/validation/common";

export const PRODUCT_MIN_YEAR = 1990;

/** Latest model year accepted: next year's models are announced ahead of time. */
export function productMaxYear(now = new Date()): number {
  return now.getFullYear() + 1;
}

/** Year: "" → null; otherwise an integer between 1990 and next year. */
export const productYearSchema = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((v, ctx): number | null => {
    if (v === null || v === undefined) return null;
    const s = typeof v === "number" ? String(v) : v.trim();
    if (s === "") return null;
    if (!/^\d{4}$/.test(s)) {
      ctx.addIssue({ code: "custom", message: "Año inválido" });
      return z.NEVER;
    }
    const n = Number(s);
    const max = productMaxYear();
    if (n < PRODUCT_MIN_YEAR || n > max) {
      ctx.addIssue({ code: "custom", message: `Usa un año entre ${PRODUCT_MIN_YEAR} y ${max}` });
      return z.NEVER;
    }
    return n;
  });

const PRICE_RE = /^\d{1,10}(?:[.,]\d{1,2})?$/;

/**
 * Price: "" → null; otherwise a non-negative decimal with up to 2 places, normalized to a
 * numeric string ("45000.00") so it round-trips through the `numeric(12,2)` column intact.
 */
export const productPriceSchema = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((v) => (typeof v === "number" ? String(v) : (v ?? "")))
  .transform((v) => v.trim().replace(/\s|\$/g, ""))
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || PRICE_RE.test(v), { message: "Precio inválido (máx. 2 decimales)" })
  .transform((v) => (v === null ? null : Number(v.replace(",", ".")).toFixed(2)))
  .refine((v) => v === null || Number(v) > 0, { message: "El precio debe ser mayor a 0" });

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  motorcycle: "Moto",
  scooter: "Scooter",
  work: "Trabajo",
};
const productTypeSchema = z.enum(
  Object.keys(PRODUCT_TYPE_LABELS) as [ProductType, ...ProductType[]],
  {
    error: "Elige el tipo",
  },
);

/** The browser sends it already shrunk (`shrinkPhoto`); this is the hard limit. */
export const MAX_PHOTO_BYTES = 400 * 1024;

/** `undefined` = unchanged, `null` = remove, a JPEG data URL = replace. Comes out as bytes. */
export const productPhotoSchema = z
  .string()
  .nullable()
  .optional()
  .transform((v, ctx): Buffer | null | undefined => {
    if (v === null || v === undefined) return v;
    const base64 = v.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1];
    const bytes = base64 ? Buffer.from(base64, "base64") : null;
    // The declared type is not enough: these are served back as an image.
    const isJpeg = bytes !== null && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (!bytes || !isJpeg || bytes.length > MAX_PHOTO_BYTES) {
      ctx.addIssue({ code: "custom", message: "La foto no es válida o pesa demasiado" });
      return z.NEVER;
    }
    return bytes;
  });

export const productFieldsSchema = z.object({
  name: requiredTrimmed(160, "Nombre"),
  type: productTypeSchema,
  brand: requiredTrimmed(80, "Marca"),
  model: optionalTrimmed(80),
  year: productYearSchema,
  price: productPriceSchema.refine((v) => v !== null, { message: "Precio es requerido" }),
  description: optionalTrimmed(2000),
  photo: productPhotoSchema,
});

export const createProductSchema = productFieldsSchema;
export type CreateProductInput = z.infer<typeof createProductSchema>;

export const updateProductSchema = productFieldsSchema.extend({ id: uuidSchema });
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export const setProductActiveSchema = z.object({ id: uuidSchema, isActive: z.boolean() });
export type SetProductActiveInput = z.infer<typeof setProductActiveSchema>;

/** URL filters for /products (server-parsed). */
export const productFiltersSchema = paginationSchema.extend({
  q: z.string().trim().max(120).optional().default(""),
  includeInactive: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === "1" || v === "true"),
});
export type ProductFilters = z.infer<typeof productFiltersSchema>;

/** Client-side form values (react-hook-form). Strings only; the server schema normalizes. */
export const productFormSchema = z.object({
  name: z.string().trim().min(1, "Nombre es requerido").max(160),
  type: z.string().min(1, "Elige el tipo"),
  brand: z.string().trim().min(1, "Elige la marca").max(80),
  model: z.string().trim().max(80).optional().default(""),
  // Same rules as the server, so the form explains them before sending.
  year: z
    .string()
    .trim()
    .superRefine((v, ctx) => {
      const r = productYearSchema.safeParse(v);
      if (!r.success) ctx.addIssue({ code: "custom", message: r.error.issues[0]!.message });
    }),
  price: z
    .string()
    .trim()
    .min(1, "Precio es requerido")
    .superRefine((v, ctx) => {
      const r = productPriceSchema.safeParse(v);
      if (!r.success) ctx.addIssue({ code: "custom", message: r.error.issues[0]!.message });
    }),
  description: z.string().trim().max(2000).optional().default(""),
});
export type ProductFormValues = z.input<typeof productFormSchema>;
