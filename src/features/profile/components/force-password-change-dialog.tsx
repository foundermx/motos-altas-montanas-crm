"use client";

import { LogOut } from "lucide-react";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { signOut } from "@/features/auth/actions/sign-out";

import { ChangePasswordForm } from "./change-password-form";

/**
 * Blocking modal shown by the app shell while `ctx.user.mustChangePassword` is set (identity
 * created or reset by an admin with a generic password). It cannot be dismissed: the only ways
 * out are changing the password (the shell re-renders without it) or signing out.
 */
export function ForcePasswordChangeDialog() {
  const [pending, startTransition] = useTransition();

  return (
    <Dialog open>
      <DialogContent
        className="sm:max-w-md"
        showCloseButton={false}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Actualiza tu contraseña</DialogTitle>
          <DialogDescription>
            Tu acceso se creó con una contraseña genérica. Define una contraseña propia para
            continuar.
          </DialogDescription>
        </DialogHeader>
        <ChangePasswordForm
          variant="dialog"
          secondaryAction={
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground"
              disabled={pending}
              onClick={() => startTransition(() => signOut())}
            >
              <LogOut />
              Cerrar sesión
            </Button>
          }
        />
      </DialogContent>
    </Dialog>
  );
}
