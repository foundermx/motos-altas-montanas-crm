import { Motorbike, Scooter, Truck } from "lucide-react";

import type { ProductType } from "@/db/schema/products";
import { cn } from "@/lib/utils";

type Pictured = {
  id: string;
  name: string;
  type: ProductType | null;
  photoUpdatedAt: Date | null;
};

/** The version in the URL lets the browser keep the photo forever and still see a new one. */
export function productPhotoUrl(p: Pick<Pictured, "id" | "photoUpdatedAt">): string | null {
  return p.photoUpdatedAt ? `/api/products/${p.id}/photo?v=${p.photoUpdatedAt.getTime()}` : null;
}

const SILHOUETTES = { motorcycle: Motorbike, scooter: Scooter, work: Truck } as const;

/** Photo of the moto, or the silhouette of its type. Old products without type go by their name. */
export function ProductPicture({
  product,
  src,
  className,
}: {
  product: Pictured;
  /** Overrides the stored photo (form preview); `null` forces the silhouette. */
  src?: string | null;
  className?: string;
}) {
  const url = src === undefined ? productPhotoUrl(product) : src;
  const type = product.type ?? (/scooter|motoneta/i.test(product.name) ? "scooter" : "motorcycle");
  const Icon = SILHOUETTES[type];
  return (
    <span
      className={cn(
        "flex items-center justify-center overflow-hidden rounded-xl bg-(--tint) text-(--primary-text)",
        className,
      )}
      aria-hidden={url ? undefined : true}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, already shrunk, per tenant
        <img src={url} alt={product.name} className="size-full object-cover" />
      ) : (
        <Icon className="size-1/2" strokeWidth={1.25} />
      )}
    </span>
  );
}
