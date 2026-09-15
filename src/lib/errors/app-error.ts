/**
 * Explicit, classified application errors. Anything thrown in domain code that is *expected*
 * (validation, authz, not found, business rules) must be an AppError so `runAction` can map
 * it to a typed ActionResult without leaking internals.
 */
export type AppErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "BUSINESS_RULE"
  | "INTERNAL";

export type FieldErrors = Record<string, string[]>;

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly fieldErrors?: FieldErrors;

  constructor(
    code: AppErrorCode,
    message: string,
    options?: { fieldErrors?: FieldErrors; cause?: unknown },
  ) {
    super(message, options?.cause ? { cause: options.cause } : undefined);
    this.name = "AppError";
    this.code = code;
    this.fieldErrors = options?.fieldErrors;
  }

  static validation(message = "Datos inválidos", fieldErrors?: FieldErrors) {
    return new AppError("VALIDATION", message, { fieldErrors });
  }
  static unauthenticated(message = "Debes iniciar sesión") {
    return new AppError("UNAUTHENTICATED", message);
  }
  static forbidden(message = "No tienes permiso para realizar esta acción") {
    return new AppError("FORBIDDEN", message);
  }
  static notFound(entity = "Registro") {
    return new AppError("NOT_FOUND", `${entity} no encontrado`);
  }
  static conflict(message: string) {
    return new AppError("CONFLICT", message);
  }
  static businessRule(message: string, fieldErrors?: FieldErrors) {
    return new AppError("BUSINESS_RULE", message, { fieldErrors });
  }
  static internal(message = "Ocurrió un error inesperado", cause?: unknown) {
    return new AppError("INTERNAL", message, { cause });
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
