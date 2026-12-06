"use client";

import { EyeIcon, EyeOffIcon, KeyRoundIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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

export function LoginForm({ className }: { className?: string }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(signIn, null);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (state?.status === "success") {
      router.replace(state.data.redirectTo);
      router.refresh();
    }
  }, [state, router]);

  // After a successful sign-in the dashboard still has to load: keep the button busy until it does.
  const busy = pending || state?.status === "success";
  const fieldErrors = state?.status === "error" ? state.error.fieldErrors : undefined;
  const formError = state?.status === "error" && !fieldErrors ? state.error.message : null;

  return (
    <form action={formAction} className={cn("space-y-5", className)} noValidate>
      <FieldGroup>
        <Field data-invalid={!!fieldErrors?.email}>
          <FieldLabel htmlFor="email">Correo electrónico</FieldLabel>
          <Input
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
          {fieldErrors?.password?.[0] ? <FieldError>{fieldErrors.password[0]}</FieldError> : null}
        </Field>
      </FieldGroup>

      <div className="flex flex-wrap items-center justify-between gap-x-4">
        {/* ponytail: native checkbox so the value posts even before hydration. Like the email, it
            comes back from the action: React resets uncontrolled fields after each attempt. */}
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            name="rememberMe"
            defaultChecked={state?.rememberMe ?? true}
            className="accent-primary size-4.5 cursor-pointer"
          />
          Recordarme
        </label>
        <ForgotPasswordDialog />
      </div>

      {formError ? (
        <p
          role="alert"
          className="bg-destructive/10 text-destructive rounded-lg px-4 py-3 text-sm font-medium"
        >
          {formError}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={busy} aria-busy={busy}>
        {busy ? <Spinner /> : null}
        {busy ? "Entrando…" : "Iniciar sesión"}
      </Button>
    </form>
  );
}

/**
 * There is no self-service reset (no email provider): passwords are reset by an admin, or by the
 * branch manager for sellers of their branch (`features/users/actions/reset-user-password.ts`).
 */
function ForgotPasswordDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="min-h-11 text-sm font-medium text-(--primary-text) underline-offset-4 hover:underline"
        >
          ¿Olvidaste tu contraseña?
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader className="items-center text-center">
          <span className="bg-primary/15 mb-2 flex size-14 items-center justify-center rounded-2xl text-(--primary-text)">
            <KeyRoundIcon className="size-7" />
          </span>
          <DialogTitle className="text-2xl font-bold">Recupera tu acceso</DialogTitle>
          <DialogDescription className="text-base text-balance">
            Pide a un administrador, o al gerente de tu sucursal, que te asigne una contraseña nueva
            desde Usuarios. Al entrar puedes cambiarla en tu perfil.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="sm:justify-stretch">
          <DialogClose asChild>
            <Button className="w-full">Entendido</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
