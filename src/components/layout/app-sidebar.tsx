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
import { SidebarNavItem } from "./sidebar-nav-item";
import { TenantSwitcher } from "./tenant-switcher";
import { UserMenu } from "./user-menu";

/** Server component: filters navigation by the actor's permissions before it reaches the client. */
export function AppSidebar({ ctx }: { ctx: TenantContext }) {
  const sections = NAV_SECTIONS.map((s) => ({
    ...s,
    items: s.items.filter((item) => can(ctx, item.permission)),
  })).filter((s) => s.items.length > 0);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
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
          <SidebarGroup key={section.label ?? i}>
            {section.label ? <SidebarGroupLabel>{section.label}</SidebarGroupLabel> : null}
            <SidebarGroupContent>
              <SidebarMenu>
                {section.items.map((item) => (
                  <SidebarNavItem
                    key={item.href}
                    title={item.title}
                    href={item.href}
                    icon={item.icon}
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
