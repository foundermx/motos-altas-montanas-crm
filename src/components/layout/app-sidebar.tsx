import { getReminderCounts } from "@/features/follow-ups/queries/get-reminder-counts";
import { countPendingPhoneChanges } from "@/features/phone-changes/queries/list-phone-changes";
import { countPendingExceptions } from "@/features/prospect-exceptions/queries/list-exceptions";
import { countUnassignedProspects } from "@/features/prospects/queries/count-unassigned-prospects";
import { can } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarRail,
} from "@/components/ui/sidebar";

import { NAV_SECTIONS } from "./nav-config";
import { SidebarNavItem, type NavBadge } from "./sidebar-nav-item";
import { TenantSwitcher } from "./tenant-switcher";
import { UserMenu } from "./user-menu";

/** Server component: filters navigation by the actor's permissions before it reaches the client. */
export async function AppSidebar({ ctx }: { ctx: TenantContext }) {
  const sections = NAV_SECTIONS.map((s) => ({
    ...s,
    items: s.items.filter((item) => can(ctx, item.permission)),
  })).filter((s) => s.items.length > 0);

  // In-app reminders: overdue (red) or due-today (brand) counter on "Seguimientos".
  let reminderBadge: NavBadge | null = null;
  if (can(ctx, "follow_ups:manage")) {
    const counts = await getReminderCounts(ctx);
    if (counts.overdue > 0) {
      const n = counts.overdue;
      reminderBadge = {
        count: n,
        tone: "danger",
        label: n === 1 ? "1 seguimiento vencido" : `${n} seguimientos vencidos`,
      };
    } else if (counts.today > 0) {
      const n = counts.today;
      reminderBadge = {
        count: n,
        tone: "default",
        label: n === 1 ? "1 seguimiento hoy" : `${n} seguimientos hoy`,
      };
    }
  }

  // Pending requests for authorizers: prospect exceptions + WhatsApp number changes.
  let authorizationsBadge: NavBadge | null = null;
  const [pendingExceptions, pendingPhoneChanges] = await Promise.all([
    can(ctx, "prospects:authorize_exception") ? countPendingExceptions(ctx) : 0,
    can(ctx, "users:approve_phone_change") ? countPendingPhoneChanges(ctx) : 0,
  ]);
  const pending = pendingExceptions + pendingPhoneChanges;
  if (pending > 0) {
    authorizationsBadge = {
      count: pending,
      tone: "danger",
      label: pending === 1 ? "1 solicitud pendiente" : `${pending} solicitudes pendientes`,
    };
  }
  // Open leads without a seller, waiting for someone to hand them out.
  const free = can(ctx, "prospects:assign") ? await countUnassignedProspects(ctx) : 0;
  const freeBadge: NavBadge | null =
    free > 0
      ? {
          count: free,
          tone: "default",
          label: free === 1 ? "1 prospecto libre" : `${free} prospectos libres`,
        }
      : null;
  const badges: Record<string, NavBadge | null> = {
    "/follow-ups": reminderBadge,
    "/authorizations": authorizationsBadge,
    "/free-prospects": freeBadge,
  };

  return (
    <Sidebar collapsible="icon" className="bg-sidebar py-3">
      <SidebarHeader className="pb-2">
        <TenantSwitcher
          tenant={{ id: ctx.tenant.id, name: ctx.tenant.name }}
          memberships={ctx.memberships.map((m) => ({
            tenantId: m.tenantId,
            tenantName: m.tenantName,
          }))}
        />
      </SidebarHeader>
      <SidebarContent>
        {sections.map((section, i) => (
          <SidebarGroup key={section.label ?? i} className="short:py-0 gap-1 px-2 py-1">
            {section.label ? <SidebarGroupLabel>{section.label}</SidebarGroupLabel> : null}
            <SidebarGroupContent>
              <SidebarMenu className="group-data-[collapsible=icon]:gap-1">
                {section.items.map((item) => (
                  <SidebarNavItem
                    key={item.href}
                    title={item.title}
                    href={item.href}
                    icon={item.icon}
                    badge={badges[item.href] ?? null}
                  />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <UserMenu user={ctx.user} roleLabelKey={ctx.role} branchName={ctx.branchName} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
