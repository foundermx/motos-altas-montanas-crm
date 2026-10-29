import { requireTenantContext } from "@/lib/tenant/get-tenant-context";

import { listMyNotifications } from "../queries/list-notifications";
import { NotificationsMenu } from "./notifications-menu";

/** Server half of the header bell: loads the current user's notifications. */
export async function NotificationsBell() {
  const ctx = await requireTenantContext();
  const { items, unread } = await listMyNotifications(ctx);
  return (
    <NotificationsMenu
      unread={unread}
      items={items.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        href: n.href,
        read: n.readAt !== null,
        createdAt: n.createdAt.toISOString(),
      }))}
    />
  );
}
