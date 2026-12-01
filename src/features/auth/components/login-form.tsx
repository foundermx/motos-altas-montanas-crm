"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { signIn } from "@/features/auth/actions/sign-in";

export function LoginForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(signIn, null);

  useEffect(() => {
    if (state?.status === "success") {
      router.replace(state.data.redirectTo);
      router.refresh();
    }
  }, [state, router]);

  const fieldErrors = state?.status === "error" ? state.error.fieldErrors : undefined;
  const formError = state?.status === "error" && !fieldErrors ? state.error.message : null;

  return (
    <form action={formAction} className="space-y-6" noValidate>
      <FieldGroup>
        <Field data-invalid={!!fieldErrors?.email}>
          <FieldLabel htmlFor="email">Correo electrónico</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            autoFocus
            defaultValue={state?.email}
          />
          {fieldErrors?.email?.[0] ? <FieldError>{fieldErrors.email[0]}</FieldError> : null}
        </Field>
        <Field data-invalid={!!fieldErrors?.password}>
          <FieldLabel htmlFor="password">Contraseña</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
          {fieldErrors?.password?.[0] ? <FieldError>{fieldErrors.password[0]}</FieldError> : null}
        </Field>
      </FieldGroup>
      {formError ? (
        <p role="alert" className="text-destructive text-sm">
          {formError}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Spinner /> : null}
        Iniciar sesión
      </Button>
    </form>
  );
}
