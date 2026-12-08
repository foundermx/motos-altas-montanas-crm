import { AppError } from "@/lib/errors/app-error";

/**
 * Better Auth emailOTP / password error codes → messages for the login dialog.
 * Wrong code is a field error (retry in place); expired or burned codes need a new one.
 */
export function passwordResetErrorFromCode(code: string | undefined): AppError {
  switch (code) {
    case "INVALID_OTP":
    case "USER_NOT_FOUND":
      return AppError.validation("Código incorrecto", { code: ["Código incorrecto"] });
    case "OTP_EXPIRED":
      return AppError.businessRule("El código expiró. Pide uno nuevo.");
    case "TOO_MANY_ATTEMPTS":
      return AppError.businessRule("Demasiados intentos con este código. Pide uno nuevo.");
    case "PASSWORD_TOO_SHORT":
      return AppError.validation("La contraseña debe tener al menos 8 caracteres", {
        password: ["La contraseña debe tener al menos 8 caracteres"],
      });
    case "PASSWORD_TOO_LONG":
      return AppError.validation("Máximo 128 caracteres", { password: ["Máximo 128 caracteres"] });
    default:
      return AppError.businessRule("No se pudo validar el código. Pide uno nuevo.");
  }
}
