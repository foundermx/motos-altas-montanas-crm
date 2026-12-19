import { Motorbike, Scooter } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Silhouette of the moto. Products have no "type" column, so it is read from its name (same
 * best-effort idea as `interactionTypeIcon`): a hint with a neutral fallback, never a rule.
 * ponytail: two shapes; add a photo or type column when the catalog needs more.
 */
export function ProductSilhouette({ name, className }: { name: string; className?: string }) {
  const Icon = /scooter|motoneta|autom[aá]tica/i.test(name) ? Scooter : Motorbike;
  return (
    <span
      className={cn(
        "bg-muted text-muted-foreground flex items-center justify-center rounded-xl",
        className,
      )}
      aria-hidden
    >
      <Icon className="size-1/2" strokeWidth={1.25} />
    </span>
  );
}
