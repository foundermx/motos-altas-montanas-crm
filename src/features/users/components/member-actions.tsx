"use client";

import {
  ArrowRightLeft,
  KeyRound,
  Link2,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  UserX,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BranchOption } from "@/features/branches/queries/get-branches";
import type { Role } from "@/lib/permissions/roles";

import { createInvite } from "../actions/create-invite";
import { setMembershipActive } from "../actions/set-membership-active";
import type { UserListItem } from "../queries/list-users";
import type { PortfolioTarget } from "../services/split-portfolio";
import { HandOverDialog } from "./hand-over-dialog";
import { InviteLinkDialog, type InviteShare } from "./invite-link-dialog";
import { MembershipEditSheet } from "./membership-edit-sheet";
import { ResetPasswordDialog } from "./reset-password-dialog";

/** Row + UI capabilities computed server-side with the same rules the actions enforce. */
export type UserRow = UserListItem & {
  isSelf: boolean;
  canEdit: boolean;
  canToggle: boolean;
  canResetPassword: boolean;
};

export type MemberActionOptions = {
  assignableRoles: Role[];
  branches: BranchOption[];
  /** Active sellers who can receive someone's leads. */
  transferCandidates: PortfolioTarget[];
};

/** Everything that can be done with a member: the same menu in the list and on their page. */
export function MemberActions({
  user,
  as = "menu",
  assignableRoles,
  branches,
  transferCandidates,
}: MemberActionOptions & { user: UserRow; as?: "menu" | "page" }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState<"edit" | "reset" | "baja" | "transfer" | null>(null);
  const [invite, setInvite] = useState<InviteShare | null>(null);
  const close = () => setOpen(null);

  if (!user.canEdit && !user.canToggle && !user.canResetPassword) return null;
  // Someone who never came in has no password of their own yet.
  const canInvite = user.canEdit && user.isActive && !user.lastSeenAt;
  const canTransfer = user.canToggle && user.activeProspectCount + user.pendingFollowUpCount > 0;

  function reactivate() {
    startTransition(async () => {
      const result = await setMembershipActive({ id: user.membershipId, isActive: true });
      if (result.status === "error") toast.error(result.error.message);
      else toast.success(`${user.name} volvió a tener acceso`);
      router.refresh();
    });
  }

  function newInvite() {
    startTransition(async () => {
      const result = await createInvite({ id: user.membershipId });
      if (result.status === "error") toast.error(result.error.message);
      else
        setInvite({
          name: user.name,
          url: result.data.url,
          phone: user.whatsappPhone,
          emailed: false,
        });
    });
  }

  const member = { membershipId: user.membershipId, userId: user.userId, name: user.name };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {as === "menu" ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Acciones de ${user.name}`}
              disabled={pending}
            >
              <MoreHorizontal />
            </Button>
          ) : (
            <Button variant="outline" disabled={pending}>
              Acciones
              <MoreHorizontal />
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {user.canEdit ? (
            <DropdownMenuItem onSelect={() => setOpen("edit")}>
              <Pencil />
              Editar
            </DropdownMenuItem>
          ) : null}
          {canInvite ? (
            <DropdownMenuItem onSelect={newInvite}>
              <Link2 />
              Enlace de invitación
            </DropdownMenuItem>
          ) : null}
          {user.canResetPassword ? (
            <DropdownMenuItem onSelect={() => setOpen("reset")}>
              <KeyRound />
              Restablecer contraseña
            </DropdownMenuItem>
          ) : null}
          {canTransfer ? (
            <DropdownMenuItem onSelect={() => setOpen("transfer")}>
              <ArrowRightLeft />
              Pasar cartera
            </DropdownMenuItem>
          ) : null}
          {user.canToggle ? (
            <>
              <DropdownMenuSeparator />
              {user.isActive ? (
                <DropdownMenuItem variant="destructive" onSelect={() => setOpen("baja")}>
                  <UserX />
                  Dar de baja
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={reactivate}>
                  <RotateCcw />
                  Reactivar
                </DropdownMenuItem>
              )}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <MembershipEditSheet
        open={open === "edit"}
        onOpenChange={(o) => !o && close()}
        membership={{
          id: user.membershipId,
          name: user.name,
          email: user.email,
          role: user.role,
          branchId: user.branchId,
          branchName: user.branchName,
          whatsappPhone: user.whatsappPhone,
          isSelf: user.isSelf,
        }}
        assignableRoles={assignableRoles}
        branches={branches}
      />
      <ResetPasswordDialog
        open={open === "reset"}
        onOpenChange={(o) => !o && close()}
        target={{
          id: user.membershipId,
          name: user.name,
          email: user.email,
          isSelf: user.isSelf,
        }}
      />
      {open === "baja" || open === "transfer" ? (
        <HandOverDialog
          mode={open}
          member={member}
          candidates={transferCandidates}
          onClose={close}
        />
      ) : null}
      <InviteLinkDialog invite={invite} onClose={() => setInvite(null)} />
    </>
  );
}
