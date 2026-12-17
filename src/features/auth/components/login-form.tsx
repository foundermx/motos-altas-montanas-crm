"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { signIn } from "@/features/auth/actions/sign-in";
import { cn } from "@/lib/utils";

import { ForgotPasswordDialog } from "./forgot-password-dialog";

export function LoginForm({
  className,
  passwordResetEnabled,
}: {
  className?: string;
  /** Self-service reset by emailed code (needs an email provider; see `lib/integrations/email`). */
  passwordResetEnabled: boolean;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(signIn, null);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const focusPasswordOnClose = useRef(false);

  useEffect(() => {
    if (state?.status === "success") {
      router.replace(state.data.redirectTo);
      router.refresh();
    } else if (state?.status === "error") {
      // The fields were inert while loading, so focus fell to <body>: hand it back where the fix goes.
      (state.error.fieldErrors?.email ? emailRef : passwordRef).current?.focus();
    }
  }, [state, router]);

  // After a successful sign-in the dashboard still has to load: keep the loader up until it does.
  const signedIn = state?.status === "success";
  const busy = pending || signedIn;
  const fieldErrors = state?.status === "error" ? state.error.fieldErrors : undefined;
  const formError = state?.status === "error" && !fieldErrors ? state.error.message : null;

  function openForgotPassword() {
    setForgotEmail(emailRef.current?.value.trim() ?? "");
    setForgotOpen(true);
  }

  /** After a reset: back to the form with the email filled in, ready for the new password. */
  function finishForgotPassword(email: string) {
    if (emailRef.current) emailRef.current.value = email;
    if (passwordRef.current) passwordRef.current.value = "";
    focusPasswordOnClose.current = true;
    setForgotOpen(false);
  }

  /** Radix returns focus to the link on close; after a reset, the password field is next. */
  function onForgotCloseAutoFocus(event: Event) {
    if (!focusPasswordOnClose.current) return;
    focusPasswordOnClose.current = false;
    event.preventDefault();
    passwordRef.current?.focus();
  }

  return (
    <>
      {/* The fields and the loader share one grid cell: the form keeps its height, so nothing jumps.
        The fields stay mounted (inert + transparent) so their values survive a failed attempt. */}
      <form action={formAction} className={cn("grid", className)} noValidate>
        <div
          inert={busy}
          className={cn(
            "col-start-1 row-start-1 space-y-5 transition-opacity duration-200 motion-reduce:transition-none",
            busy && "opacity-0",
          )}
        >
          <FieldGroup>
            <Field data-invalid={!!fieldErrors?.email}>
              <FieldLabel htmlFor="email">Correo electrónico</FieldLabel>
              <Input
                ref={emailRef}
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="tu@correo.com"
                className="h-12"
                aria-invalid={!!fieldErrors?.email}
                required
                autoFocus
                defaultValue={state?.email}
              />
              {fieldErrors?.email?.[0] ? <FieldError>{fieldErrors.email[0]}</FieldError> : null}
            </Field>
            <Field data-invalid={!!fieldErrors?.password}>
              <FieldLabel htmlFor="password">Contraseña</FieldLabel>
              <InputGroup className="bg-card h-12">
                <InputGroupInput
                  ref={passwordRef}
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  aria-invalid={!!fieldErrors?.password}
                  required
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-sm"
                    className="rounded-md"
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              {fieldErrors?.password?.[0] ? (
                <FieldError>{fieldErrors.password[0]}</FieldError>
              ) : null}
            </Field>
          </FieldGroup>

          <div className="flex flex-wrap items-center justify-between gap-x-4">
            {/* ponytail: native checkbox so the value posts even before hydration. Like the email, it
            comes back from the action: React resets uncontrolled fields after each attempt. */}
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                name="rememberMe"
                defaultChecked={state?.rememberMe ?? false}
                className="accent-primary size-4.5 cursor-pointer"
              />
              Recordarme
            </label>
            <button
              type="button"
              onClick={openForgotPassword}
              className="min-h-11 text-sm font-medium text-(--primary-text) underline-offset-4 hover:underline"
            >
              ¿Olvidaste tu contraseña?
            </button>
          </div>

          {formError ? (
            <p
              role="alert"
              className="bg-destructive/10 text-destructive rounded-lg px-4 py-3 text-sm font-medium"
            >
              {formError}
            </p>
          ) : null}

          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            Iniciar sesión
          </Button>
        </div>

        {/* Always mounted so screen readers announce the text as it changes. */}
        <div
          role="status"
          className="pointer-events-none col-start-1 row-start-1 flex items-center justify-center"
        >
          {busy ? <SignInProgress signedIn={signedIn} /> : null}
        </div>
      </form>
      {/* Outside the login <form>: the dialog has its own forms. */}
      <ForgotPasswordDialog
        open={forgotOpen}
        onOpenChange={setForgotOpen}
        enabled={passwordResetEnabled}
        initialEmail={forgotEmail}
        onFinished={finishForgotPassword}
        onCloseAutoFocus={onForgotCloseAutoFocus}
      />
    </>
  );
}

/** Shown in place of the fields while the credentials are checked and then while the dashboard loads. */
function SignInProgress({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="animate-in fade-in zoom-in-95 flex flex-col items-center gap-5 text-center duration-300 motion-reduce:animate-none">
      {/* Same orange tile as the status screens (components/shared/status-screen.tsx), with a soft halo. */}
      <span className="bg-primary text-primary-foreground ring-primary/15 flex size-14 items-center justify-center rounded-xl ring-8">
        <Spinner className="size-7" aria-hidden />
      </span>
      <div className="space-y-1">
        <p className="text-lg font-semibold">{signedIn ? "¡Bienvenido!" : "Iniciando sesión…"}</p>
        <p className="text-muted-foreground text-sm">
          {signedIn ? "Preparando tu panel…" : "Estamos verificando tus datos."}
        </p>
      </div>
    </div>
  );
}
