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
        className="data-[active=true]:text-sidebar-primary data-[active=true]:[&>svg]:text-sidebar-primary"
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
