"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { SubmitButton } from "@/components/shared/submit-button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { acceptInvite } from "../actions/accept-invite";

const MIN_LENGTH = 8;

/** First password of an invited member; signs them in right away. */
export function AcceptInviteForm({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<{
    field: "password" | "confirm" | "form";
    text: string;
  } | null>(null);

  function submit() {
    if (password.length < MIN_LENGTH) {
      setError({ field: "password", text: `Usa al menos ${MIN_LENGTH} caracteres` });
      return;
    }
    if (password !== confirm) {
      setError({ field: "confirm", text: "Las contraseñas no coinciden" });
      return;
    }
    startTransition(async () => {
      const result = await acceptInvite({ token, password });
      if (result.status === "error") {
        const field = result.error.fieldErrors?.password?.[0];
        setError(
          field
            ? { field: "password", text: field }
            : { field: "form", text: result.error.message },
        );
        return;
      }
      router.replace("/");
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onChange={() => setError(null)}
      className="flex flex-col gap-5"
      noValidate
    >
      {/* For password managers: which account this password belongs to. */}
      <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
      <Field data-invalid={error?.field === "password"}>
        <FieldLabel htmlFor="invite-password" data-required>
          Crea tu contraseña
        </FieldLabel>
        <Input
          id="invite-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={error?.field === "password"}
          autoFocus
        />
        <FieldDescription>Mínimo {MIN_LENGTH} caracteres. Solo tú la conoces.</FieldDescription>
        {error?.field === "password" ? <FieldError>{error.text}</FieldError> : null}
      </Field>
      <Field data-invalid={error?.field === "confirm"}>
        <FieldLabel htmlFor="invite-confirm" data-required>
          Repite la contraseña
        </FieldLabel>
        <Input
          id="invite-confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={error?.field === "confirm"}
        />
        {error?.field === "confirm" ? <FieldError>{error.text}</FieldError> : null}
      </Field>
      {error?.field === "form" ? <FieldError>{error.text}</FieldError> : null}
      <SubmitButton pending={pending}>Entrar al CRM</SubmitButton>
    </form>
  );
}
