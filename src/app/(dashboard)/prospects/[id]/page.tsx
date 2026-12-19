import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { Suspense } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EntityActivityList } from "@/features/audit-log/components/entity-activity-list";
import { ProspectFollowUpsSection } from "@/features/follow-ups/components/prospect-follow-ups-section";
import { ProspectInteractionsSection } from "@/features/interactions/components/prospect-interactions-section";
import { LeadTabs } from "@/features/prospects/components/lead-tabs";
import { ProspectDetailActions } from "@/features/prospects/components/prospect-detail-actions";
import { ProspectInfoCards } from "@/features/prospects/components/prospect-info-cards";
import { ProspectQuickActions } from "@/features/prospects/components/prospect-quick-actions";
import { getProspectDetail } from "@/features/prospects/queries/get-prospect-detail";
import { productLabel } from "@/features/products/product-label";
import { formatFolio } from "@/features/prospects/prospect-labels";
import { getProspectFormOptions } from "@/features/prospects/queries/get-prospect-form-options";
import { isAppError } from "@/lib/errors/app-error";
import { can } from "@/lib/permissions/can";
import { canAccessRecord } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { fullName } from "@/lib/utils/format";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: "Prospecto" };

function SectionSkeleton({ title }: { title: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-2/3" />
      </CardContent>
    </Card>
  );
}

export default async function ProspectDetailPage(props: PageProps<"/prospects/[id]">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "prospects:view")) forbidden();

  const { id } = await props.params;
  if (!uuidSchema.safeParse(id).success) notFound();

  let prospect;
  try {
    prospect = await getProspectDetail(ctx, id);
  } catch (error) {
    if (isAppError(error) && error.code === "NOT_FOUND") notFound();
    throw error;
  }

  const name = fullName(prospect.firstName, prospect.lastName);
  const inScope = canAccessRecord(ctx, prospect);
  const canEdit = can(ctx, "prospects:update") && inScope;
  const capabilities = {
    canEdit,
    canAssign: can(ctx, "prospects:assign") && inScope,
    canTransfer: can(ctx, "prospects:transfer_branch") && inScope,
    canDelete: can(ctx, "prospects:delete") && inScope,
    canReopenConverted: can(ctx, "prospects:reopen_converted"),
    canCancelAny: can(ctx, "prospects:cancel_any"),
  };
  const options =
    canEdit || capabilities.canAssign || capabilities.canTransfer
      ? await getProspectFormOptions(ctx)
      : null;

  return (
    <>
      <AppHeader>
        <Button asChild variant="ghost" size="sm">
          <Link href="/prospects">
            <ChevronLeft />
            Prospectos
          </Link>
        </Button>
      </AppHeader>
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          leading={
            <UserAvatar name={name} className="size-14 [&_[data-slot=avatar-fallback]]:text-lg" />
          }
          title={`${formatFolio(prospect.folio)} · ${name}`}
          description={`${prospect.branch.name}${prospect.assignedUser ? ` · ${prospect.assignedUser.name}` : " · Sin asignar"}`}
          actions={
            options ? (
              <ProspectDetailActions
                prospect={{
                  id: prospect.id,
                  branchId: prospect.branchId,
                  assignedUserId: prospect.assignedUserId,
                  stageId: prospect.stageId,
                  fullName: name,
                  deleteAvailableAt: prospect.deleteAvailableAt.toISOString(),
                  deletableNow: prospect.deletableNow,
                  isConverted: prospect.isConverted,
                  hasContact: prospect.hasContact,
                }}
                initial={{
                  id: prospect.id,
                  firstName: prospect.firstName,
                  lastName: prospect.lastName ?? "",
                  phone: prospect.phone ?? "",
                  email: prospect.email ?? "",
                  contactMethodId: prospect.contactMethodId ?? "",
                  sourceId: prospect.sourceId ?? "",
                  products: prospect.products.map((p) => ({
                    productId: p.id,
                    quantity: String(p.quantity),
                  })),
                  currentProducts: prospect.products
                    .filter((p) => !p.isActive)
                    .map((p) => ({ value: p.id, label: `${productLabel(p)} (descontinuada)` })),
                  temperature: prospect.temperature,
                  expectedPurchaseDate: prospect.expectedPurchaseDate ?? "",
                  paymentMethod: prospect.paymentMethod ?? "",
                  paymentInstrument: prospect.paymentInstrument ?? "",
                  financingCompanyId: prospect.financingCompanyId ?? "",
                  creditStatus: prospect.creditStatus ?? "",
                  hasDownPayment: prospect.hasDownPayment,
                  notes: prospect.notes ?? "",
                }}
                options={options}
                currentUserId={ctx.userId}
                capabilities={capabilities}
              />
            ) : (
              <StatusBadge label={prospect.stage.name} color={prospect.stage.color} />
            )
          }
        />
        {canEdit ? (
          <Suspense
            fallback={
              <Skeleton className="mx-5 hidden h-11 w-full max-w-md rounded-full md:block" />
            }
          >
            <ProspectQuickActions prospect={prospect} />
          </Suspense>
        ) : null}
        <LeadTabs
          data={<ProspectInfoCards prospect={prospect} />}
          activity={
            <>
              <div className="grid gap-4 xl:grid-cols-2">
                <Suspense fallback={<SectionSkeleton title="Interacciones" />}>
                  <ProspectInteractionsSection prospectId={prospect.id} canEdit={canEdit} />
                </Suspense>
                <Suspense fallback={<SectionSkeleton title="Seguimientos" />}>
                  <ProspectFollowUpsSection prospectId={prospect.id} canEdit={canEdit} />
                </Suspense>
              </div>

              {can(ctx, "activity_log:view") ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Historial de cambios</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Suspense fallback={<Skeleton className="h-24 w-full" />}>
                      <EntityActivityList entityType="prospect" entityId={prospect.id} limit={20} />
                    </Suspense>
                  </CardContent>
                </Card>
              ) : null}
            </>
          }
        />
      </div>
    </>
  );
}
