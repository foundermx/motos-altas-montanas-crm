"use client";

import {
  ArrowRightLeft,
  KeyRound,
  Link2,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Trash2,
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { BranchOption } from "@/features/branches/queries/get-branches";
import { useDraftDialog } from "@/hooks/use-draft";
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
  /** Dismiss for good (admin). */
  canRemove: boolean;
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
  // The open dialog comes back after a refresh with what was typed (never a password).
  const draftKey = `member:${user.membershipId}`;
  const [open, setOpen] = useDraftDialog<"edit" | "reset" | "baja" | "despido" | "transfer">(
    draftKey,
  );
  const [invite, setInvite] = useState<InviteShare | null>(null);
  const close = () => setOpen(null);

  if (!user.canEdit && !user.canToggle && !user.canResetPassword) {
    return as === "page" || user.isSelf ? null : <NoAccess />;
  }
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

  // A supervisor only hands over and deactivates: said on the row, not behind a "…".
  const direct = !user.canEdit && !user.canResetPassword;
  const size = as === "menu" ? "sm" : "default";

  return (
    <>
      {direct ? (
        <div className="inline-flex items-center justify-end gap-1">
          {canTransfer ? (
            <Button
              variant="ghost"
              size={as === "menu" ? "icon-sm" : "default"}
              aria-label={`Pasar cartera de ${user.name}`}
              title="Pasar cartera"
              // On a phone it is on the member's page: the row has room for one button.
              className={as === "menu" ? "@max-[36rem]:hidden" : undefined}
              onClick={() => setOpen("transfer")}
            >
              <ArrowRightLeft />
              {as === "page" ? "Pasar cartera" : null}
            </Button>
          ) : null}
          <Button
            variant="outline"
            size={size}
            disabled={pending}
            aria-label={`${user.isActive ? "Desactivar" : "Reactivar"} a ${user.name}`}
            onClick={() => (user.isActive ? setOpen("baja") : reactivate())}
          >
            {user.isActive ? "Desactivar" : "Reactivar"}
          </Button>
        </div>
      ) : (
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
                    Desactivar
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={reactivate}>
                    <RotateCcw />
                    Reactivar
                  </DropdownMenuItem>
                )}
              </>
            ) : null}
            {user.canRemove ? (
              <DropdownMenuItem variant="destructive" onSelect={() => setOpen("despido")}>
                <Trash2 />
                Despedir
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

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
        draftKey={draftKey}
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
      {open === "baja" || open === "despido" || open === "transfer" ? (
        <HandOverDialog
          mode={open}
          member={member}
          candidates={transferCandidates}
          draftKey={draftKey}
          onClose={close}
        />
      ) : null}
      <InviteLinkDialog invite={invite} onClose={() => setInvite(null)} />
    </>
  );
}

/** A row the actor can't change: a dash that says why, on hover or focus. */
function NoAccess() {
  const why = "Solo un administrador puede cambiar esta cuenta";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={why}
          className="text-muted-foreground inline-flex size-9 cursor-help items-center justify-center rounded-lg"
        >
          —
        </button>
      </TooltipTrigger>
      <TooltipContent>{why}</TooltipContent>
    </Tooltip>
  );
}
