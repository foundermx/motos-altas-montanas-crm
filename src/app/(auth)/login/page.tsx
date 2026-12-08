import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BrandLogo } from "@/components/shared/brand-logo";
import { LoginForm } from "@/features/auth/components/login-form";
import { getSession } from "@/lib/auth/get-session";
import { branding } from "@/lib/branding";
import { isEmailDeliveryAvailable } from "@/lib/integrations/email";

export const metadata: Metadata = { title: "Iniciar sesión" };

/** Warm blurred light behind the logo, like the glow at the top of the mobile mockup. */
const GLOW =
  "pointer-events-none absolute blur-3xl bg-[radial-gradient(40%_60%_at_25%_30%,oklch(0.8_0.16_55/55%),transparent),radial-gradient(45%_55%_at_75%_25%,oklch(0.85_0.13_75/50%),transparent),radial-gradient(50%_60%_at_50%_80%,oklch(0.75_0.17_45/35%),transparent)]";

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect("/");

  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:p-3">
      {/* Desktop: brand panel. Below lg it collapses into the glow + logo above the form. */}
      <aside className="relative hidden flex-col items-center justify-center gap-10 overflow-hidden rounded-4xl bg-(image:--shell) p-12 lg:flex">
        <div aria-hidden className={`${GLOW} inset-0`} />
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
          className={`${GLOW} inset-x-0 -top-24 h-96 [mask-image:linear-gradient(black_50%,transparent)] lg:hidden`}
        />
        <div className="relative w-full max-w-sm">
          <BrandLogo size={144} priority className="mx-auto mb-8 flex lg:hidden" />
          <h1 className="text-center text-3xl font-bold tracking-tight lg:text-left lg:text-4xl">
            Iniciar sesión
          </h1>
          <p className="text-muted-foreground mt-2 text-center lg:text-left">
            Ingresa tus datos para continuar.
          </p>
          <LoginForm className="mt-8" passwordResetEnabled={isEmailDeliveryAvailable()} />
        </div>
      </section>
    </div>
  );
}
