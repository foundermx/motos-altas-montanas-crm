"use client";

import { ChevronsUpDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { BrandLogo } from "@/components/shared/brand-logo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { switchTenant } from "@/features/tenants/actions/switch-tenant";

type Props = {
  tenant: { id: string; name: string };
  memberships: Array<{ tenantId: string; tenantName: string }>;
};

export function TenantSwitcher({ tenant, memberships }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const canSwitch = memberships.length > 1;

  function onSelect(tenantId: string) {
    if (tenantId === tenant.id) return;
    startTransition(async () => {
      const result = await switchTenant({ tenantId });
      if (result.status === "error") {
        toast.error(result.error.message);
        return;
      }
      router.refresh();
    });
  }

  /**
   * Expanded: the brand mark is the header — a large centered logo above the tenant name,
   * matching the reference layout. Collapsed to the icon rail it shrinks to a 48px mark, the
   * smallest size at which the emblem still reads, centered over the nav items.
   */
  const trigger = (
    <SidebarMenuButton
      size="lg"
      className="data-[state=open]:bg-sidebar-accent short:gap-1 short:py-1.5 h-auto flex-col gap-2 py-3 group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:size-13! group-data-[collapsible=icon]:flex-row group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:py-0"
      disabled={pending}
    >
      <BrandLogo
        size={96}
        priority
        fluid
        className="short:max-w-14 w-full max-w-24 group-data-[collapsible=icon]:size-12! group-data-[collapsible=icon]:max-w-none"
      />
      <div className="grid w-full text-center text-sm leading-tight group-data-[collapsible=icon]:hidden">
        <span className="truncate font-semibold">{tenant.name}</span>
        <span className="text-sidebar-foreground/60 truncate text-xs">CRM</span>
      </div>
      {canSwitch ? (
        <ChevronsUpDown className="size-4 opacity-60 group-data-[collapsible=icon]:hidden" />
      ) : null}
    </SidebarMenuButton>
  );

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        {canSwitch ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel>Organizaciones</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {memberships.map((m) => (
                <DropdownMenuItem key={m.tenantId} onSelect={() => onSelect(m.tenantId)}>
                  {m.tenantName}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          trigger
        )}
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
