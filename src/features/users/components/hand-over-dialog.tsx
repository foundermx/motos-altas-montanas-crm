"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { SubmitButton } from "@/components/shared/submit-button";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { useDraftField } from "@/hooks/use-draft";

import { removeMember } from "../actions/remove-member";
import { setMembershipActive } from "../actions/set-membership-active";
import { loadUserWork, transferPortfolio } from "../actions/transfer-portfolio";
import { splitPortfolio, type PortfolioTarget } from "../services/split-portfolio";
import type { UserWork } from "../services/transfer-user-work";

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
/** "6 prospectos abiertos, 9 seguimientos pendientes y 1 autorización pendiente (se cancela)". */
function owned(work: UserWork): string {
  return new Intl.ListFormat("es-MX").format([
    plural(work.leads.length, "prospecto abierto", "prospectos abiertos"),
    plural(work.followUps, "seguimiento pendiente", "seguimientos pendientes"),
    ...(work.pendingRequests > 0
      ? [
          `${plural(work.pendingRequests, "autorización pendiente", "autorizaciones pendientes")} (se cancela)`,
        ]
      : []),
  ]);
}
/** Names shown per receiver in the preview; the rest is a number. */
const MAX_NAMES = 4;

type Mode = "baja" | "despido" | "transfer";

const COPY: Record<
  Mode,
  {
    title: (name: string) => string;
    description: string;
    done: (name: string) => string;
    confirm: string;
    confirmWithWork: string;
  }
> = {
  baja: {
    title: (name) => `Desactivar a ${name}`,
    description:
      "Pierde el acceso de inmediato. No se borra nada: su historial y sus ventas se conservan.",
    done: (name) => `${name} quedó de baja`,
    confirm: "Desactivar",
    confirmWithWork: "Reasignar y desactivar",
  },
  despido: {
    title: (name) => `Despedir a ${name}`,
    description:
      "Pierde el acceso de inmediato y se borra de la lista de usuarios. No se puede reactivar: si regresa, dale de alta otra vez con el mismo correo. Sus ventas y su historial se conservan con su nombre.",
    done: (name) => `Despediste a ${name}`,
    confirm: "Despedir",
    confirmWithWork: "Despedir",
  },
  transfer: {
    title: (name) => `Pasar la cartera de ${name}`,
    description:
      "Sus prospectos abiertos cambian de vendedor; los seguimientos pendientes van con ellos.",
    done: (name) => `Cartera de ${name} pasada`,
    confirm: "Pasar cartera",
    confirmWithWork: "Pasar cartera",
  },
};

type Props = {
  /** `baja` = deactivate and hand over; `despido` = for good, leads go to "Prospectos libres"; `transfer` = only hand over. */
  mode: Mode;
  member: { membershipId: string; userId: string; name: string };
  candidates: PortfolioTarget[];
  /** Same key as the `useDraftDialog` that opens it: who was picked survives a refresh. */
  draftKey: string;
  onClose: () => void;
};

/**
 * One step: what the member has in their name and who gets it (one seller, or several to share it),
 * with the exact split before confirming. Nothing is deleted. Mount it only while open.
 */
export function HandOverDialog({ mode, member, candidates, draftKey, onClose }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [work, setWork] = useState<UserWork | null>(null);
  const [chosen, setChosen] = useDraftField<string[]>(draftKey, "chosen", []);
  const [error, setError] = useState<string | null>(null);
  const copy = COPY[mode];
  /** A dismissal asks for nobody: managers hand the leads out later. */
  const picks = mode !== "despido";

  useEffect(() => {
    let stale = false;
    void loadUserWork({ id: member.membershipId }).then((r) => {
      if (stale) return;
      if (r.status === "success") setWork(r.data);
      else setError(r.error.message);
    });
    return () => {
      stale = true;
    };
  }, [member.membershipId]);

  const branches = new Set(work?.leads.map((l) => l.branchId));
  const options = candidates.filter(
    (c) =>
      c.userId !== member.userId &&
      (branches.size === 0 || (c.branchId !== null && branches.has(c.branchId))),
  );
  const targets = chosen.flatMap((id) => options.find((o) => o.userId === id) ?? []);
  const split = work ? splitPortfolio(work.leads, targets) : null;
  const hasWork = work !== null && (work.leads.length > 0 || work.followUps > 0);

  function confirm() {
    setError(null);
    startTransition(async () => {
      const target = { id: member.membershipId, transferTo: chosen };
      const result =
        mode === "baja"
          ? await setMembershipActive({ ...target, isActive: false })
          : mode === "despido"
            ? await removeMember({ id: member.membershipId })
            : await transferPortfolio(target);
      if (result.status === "error") {
        setError(result.error.message);
        return;
      }
      toast.success(
        `${copy.done(member.name)}${hasWork ? ` · ${plural(work!.leads.length, "prospecto", "prospectos")} a ${picks ? targets.map((t) => t.name).join(", ") : "Prospectos libres"}` : ""}`,
      );
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{copy.title(member.name)}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        {!work ? (
          error ? null : (
            <Skeleton className="h-32 w-full rounded-xl" />
          )
        ) : !hasWork ? (
          <p>No tiene prospectos abiertos ni seguimientos pendientes a su nombre.</p>
        ) : (
          <p className="border-primary/40 rounded-xl border bg-(--tint) px-4 py-3">
            <span className="font-medium">{member.name}</span> tiene {owned(work)}.
            {picks
              ? null
              : " Sus prospectos abiertos pasan a Prospectos libres, con sus seguimientos, para que un gerente, supervisor o administrador los asigne a otro vendedor."}
          </p>
        )}

        {!picks || !work || !hasWork ? null : options.length === 0 ? (
          <p>No hay otro vendedor activo en su sucursal. Da de alta o activa a uno primero.</p>
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-medium">
              ¿A quién se los pasas?{" "}
              <span className="text-muted-foreground font-normal">
                Elige a varios para repartir por igual.
              </span>
            </legend>
            <ul className="flex flex-col gap-2">
              {options.map((o) => {
                const checked = chosen.includes(o.userId);
                const gets = work.leads.filter((l) => split?.owners.get(l.id) === o.userId);
                return (
                  <li key={o.userId}>
                    <label
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 ${checked ? "border-primary/60 bg-(--tint)" : ""}`}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) =>
                          setChosen(
                            v === true
                              ? [...chosen, o.userId]
                              : chosen.filter((id) => id !== o.userId),
                          )
                        }
                      />
                      <UserAvatar name={o.name} className="size-8" />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{o.name}</span>
                        {checked ? (
                          <span className="text-muted-foreground block text-sm">
                            Recibe {plural(gets.length, "prospecto", "prospectos")}
                            {gets.length > 0
                              ? `: ${gets
                                  .slice(0, MAX_NAMES)
                                  .map((l) => l.name)
                                  .join(
                                    ", ",
                                  )}${gets.length > MAX_NAMES ? ` y ${gets.length - MAX_NAMES} más` : ""}`
                              : ""}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}
        {targets.length > 0 && split && split.orphans.length > 0 ? (
          <FieldError>
            {plural(split.orphans.length, "prospecto es", "prospectos son")} de otra sucursal: elige
            también a un vendedor de esa sucursal.
          </FieldError>
        ) : null}
        {error ? <FieldError>{error}</FieldError> : null}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <SubmitButton
            type="button"
            pending={pending}
            variant={mode === "transfer" ? "default" : "destructive"}
            disabled={
              !work || (picks && hasWork && (targets.length === 0 || split!.orphans.length > 0))
            }
            onClick={confirm}
          >
            {hasWork ? copy.confirmWithWork : copy.confirm}
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
