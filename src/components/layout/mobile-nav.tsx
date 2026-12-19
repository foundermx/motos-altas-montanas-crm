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

const HOY: Tab = { title: "Hoy", href: "/", icon: "dashboard" };
const PROSPECTS: Tab = { title: "Prospectos", href: "/prospects", icon: "prospects" };
const PIPELINE: Tab = { title: "Pipeline", href: "/pipeline", icon: "pipeline" };
const REQUESTS: Tab = { title: "Autorizaciones", href: "/authorizations", icon: "authorizations" };
const TEAM: Tab = { title: "Equipo", href: "/users", icon: "users" };
const PRODUCTS: Tab = { title: "Catálogo", href: "/products", icon: "products" };

/**
 * Whoever sells gets "+" in the middle; whoever runs the whole organization decides rather than
 * captures: authorizations take the place of the board and "Más" opens the rest of the menu.
 */
const TABS = {
  seller: [HOY, PROSPECTS, PIPELINE, PRODUCTS],
  manager: [HOY, PROSPECTS, PIPELINE, TEAM],
  supervisor: [HOY, REQUESTS, TEAM, PROSPECTS],
  admin: [HOY, PROSPECTS, REQUESTS, TEAM],
} satisfies Record<string, Tab[]>;

/** Bottom bar on phones: the daily pages of each kind of user. */
export function MobileNav({
  variant,
  canCreate,
  pendingRequests,
}: {
  variant: keyof typeof TABS;
  canCreate: boolean;
  /** Authorization requests waiting for an answer. */
  pendingRequests: number;
}) {
  const pathname = usePathname();
  const { openMobile, setOpenMobile } = useSidebar();
  if (OWN_BAR.test(pathname)) return null;

  const tabs: Tab[] = TABS[variant];
  const hasMore = variant === "supervisor" || variant === "admin";
  const item = ({ title, href, icon }: Tab) => {
    const Icon = NAV_ICONS[icon];
    const waiting = href === REQUESTS.href ? pendingRequests : 0;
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
            "relative flex h-7 w-12 items-center justify-center rounded-full",
            active && "bg-(image:--sidebar-active) text-(--primary-text)",
          )}
        >
          <Icon className="size-5" aria-hidden />
          {waiting > 0 ? (
            <span className="bg-destructive absolute -top-1 right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[0.6875rem] font-semibold text-white">
              {waiting > 99 ? "99+" : waiting}
              <span className="sr-only"> pendientes</span>
            </span>
          ) : null}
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
      {canCreate && !hasMore ? (
        <Link
          href="/prospects/new"
          aria-label="Nuevo prospecto"
          className="bg-primary text-primary-foreground mx-2 flex size-12 shrink-0 items-center justify-center self-center rounded-full"
        >
          <Plus className="size-6" aria-hidden />
        </Link>
      ) : null}
      {tabs.slice(2).map(item)}
      {hasMore ? (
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
