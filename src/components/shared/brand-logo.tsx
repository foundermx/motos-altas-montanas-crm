import Image from "next/image";

import { branding } from "@/lib/branding";
import { cn } from "@/lib/utils";

type Props = { size?: number; className?: string; priority?: boolean };

/** Square brand mark (from `NEXT_PUBLIC_BRAND_LOGO`). Rendered on a white tile so it reads on dark surfaces. */
export function BrandLogo({ size = 32, className, priority }: Props) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <Image
        src={branding.logoSrc}
        alt={branding.appName}
        width={size}
        height={size}
        priority={priority}
      />
    </span>
  );
}
