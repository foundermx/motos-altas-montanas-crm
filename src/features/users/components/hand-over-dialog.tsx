"use client";

import { CalendarClock, ShieldCheck, UsersRound } from "lucide-react";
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

import { setMembershipActive } from "../actions/set-membership-active";
import { loadUserWork, transferPortfolio } from "../actions/transfer-portfolio";
import { splitPortfolio, type PortfolioTarget } from "../services/split-portfolio";
import type { UserWork } from "../services/transfer-user-work";

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
/** Names shown per receiver in the preview; the rest is a number. */
const MAX_NAMES = 4;

type Props = {
  /** `baja` = deactivate and hand over; `transfer` = only hand over. */
  mode: "baja" | "transfer";
  member: { membershipId: string; userId: string; name: string };
  candidates: PortfolioTarget[];
  onClose: () => void;
};

/**
 * Two steps: what the member has in their name, then who gets it (one seller, or several to share
 * it) with the exact split before confirming. Nothing is deleted. Mount it only while open.
 */
export function HandOverDialog({ mode, member, candidates, onClose }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [work, setWork] = useState<UserWork | null>(null);
  const [step, setStep] = useState<1 | 2>(mode === "baja" ? 1 : 2);
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const baja = mode === "baja";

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
      const result = baja
        ? await setMembershipActive({
            id: member.membershipId,
            isActive: false,
            transferTo: chosen,
          })
        : await transferPortfolio({ id: member.membershipId, transferTo: chosen });
      if (result.status === "error") {
        setError(result.error.message);
        return;
      }
      toast.success(
        `${baja ? `${member.name} quedó de baja` : `Cartera de ${member.name} pasada`}${hasWork ? ` · ${plural(work!.leads.length, "prospecto", "prospectos")} a ${targets.map((t) => t.name).join(", ")}` : ""}`,
      );
      onClose();
      router.refresh();
    });
  }

  const confirmButton = (
    <SubmitButton
      type="button"
      pending={pending}
      variant={baja ? "destructive" : "default"}
      disabled={!work || (hasWork && (targets.length === 0 || split!.orphans.length > 0))}
      onClick={confirm}
    >
      {baja ? (hasWork ? "Pasar cartera y dar de baja" : "Dar de baja") : "Pasar cartera"}
    </SubmitButton>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {baja ? `Dar de baja a ${member.name}` : `Pasar la cartera de ${member.name}`}
          </DialogTitle>
          <DialogDescription>
            {step === 1
              ? "Pierde el acceso de inmediato. No se borra nada: su historial y sus ventas se conservan."
              : "¿A quién se los pasas? Elige a un vendedor, o a varios para repartir por igual."}
          </DialogDescription>
        </DialogHeader>

        {!work ? (
          error ? null : (
            <Skeleton className="h-32 w-full rounded-xl" />
          )
        ) : step === 1 ? (
          <div className="flex flex-col gap-2">
            <p className="font-medium">A su nombre tiene:</p>
            <ul className="divide-y">
              {[
                {
                  icon: UsersRound,
                  text: plural(work.leads.length, "prospecto activo", "prospectos activos"),
                },
                {
                  icon: CalendarClock,
                  text: plural(work.followUps, "seguimiento pendiente", "seguimientos pendientes"),
                },
                {
                  icon: ShieldCheck,
                  text: `${plural(work.pendingRequests, "autorización pendiente", "autorizaciones pendientes")}${work.pendingRequests > 0 ? " (se cancela)" : ""}`,
                },
              ].map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 py-2.5">
                  <Icon className="size-5 text-(--primary-text)" aria-hidden />
                  {text}
                </li>
              ))}
            </ul>
          </div>
        ) : !hasWork ? (
          <p className="text-muted-foreground">No tiene prospectos activos ni pendientes.</p>
        ) : options.length === 0 ? (
          <p>No hay otro vendedor activo en su sucursal. Da de alta o activa a uno primero.</p>
        ) : (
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
                        setChosen((c) =>
                          v === true ? [...c, o.userId] : c.filter((id) => id !== o.userId),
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
        )}
        {targets.length > 0 && split && split.orphans.length > 0 ? (
          <FieldError>
            {plural(split.orphans.length, "prospecto es", "prospectos son")} de otra sucursal: elige
            también a un vendedor de esa sucursal.
          </FieldError>
        ) : null}
        {error ? <FieldError>{error}</FieldError> : null}

        <DialogFooter>
          {step === 2 && baja ? (
            <Button variant="outline" onClick={() => setStep(1)} disabled={pending}>
              Atrás
            </Button>
          ) : (
            <Button variant="outline" onClick={onClose} disabled={pending}>
              Cancelar
            </Button>
          )}
          {step === 1 && hasWork ? (
            <Button onClick={() => setStep(2)}>Siguiente: pasar su cartera</Button>
          ) : (
            confirmButton
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
