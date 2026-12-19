import type { Metadata } from "next";
import Link from "next/link";

import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AcceptInviteForm } from "@/features/auth/components/accept-invite-form";
import { findInvite } from "@/features/users/services/invites";

export const metadata: Metadata = {
  title: "Invitación",
  robots: { index: false },
  // The link is the key: never leak it to another site.
  referrer: "no-referrer",
};

/** Where an invitation link lands. Only looks: the link is spent when the password is saved. */
export default async function InvitePage(props: PageProps<"/invite/[token]">) {
  const { token } = await props.params;
  const invite = await findInvite(token);

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-(image:--shell) px-4 py-10">
      <BrandLogo size={112} priority />
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{invite ? `Hola, ${invite.name}` : "Este enlace ya no sirve"}</CardTitle>
          <CardDescription>
            {invite
              ? `Te invitaron al CRM de ${invite.tenantName}. Entrarás con ${invite.email}.`
              : "Ya se usó o venció (duran 72 horas). Pide uno nuevo a quien te invitó."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {invite ? (
            <AcceptInviteForm token={token} email={invite.email} />
          ) : (
            <Button asChild variant="outline" className="w-full">
              <Link href="/login">Ir al inicio de sesión</Link>
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
