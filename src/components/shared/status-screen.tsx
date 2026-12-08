import type { LucideIcon } from "lucide-react";

import { BrandLogo } from "@/components/shared/brand-logo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Props = {
  icon: LucideIcon;
  /** Small eyebrow above the title, e.g. "Error 404". */
  code: string;
  title: string;
  description: string;
  /** Call to action rendered below the text (a full-width button). */
  children: React.ReactNode;
};

/**
 * Full-screen status page (404, 403…): brand logo and a white card on the warm `--shell`
 * backdrop shared with the login. Muted text sits on the card, so it takes the surface gray.
 */
export function StatusScreen({ icon: Icon, code, title, description, children }: Props) {
  return (
    <div className="flex min-h-svh items-center justify-center bg-(image:--shell) px-4 py-10">
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <BrandLogo size={96} priority />
        <Card className="w-full [--muted-foreground:var(--surface-muted-foreground)]">
          <CardHeader className="items-center text-center">
            <span className="bg-primary text-primary-foreground mx-auto mb-2 flex size-12 items-center justify-center rounded-xl">
              <Icon className="size-6" aria-hidden />
            </span>
            <p className="text-muted-foreground text-xs font-medium tracking-widest uppercase">
              {code}
            </p>
            <CardTitle className="text-xl">
              <h1>{title}</h1>
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </div>
    </div>
  );
}
