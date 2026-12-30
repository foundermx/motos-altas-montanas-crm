import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { BrandLogo } from "@/components/shared/brand-logo";
import { LoginForm } from "@/features/auth/components/login-form";
import { getSession } from "@/lib/auth/get-session";
import { safeNextPath } from "@/lib/auth/next-path";
import { branding } from "@/lib/branding";
import { isEmailDeliveryAvailable } from "@/lib/integrations/email";

export const metadata: Metadata = { title: "Iniciar sesión" };

/**
 * `?reason=idle`: `IdleGuard` (or the server) closed the session for inactivity.
 * `?next=`: the page that was being opened (a notice, a link), where signing in ends.
 */
const loginSearchSchema = z.object({
  reason: z.enum(["idle"]).optional().catch(undefined),
  next: z.string().max(2000).optional().catch(undefined),
});

export default async function LoginPage(props: PageProps<"/login">) {
  const search = loginSearchSchema.parse(await props.searchParams);
  const next = safeNextPath(search.next);
  const session = await getSession();
  if (session) redirect(next ?? "/");
  const { reason } = search;

  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:p-3">
      {/* Desktop: brand panel. Below lg it collapses into a soft glow + logo above the form. */}
      <aside className="relative hidden flex-col items-center justify-center gap-10 overflow-hidden rounded-4xl bg-(image:--shell) p-12 lg:flex">
        <BrandLogo size={320} priority fluid className="relative w-60 xl:w-80" />
        <div className="relative max-w-md text-center">
          <p className="text-3xl font-bold tracking-tight text-balance">{branding.appName}</p>
          <p className="mt-3 text-lg text-balance text-(--panel-muted-foreground)">
            Prospectos, seguimientos y ventas de todas tus sucursales en un solo lugar.
          </p>
        </div>
      </aside>

      <section className="relative flex flex-col items-center justify-center overflow-hidden px-4 py-10 sm:px-8 lg:py-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-24 h-96 bg-[radial-gradient(60%_60%_at_50%_40%,oklch(0.82_0.15_62/45%),transparent)] lg:hidden"
        />
        <div className="relative w-full max-w-sm">
          <BrandLogo size={144} priority className="mx-auto mb-8 flex lg:hidden" />
          <h1 className="text-center text-3xl font-bold tracking-tight lg:text-left lg:text-4xl">
            Iniciar sesión
          </h1>
          <p className="text-muted-foreground mt-2 text-center lg:text-left">
            Ingresa tus datos para continuar.
          </p>
          {reason === "idle" ? (
            <p
              role="status"
              className="bg-card/70 ring-foreground/10 mt-6 rounded-2xl px-4 py-3 text-sm ring-1"
            >
              Cerramos tu sesión por inactividad. Vuelve a iniciar sesión para continuar.
            </p>
          ) : null}
          <LoginForm
            className="mt-8"
            next={next}
            passwordResetEnabled={isEmailDeliveryAvailable()}
          />
        </div>
      </section>
    </div>
  );
}
