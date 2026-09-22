import Image from "next/image";

import { branding } from "@/lib/branding";
import { cn } from "@/lib/utils";

type Props = {
  size?: number;
  className?: string;
  priority?: boolean;
  /**
   * Let the tile be sized by `className` instead of the inline `size` box, so it can grow
   * with its container (and shrink back via responsive utilities). `size` still drives the
   * intrinsic image dimensions Next needs to reserve space and pick a source.
   */
  fluid?: boolean;
};

/**
 * Square brand mark (from `NEXT_PUBLIC_BRAND_LOGO`). The asset is a cut-out PNG whose own
 * white outline traces the emblem, so it sits directly on the surface — no plate behind it.
 */
export function BrandLogo({ size = 32, className, priority, fluid }: Props) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        fluid && "aspect-square h-auto",
        className,
      )}
      style={fluid ? undefined : { width: size, height: size }}
    >
      <Image
        src={branding.logoSrc}
        alt={branding.appName}
        width={size}
        height={size}
        priority={priority}
        className={cn(fluid && "h-auto w-full object-contain")}
      />
    </span>
  );
}
