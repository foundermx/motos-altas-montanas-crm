import type { Metadata } from "next";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPendingPhoneChange } from "@/features/phone-changes/queries/phone-change-lookups";
import { canSetOwnPhoneDirectly } from "@/features/phone-changes/services/phone-rules";
import { ChangePasswordForm } from "@/features/profile/components/change-password-form";
import { ProfileForm, type ProfilePhoneAccess } from "@/features/profile/components/profile-form";
import { getOwnWhatsappPhone } from "@/features/profile/queries/get-own-whatsapp-phone";
import { can } from "@/lib/permissions/can";
import { ROLE_LABELS } from "@/lib/permissions/roles";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

export const metadata: Metadata = { title: "Mi perfil" };

/** Own profile: available to every active member, no extra permission required. */
export default async function ProfilePage() {
  const ctx = await requireTenantContextOrRedirect();
  const whatsappPhone = await getOwnWhatsappPhone(ctx);
  let phoneAccess: ProfilePhoneAccess = { mode: "free" };
  if (!canSetOwnPhoneDirectly(ctx, whatsappPhone)) {
    const pending = await getPendingPhoneChange(ctx, ctx.userId);
    phoneAccess = {
      mode: "locked",
      pendingRequest: pending
        ? { requestedPhone: pending.requestedPhone, createdAt: pending.createdAt.toISOString() }
        : null,
    };
  } else if (!can(ctx, "profile:change_phone")) {
    phoneAccess = { mode: "captureOnce" };
  }

  return (
    <>
      <AppHeader title="Mi perfil" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader description="Tus datos personales y credenciales de acceso." />
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Datos personales</CardTitle>
              <CardDescription>
                Tu nombre se muestra en prospectos, seguimientos y en la bitácora de actividad. Tu
                WhatsApp es para recibir avisos del CRM.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ProfileForm
                user={{
                  name: ctx.user.name,
                  email: ctx.user.email,
                  whatsappPhone,
                }}
                roleLabel={ROLE_LABELS[ctx.role]}
                branchName={ctx.branchName}
                phoneAccess={phoneAccess}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Contraseña</CardTitle>
              <CardDescription>
                Necesitas tu contraseña actual para definir una nueva.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChangePasswordForm />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
