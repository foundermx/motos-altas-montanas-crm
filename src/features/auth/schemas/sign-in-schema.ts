import { z } from "zod";

import { emailSchema } from "@/lib/validation/common";

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "La contraseña es requerida").max(128),
});
export type SignInInput = z.infer<typeof signInSchema>;
