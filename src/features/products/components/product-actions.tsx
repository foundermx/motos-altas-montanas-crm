"use client";

import { MoreHorizontal, Pencil, Power, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useDraftOpen } from "@/hooks/use-draft";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { setProductActive } from "../actions/set-product-active";
import type { ProductListItem } from "../queries/list-products";
import { ProductFormSheet } from "./product-form-sheet";

/** What happens to the leads that carry the moto, said before it is taken out of the catalog. */
function deactivateText(interested: number): string {
  const who =
    interested === 0
      ? "Ningún prospecto tiene esta moto."
      : interested === 1
        ? "1 prospecto tiene esta moto y la seguirá viendo como Descontinuada."
        : `${interested} prospectos tienen esta moto. La seguirán viendo como Descontinuada.`;
  return `${who} No podrás asignarla a prospectos nuevos. Puedes reactivarla cuando quieras.`;
}

/** Editar and Desactivar/Reactivar, as a "…" menu (lists) or as buttons (detail page). */
export function ProductActions({
  product,
  currency,
  brands,
  as = "menu",
  className,
}: {
  product: ProductListItem;
  currency: string;
  brands: string[];
  as?: "menu" | "buttons";
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const draftKey = `product:${product.id}:edit`;
  const [editing, setEditing] = useDraftOpen(draftKey);
  const [toggling, setToggling] = useState(false);
  const { isActive } = product;

  function toggle() {
    startTransition(async () => {
      const result = await setProductActive({ id: product.id, isActive: !isActive });
      if (result.status === "error") toast.error(result.error.message);
      else toast.success(isActive ? "Moto desactivada" : "Moto reactivada");
      setToggling(false);
      router.refresh();
    });
  }
  // Reactivating loses nothing: one click, no dialog.
  const onToggle = isActive ? () => setToggling(true) : toggle;

  return (
    <>
      {as === "menu" ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className={className}
              aria-label={`Acciones de ${product.name}`}
              disabled={pending}
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setEditing(true)}>
              <Pencil />
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onToggle} variant={isActive ? "destructive" : "default"}>
              {isActive ? <Power /> : <RotateCcw />}
              {isActive ? "Desactivar" : "Reactivar"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <div className={className}>
          <Button variant="outline" onClick={() => setEditing(true)} disabled={pending}>
            <Pencil />
            Editar
          </Button>
          <Button
            variant={isActive ? "destructive" : "default"}
            onClick={onToggle}
            disabled={pending}
          >
            {isActive ? <Power /> : <RotateCcw />}
            {isActive ? "Desactivar" : "Reactivar"}
          </Button>
        </div>
      )}
      <ProductFormSheet
        open={editing}
        onOpenChange={setEditing}
        product={product}
        currency={currency}
        brands={brands}
        draftKey={draftKey}
      />
      <ConfirmDialog
        open={toggling}
        onOpenChange={setToggling}
        title={`¿Desactivar ${product.name}?`}
        description={deactivateText(product.interestedCount)}
        confirmLabel="Desactivar"
        destructive
        pending={pending}
        onConfirm={toggle}
      />
    </>
  );
}
