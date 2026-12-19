"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

import { NAV_ICONS, type NavIconKey } from "./nav-icons";

type Tab = { title: string; href: string; icon: NavIconKey };

/** Pages with their own fixed bar at the bottom: the lead's actions, the form's Guardar. */
const OWN_BAR = /^\/prospects\/[^/]+/;

/**
 * Bottom bar on phones: the four daily pages and "+" in the middle. `isTeam`: managers get their
 * team instead of the product list. The rest of the menu stays in the side sheet.
 */
export function MobileNav({ isTeam, canCreate }: { isTeam: boolean; canCreate: boolean }) {
  const pathname = usePathname();
  if (OWN_BAR.test(pathname)) return null;

  const tabs: Tab[] = [
    { title: "Hoy", href: "/", icon: "dashboard" },
    { title: "Prospectos", href: "/prospects", icon: "prospects" },
    { title: "Pipeline", href: "/pipeline", icon: "pipeline" },
    isTeam
      ? { title: "Equipo", href: "/users", icon: "users" }
      : { title: "Catálogo", href: "/products", icon: "products" },
  ];
  const item = ({ title, href, icon }: Tab) => {
    const Icon = NAV_ICONS[icon];
    const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs",
          active ? "font-semibold" : "text-muted-foreground",
        )}
      >
        <span
          className={cn(
            "flex h-7 w-12 items-center justify-center rounded-full",
            active && "bg-(image:--sidebar-active) text-(--primary-text)",
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        {title}
      </Link>
    );
  };

  return (
    <nav
      aria-label="Principal"
      className="bg-background/80 fixed inset-x-0 bottom-0 z-30 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-stretch border-t px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      {tabs.slice(0, 2).map(item)}
      {canCreate ? (
        <Link
          href="/prospects/new"
          aria-label="Nuevo prospecto"
          className="bg-primary text-primary-foreground mx-2 flex size-12 shrink-0 items-center justify-center self-center rounded-full"
        >
          <Plus className="size-6" aria-hidden />
        </Link>
      ) : null}
      {tabs.slice(2).map(item)}
    </nav>
  );
}
