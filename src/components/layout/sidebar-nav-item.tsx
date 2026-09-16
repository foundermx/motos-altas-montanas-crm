"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";

import { NAV_ICONS, type NavIconKey } from "./nav-icons";

export function SidebarNavItem({
  title,
  href,
  icon,
}: {
  title: string;
  href: string;
  icon: NavIconKey;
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
    </SidebarMenuItem>
  );
}
