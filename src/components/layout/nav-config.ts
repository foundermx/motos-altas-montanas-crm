import type { Permission } from "@/lib/permissions/permissions";

import type { NavIconKey } from "./nav-icons";

export type NavItem = {
  title: string;
  href: string;
  icon: NavIconKey;
  /** Item is shown only when the actor holds this permission. */
  permission: Permission;
};

export type NavSection = { label?: string; items: NavItem[] };

/** Single source for sidebar navigation. Visibility is derived from permissions, never from role names. */
export const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      { title: "Dashboard", href: "/", icon: "dashboard", permission: "dashboard:view" },
      { title: "Prospectos", href: "/prospects", icon: "prospects", permission: "prospects:view" },
      {
        title: "Prospectos libres",
        href: "/free-prospects",
        icon: "freeProspects",
        permission: "prospects:assign",
      },
      { title: "Pipeline", href: "/pipeline", icon: "pipeline", permission: "prospects:view" },
      {
        title: "Seguimientos",
        href: "/follow-ups",
        icon: "followUps",
        permission: "follow_ups:manage",
      },
      { title: "Productos", href: "/products", icon: "products", permission: "products:view" },
      {
        title: "Autorizaciones",
        href: "/authorizations",
        icon: "authorizations",
        permission: "prospects:authorize_exception",
      },
    ],
  },
  {
    label: "Administración",
    items: [
      // A branch manager has one branch and can't edit it: the page stays reachable, not in the menu.
      { title: "Sucursales", href: "/branches", icon: "branches", permission: "branches:update" },
      { title: "Usuarios", href: "/users", icon: "users", permission: "users:view" },
      { title: "Catálogos", href: "/catalogs", icon: "catalogs", permission: "catalogs:manage" },
      { title: "Actividad", href: "/activity", icon: "activity", permission: "activity_log:view" },
      {
        title: "Configuración",
        href: "/settings",
        icon: "settings",
        permission: "tenant:settings",
      },
    ],
  },
];
