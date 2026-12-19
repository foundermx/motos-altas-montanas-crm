import Link from "next/link";

import { cn } from "@/lib/utils";

/** "3 prospectos interesados" → the list filtered by that moto (same scope, same count). */
export function InterestedLink({
  productId,
  count,
  className,
}: {
  productId: string;
  count: number;
  className?: string;
}) {
  const text = count === 1 ? "1 prospecto interesado" : `${count} prospectos interesados`;
  if (count === 0) {
    return <span className={cn("text-muted-foreground text-sm", className)}>{text}</span>;
  }
  return (
    <Link
      href={`/prospects?productId=${productId}`}
      className={cn("w-fit text-sm font-medium underline underline-offset-4", className)}
    >
      {text}
    </Link>
  );
}
