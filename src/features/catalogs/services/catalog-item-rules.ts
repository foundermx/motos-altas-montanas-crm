import { AppError } from "@/lib/errors/app-error";

export type CatalogItemLike = { id: string; isActive: boolean };

/** At least one active item per catalog type must remain (forms need something to pick). */
export function assertCanDeactivateCatalogItem(
  itemsOfType: readonly CatalogItemLike[],
  itemId: string,
): void {
  const item = itemsOfType.find((i) => i.id === itemId);
  if (!item) throw AppError.notFound("Elemento de catálogo");
  if (!item.isActive) return;
  const remainingActive = itemsOfType.filter((i) => i.isActive && i.id !== itemId).length;
  if (remainingActive === 0) {
    throw AppError.businessRule("Debe quedar al menos un elemento activo en este catálogo.");
  }
}
