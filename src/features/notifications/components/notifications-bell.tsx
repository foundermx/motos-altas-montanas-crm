import { getExceptionStates } from "@/features/prospect-exceptions/queries/get-exception-states";
import { exceptionIdFromKey } from "@/features/prospect-exceptions/services/exception-notices";
import { requireTenantContext } from "@/lib/tenant/get-tenant-context";

import { listMyNotifications } from "../queries/list-notifications";
import { pushPublicKey } from "../services/push";
import { groupNotices } from "../services/group-notices";
import { NotificationsMenu } from "./notifications-menu";

/** Server half of the header bell: loads the current user's notifications. */
export async function NotificationsBell() {
  const ctx = await requireTenantContext();
  const { items, unread } = await listMyNotifications(ctx);
  const requests = await getExceptionStates(
    ctx,
    items.map((n) => n.dedupeKey),
  );
  return (
    <NotificationsMenu
      unread={unread}
      pushKey={pushPublicKey()}
      userId={ctx.userId}
      items={groupNotices(
        items.map((n) => {
          const request = requests.get(exceptionIdFromKey(n.dedupeKey) ?? "") ?? null;
          return {
            id: n.id,
            kind: n.kind,
            title: n.title,
            body: request?.waitingBody ?? n.body,
            href: n.href,
            read: n.readAt !== null,
            createdAt: n.createdAt.toISOString(),
            request,
          };
        }),
      )}
    />
  );
}
