import { Suspense } from "react";

import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { NotificationsBell } from "@/features/notifications/components/notifications-bell";

import { HeaderSearch } from "./header-search";

type Props = {
  /** Page heading. Detail pages leave it out: breadcrumbs go here and the title in `PageHeader`. */
  title?: string;
  description?: string;
  /** Slot for breadcrumbs. */
  children?: React.ReactNode;
};

/** Sticky top bar of the app: sidebar toggle, page title, search and notifications. */
export function AppHeader({ title, description, children }: Props) {
  return (
    <header className="bg-background/70 sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b px-4 backdrop-blur-xl md:h-[4.5rem] md:pr-5 md:pl-3">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="self-center! data-[orientation=vertical]:h-4" />
      {title ? (
        <div className="min-w-0">
          <h1 className="truncate text-lg leading-tight font-bold tracking-tight md:text-[1.75rem]">
            {title}
          </h1>
          {description ? (
            <p className="text-muted-foreground truncate text-sm">{description}</p>
          ) : null}
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
      <HeaderSearch />
      <Suspense fallback={null}>
        <NotificationsBell />
      </Suspense>
    </header>
  );
}
