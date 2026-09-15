"use client";

import { Building, ChevronsUpDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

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

  const trigger = (
    <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent" disabled={pending}>
      <div className="bg-primary text-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg">
        <Building className="size-4" />
      </div>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{tenant.name}</span>
        <span className="text-muted-foreground truncate text-xs">CRM</span>
      </div>
      {canSwitch ? <ChevronsUpDown className="ml-auto size-4" /> : null}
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
