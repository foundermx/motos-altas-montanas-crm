import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Bike,
  Building2,
  CalendarCheck,
  KanbanSquare,
  LayoutDashboard,
  ListChecks,
  Settings,
  ShieldCheck,
  UserSearch,
  Users,
  UsersRound,
} from "lucide-react";

/** Icons are referenced by key so nav config stays serializable across the RSC boundary. */
export const NAV_ICONS = {
  dashboard: LayoutDashboard,
  prospects: UsersRound,
  freeProspects: UserSearch,
  pipeline: KanbanSquare,
  followUps: CalendarCheck,
  products: Bike,
  branches: Building2,
  users: Users,
  catalogs: ListChecks,
  activity: Activity,
  settings: Settings,
  authorizations: ShieldCheck,
} satisfies Record<string, LucideIcon>;

export type NavIconKey = keyof typeof NAV_ICONS;
