"use client";

import { Menu, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

import { NAV_ICONS, type NavIconKey } from "./nav-icons";

const ITEM = cn(
  "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs",
  // Five items, "Autorizaciones" among them, on a 360px phone.
  "max-[24.5rem]:text-[0.6875rem] max-[24.5rem]:tracking-tight",
);

type Tab = { title: string; href: string; icon: NavIconKey };

/** Pages with their own fixed bar at the bottom: the lead's actions, the form's Guardar. */
const OWN_BAR = /^\/prospects\/[^/]+/;

/**
 * Bottom bar on phones: the four daily pages and "+" in the middle. `isTeam`: managers get their
 * team instead of the product list. `isAdmin`: they decide rather than capture, so authorizations
 * take the place of the board and "Más" opens the whole menu (products, catalogs, settings…).
 */
export function MobileNav({
  isTeam,
  isAdmin,
  canCreate,
}: {
  isTeam: boolean;
  isAdmin: boolean;
  canCreate: boolean;
}) {
  const pathname = usePathname();
  const { openMobile, setOpenMobile } = useSidebar();
  if (OWN_BAR.test(pathname)) return null;

  const tabs: Tab[] = [
    { title: "Hoy", href: "/", icon: "dashboard" },
    { title: "Prospectos", href: "/prospects", icon: "prospects" },
    isAdmin
      ? { title: "Autorizaciones", href: "/authorizations", icon: "authorizations" }
      : { title: "Pipeline", href: "/pipeline", icon: "pipeline" },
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
        className={cn(ITEM, active ? "font-semibold" : "text-muted-foreground")}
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
      {canCreate && !isAdmin ? (
        <Link
          href="/prospects/new"
          aria-label="Nuevo prospecto"
          className="bg-primary text-primary-foreground mx-2 flex size-12 shrink-0 items-center justify-center self-center rounded-full"
        >
          <Plus className="size-6" aria-hidden />
        </Link>
      ) : null}
      {tabs.slice(2).map(item)}
      {isAdmin ? (
        <button
          type="button"
          onClick={() => setOpenMobile(true)}
          aria-haspopup="dialog"
          aria-expanded={openMobile}
          className={cn(ITEM, "text-muted-foreground")}
        >
          <span className="flex h-7 w-12 items-center justify-center">
            <Menu className="size-5" aria-hidden />
          </span>
          Más
        </button>
      ) : null}
    </nav>
  );
}
