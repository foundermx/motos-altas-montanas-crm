"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  CircleCheckIcon,
  EyeIcon,
  EyeOffIcon,
  KeyRoundIcon,
  LockKeyholeIcon,
  MailIcon,
} from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import type { ActionError } from "@/lib/actions/action-result";
import {
  PASSWORD_RESET_CODE_LENGTH,
  PASSWORD_RESET_CODE_TTL_SECONDS,
  PASSWORD_RESET_RESEND_COOLDOWN_SECONDS,
} from "@/lib/auth/password-reset";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { requestPasswordReset } from "../actions/request-password-reset";
import { resetPasswordWithCode } from "../actions/reset-password-with-code";
import { verifyPasswordResetCode } from "../actions/verify-password-reset-code";
import {
  newPasswordFormSchema,
  passwordResetCodeFormSchema,
  passwordResetEmailFormSchema,
  type NewPasswordFormValues,
  type PasswordResetCodeFormValues,
  type PasswordResetEmailFormValues,
} from "../schemas/password-reset-schema";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** False when the deployment cannot send email: falls back to "ask an administrator". */
  enabled: boolean;
  /** Whatever was typed in the login email field. */
  initialEmail: string;
  /** Back to the login form with the email filled in. */
  onFinished: (email: string) => void;
  onCloseAutoFocus?: (event: Event) => void;
};

/** "¿Olvidaste tu contraseña?": email → code → new password, without leaving the login page. */
export function ForgotPasswordDialog({
  open,
  onOpenChange,
  enabled,
  initialEmail,
  onFinished,
  onCloseAutoFocus,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm" onCloseAutoFocus={onCloseAutoFocus}>
        {enabled ? (
          <ResetFlow initialEmail={initialEmail} onFinished={onFinished} />
        ) : (
          <ContactAdmin />
        )}
      </DialogContent>
    </Dialog>
  );
}

type Step =
  | { name: "email"; email: string }
  | { name: "code"; email: string; sentAt: number; resendIn: number }
  | { name: "password"; email: string; code: string; sentAt: number }
  | { name: "done"; email: string };

/** Mounted with the dialog content, so every opening starts again at the email step. */
function ResetFlow({
  initialEmail,
  onFinished,
}: {
  initialEmail: string;
  onFinished: (email: string) => void;
}) {
  const [step, setStep] = useState<Step>({ name: "email", email: initialEmail });

  switch (step.name) {
    case "email":
      return (
        <EmailStep
          initialEmail={step.email}
          onSent={(email) =>
            setStep({
              name: "code",
              email,
              sentAt: Date.now(),
              resendIn: PASSWORD_RESET_RESEND_COOLDOWN_SECONDS,
            })
          }
        />
      );
    case "code":
      return (
        <CodeStep
          key={step.sentAt}
          email={step.email}
          resendIn={step.resendIn}
          onResent={() =>
            setStep({
              ...step,
              sentAt: Date.now(),
              resendIn: PASSWORD_RESET_RESEND_COOLDOWN_SECONDS,
            })
          }
          onChangeEmail={() => setStep({ name: "email", email: step.email })}
          onVerified={(code) =>
            setStep({ name: "password", email: step.email, code, sentAt: step.sentAt })
          }
        />
      );
    case "password":
      return (
        <PasswordStep
          email={step.email}
          code={step.code}
          onBack={() => {
            const elapsed = Math.floor((Date.now() - step.sentAt) / 1000);
            setStep({
              name: "code",
              email: step.email,
              sentAt: step.sentAt,
              resendIn: Math.max(0, PASSWORD_RESET_RESEND_COOLDOWN_SECONDS - elapsed),
            });
          }}
          onDone={() => setStep({ name: "done", email: step.email })}
        />
      );
    case "done":
      return <DoneStep onContinue={() => onFinished(step.email)} />;
  }
}

function StepHeader({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <DialogHeader className="items-center text-center">
      <span className="bg-primary/15 mb-2 flex size-14 items-center justify-center rounded-2xl text-(--primary-text)">
        <Icon className="size-7" />
      </span>
      <DialogTitle className="text-2xl font-bold">{title}</DialogTitle>
      <DialogDescription className="text-base text-balance">{children}</DialogDescription>
    </DialogHeader>
  );
}

function EmailStep({
  initialEmail,
  onSent,
}: {
  initialEmail: string;
  onSent: (email: string) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const form = useForm<PasswordResetEmailFormValues>({
    resolver: zodResolver(passwordResetEmailFormSchema),
    defaultValues: { email: initialEmail },
  });

  function onSubmit(values: PasswordResetEmailFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await requestPasswordReset(values);
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors) setServerError(result.error);
        return;
      }
      onSent(result.data.email);
    });
  }

  return (
    <>
      <StepHeader icon={KeyRoundIcon} title="Recupera tu acceso">
        Escribe el correo con el que inicias sesión y te enviaremos un código para crear una
        contraseña nueva.
      </StepHeader>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
        <Controller
          control={form.control}
          name="email"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="reset-email">Correo electrónico</FieldLabel>
              <Input
                id="reset-email"
                type="email"
                autoComplete="email"
                placeholder="tu@correo.com"
                className="h-12"
                autoFocus
                {...field}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        <FormError error={serverError} />
        <SubmitButton pending={pending} size="lg" className="w-full">
          Enviar código
        </SubmitButton>
      </form>
    </>
  );
}

function CodeStep({
  email,
  resendIn,
  onResent,
  onChangeEmail,
  onVerified,
}: {
  email: string;
  resendIn: number;
  onResent: () => void;
  onChangeEmail: () => void;
  onVerified: (code: string) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [resending, startResend] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const secondsLeft = useCountdown(resendIn);
  const form = useForm<PasswordResetCodeFormValues>({
    resolver: zodResolver(passwordResetCodeFormSchema),
    defaultValues: { code: "" },
  });

  function onSubmit(values: PasswordResetCodeFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await verifyPasswordResetCode({ email, code: values.code });
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors) setServerError(result.error);
        return;
      }
      onVerified(values.code.replace(/\s/g, ""));
    });
  }

  function resend() {
    setServerError(null);
    startResend(async () => {
      const result = await requestPasswordReset({ email });
      if (result.status === "error") {
        setServerError(result.error);
        return;
      }
      toast.success("Te enviamos un código nuevo");
      onResent();
    });
  }

  return (
    <>
      <StepHeader icon={MailIcon} title="Revisa tu correo">
        Si <span className="text-foreground font-medium break-all">{email}</span> tiene una cuenta,
        te enviamos un código de {PASSWORD_RESET_CODE_LENGTH} dígitos. Vence en{" "}
        {Math.round(PASSWORD_RESET_CODE_TTL_SECONDS / 60)} minutos.
      </StepHeader>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
        <Controller
          control={form.control}
          name="code"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="reset-code">Código</FieldLabel>
              <Input
                id="reset-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={PASSWORD_RESET_CODE_LENGTH + 4}
                placeholder={"0".repeat(PASSWORD_RESET_CODE_LENGTH)}
                className="h-14 text-center text-2xl font-semibold tracking-[0.4em] tabular-nums md:text-2xl"
                autoFocus
                {...field}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.error ? (
                <FieldError>{fieldState.error.message}</FieldError>
              ) : (
                <FieldDescription>¿No llega? Revisa la carpeta de spam.</FieldDescription>
              )}
            </Field>
          )}
        />
        <FormError error={serverError} />
        <SubmitButton pending={pending} size="lg" className="w-full">
          Validar código
        </SubmitButton>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
        <button
          type="button"
          onClick={onChangeEmail}
          className="text-muted-foreground hover:text-foreground min-h-11 underline-offset-4 hover:underline"
        >
          Cambiar correo
        </button>
        <button
          type="button"
          onClick={resend}
          disabled={secondsLeft > 0 || resending}
          className="min-h-11 font-medium text-(--primary-text) underline-offset-4 hover:underline disabled:pointer-events-none disabled:opacity-60"
        >
          {secondsLeft > 0 ? `Reenviar código en ${secondsLeft} s` : "Reenviar código"}
        </button>
      </div>
    </>
  );
}

/** Seconds left from `from` down to 0, ticking once per second. */
function useCountdown(from: number): number {
  const [left, setLeft] = useState(from);
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(id);
  }, [left]);
  return left;
}

function PasswordStep({
  email,
  code,
  onBack,
  onDone,
}: {
  email: string;
  code: string;
  onBack: () => void;
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<NewPasswordFormValues>({
    resolver: zodResolver(newPasswordFormSchema),
    defaultValues: { password: "", confirm: "" },
  });

  function onSubmit(values: NewPasswordFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await resetPasswordWithCode({ email, code, password: values.password });
      if (result.status === "error") {
        // A wrong/expired code at this point is not something the user can fix in this form.
        const passwordErrors = result.error.fieldErrors?.password;
        if (passwordErrors) applyFieldErrors(form.setError, result.error);
        else setServerError(result.error);
        return;
      }
      onDone();
    });
  }

  const type = showPassword ? "text" : "password";
  return (
    <>
      <StepHeader icon={LockKeyholeIcon} title="Crea tu nueva contraseña">
        Al guardarla se cerrará tu sesión en todos los dispositivos.
      </StepHeader>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
        {/* Lets password managers save the new password under the right account. */}
        <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
        <FieldGroup>
          <Controller
            control={form.control}
            name="password"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="reset-password">Nueva contraseña</FieldLabel>
                <InputGroup className="bg-card h-12">
                  <InputGroupInput
                    id="reset-password"
                    type={type}
                    autoComplete="new-password"
                    autoFocus
                    {...field}
                    aria-invalid={fieldState.invalid}
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-sm"
                      className="rounded-md"
                      aria-label={showPassword ? "Ocultar contraseñas" : "Mostrar contraseñas"}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
                {fieldState.error ? (
                  <FieldError>{fieldState.error.message}</FieldError>
                ) : (
                  <FieldDescription>Mínimo 8 caracteres.</FieldDescription>
                )}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="confirm"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="reset-password-confirm">Confirmar contraseña</FieldLabel>
                <Input
                  id="reset-password-confirm"
                  type={type}
                  autoComplete="new-password"
                  className="h-12"
                  {...field}
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
        </FieldGroup>
        <FormError error={serverError} />
        <SubmitButton pending={pending} size="lg" className="w-full">
          Guardar contraseña
        </SubmitButton>
      </form>
      <button
        type="button"
        onClick={onBack}
        className="text-muted-foreground hover:text-foreground min-h-11 text-sm underline-offset-4 hover:underline"
      >
        Volver al código
      </button>
    </>
  );
}

function DoneStep({ onContinue }: { onContinue: () => void }) {
  return (
    <>
      <StepHeader icon={CircleCheckIcon} title="Contraseña actualizada">
        Ya puedes iniciar sesión con tu nueva contraseña.
      </StepHeader>
      <DialogFooter className="sm:justify-stretch">
        <Button size="lg" className="w-full" onClick={onContinue}>
          Iniciar sesión
        </Button>
      </DialogFooter>
    </>
  );
}

/** Deployments without an email provider: passwords are reset by an admin or branch manager. */
function ContactAdmin() {
  return (
    <>
      <StepHeader icon={KeyRoundIcon} title="Recupera tu acceso">
        Pide a un administrador, o al gerente de tu sucursal, que te asigne una contraseña nueva
        desde Usuarios. Al entrar puedes cambiarla en tu perfil.
      </StepHeader>
      <DialogFooter className="sm:justify-stretch">
        <DialogClose asChild>
          <Button className="w-full">Entendido</Button>
        </DialogClose>
      </DialogFooter>
    </>
  );
}
