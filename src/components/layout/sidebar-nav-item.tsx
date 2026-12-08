"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

import { NAV_ICONS, type NavIconKey } from "./nav-icons";

export type NavBadge = { count: number; tone: "default" | "danger" };

export function SidebarNavItem({
  title,
  href,
  icon,
  badge,
}: {
  title: string;
  href: string;
  icon: NavIconKey;
  badge?: NavBadge | null;
}) {
  const pathname = usePathname();
  const Icon = NAV_ICONS[icon];
  const active =
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={active}
        tooltip={title}
        className={cn(
          "text-sidebar-foreground short:h-9 h-10 gap-3 rounded-full px-3 text-[0.9375rem]",
          "hover:text-sidebar-accent-foreground transition-colors",
          // Active item reads as the reference's glass pill, in the AA-safe brand orange.
          "data-[active=true]:bg-(image:--sidebar-active) data-[active=true]:font-medium data-[active=true]:text-(--primary-text)",
          "data-[active=true]:shadow-(--sidebar-active-glow) data-[active=true]:ring-1 data-[active=true]:ring-(--sidebar-active-ring)",
          "data-[active=true]:[&>svg]:text-(--primary-text)",
          // Icon rail: a centered 44px circle. The title leaves the flow (sr-only keeps the link's
          // name) so the gap after the icon doesn't push it off-center.
          "short:group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:size-11! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0",
          "group-data-[collapsible=icon]:[&>span]:sr-only",
          "[&_svg]:size-5",
        )}
      >
        <Link href={href}>
          <Icon />
          <span>{title}</span>
        </Link>
      </SidebarMenuButton>
      {badge && badge.count > 0 ? (
        <SidebarMenuBadge
          className={cn(
            "rounded-full px-1.5 tabular-nums",
            badge.tone === "danger"
              ? "bg-destructive text-white"
              : "bg-sidebar-primary text-sidebar-primary-foreground",
          )}
          aria-label={
            badge.tone === "danger"
              ? `${badge.count} seguimientos vencidos`
              : `${badge.count} seguimientos hoy`
          }
        >
          {badge.count > 99 ? "99+" : badge.count}
        </SidebarMenuBadge>
      ) : null}
    </SidebarMenuItem>
  );
}
