import "server-only";

import { format, startOfDay, subDays } from "date-fns";
import { and, asc, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { followUps } from "@/db/schema/follow-ups";
import { memberships } from "@/db/schema/memberships";
import { notifications } from "@/db/schema/notifications";
import { prospects } from "@/db/schema/prospects";
import { tenants } from "@/db/schema/tenants";
import { can } from "@/lib/permissions/can";
import type { Role } from "@/lib/permissions/roles";
import { memberCoversBranch } from "@/lib/permissions/scope";
import { fullName } from "@/lib/utils/format";
import { DEFAULT_TIME_ZONE, inZone } from "@/lib/utils/time-zone";

import { agendaBounds } from "@/features/follow-ups/services/bucket-follow-ups";
import { getWhatsAppProvider, whatsAppDigestTemplate } from "@/lib/integrations/whatsapp";

import { notify, type NewNotification } from "./notify";
import {
  OVERDUE_FOLLOW_UPS_HREF,
  OVERDUE_NOTICE_KEY,
  OVERDUE_NOTICE_KIND,
  overdueNoticeBody,
  overdueNoticeTitle,
  TEAM_OVERDUE_KEY,
  TEAM_OVERDUE_KIND,
  teamOverdueText,
} from "./overdue-notice";
import { buildDailyDigest, hasDigestContent, type DigestInput } from "./whatsapp-digest";

/** Read notifications older than this are deleted; unread ones live twice as long. */
const NOTIFICATION_TTL_DAYS = 90;
const MAX_NAMES = 3;
/** Ongoing states: one notice per user (stable key), refreshed daily, removed once resolved. */
const ONGOING_KINDS = [OVERDUE_NOTICE_KIND, "team_overdue_digest"] as const;

type Row = {
  userId: string;
  userName: string;
  role: Role;
  branchId: string | null;
  dueToday: number;
  overdue: number;
  todayNames: string[];
  /** Lead of the first follow-up due today: a single one opens it directly. */
  todayProspectId: string | null;
};

export type TenantRemindersResult = {
  tenantId: string;
  notified: number;
  /** WhatsApp digests sent / failed (0 while no provider + template are configured). */
  whatsappSent?: number;
  whatsappFailed?: number;
  error?: string;
};

/**
 * Daily in-app reminders:
 *  - each member with follow-ups due today ⇒ "Hoy tienes N seguimientos" (+ first names), one per day;
 *  - each member with overdue follow-ups ⇒ "Tienes N vencidos" (sellers are told they are blocked);
 *  - branch managers ⇒ their branch's members with overdue follow-ups;
 *  - authorizers (admin / supervisor) ⇒ the same digest for the whole tenant.
 * The overdue notices describe an ongoing state, so each user keeps ONE of each kind: refreshed by
 * every run (stable `dedupeKey`) and deleted once nothing is overdue. Also prunes old notifications.
 */
export async function sendDailyReminders(now = new Date()): Promise<TenantRemindersResult[]> {
  const rows = await db
    .select({ id: tenants.id, settings: tenants.settings })
    .from(tenants)
    .where(eq(tenants.isActive, true))
    .orderBy(asc(tenants.createdAt));

  const results: TenantRemindersResult[] = [];
  for (const tenant of rows) {
    try {
      const result = await remindTenant(tenant.id, tenant.settings.timezone, now);
      results.push({ tenantId: tenant.id, ...result });
    } catch (e) {
      console.error(`[daily-reminders] tenant ${tenant.id} failed`, e);
      results.push({
        tenantId: tenant.id,
        notified: 0,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  await db
    .delete(notifications)
    .where(
      or(
        and(
          isNotNull(notifications.readAt),
          lt(notifications.createdAt, subDays(now, NOTIFICATION_TTL_DAYS)),
        ),
        lt(notifications.createdAt, subDays(now, NOTIFICATION_TTL_DAYS * 2)),
      ),
    );
  return results;
}

async function remindTenant(
  tenantId: string,
  timeZone: string | undefined,
  now: Date,
): Promise<{ notified: number; whatsappSent: number; whatsappFailed: number }> {
  const local = inZone(now, timeZone || DEFAULT_TIME_ZONE);
  const dayStartAt = new Date(startOfDay(local).getTime());
  // Same buckets as the agenda: overdue = past due right now, today = from now to end of day.
  const bounds = agendaBounds(now, timeZone || DEFAULT_TIME_ZONE);
  const dayStart = bounds.overdueBefore.toISOString();
  const dayEnd = bounds.todayEnd.toISOString();
  const dayKey = format(local, "yyyy-MM-dd");

  const counts = await db
    .select({
      userId: followUps.assignedUserId,
      userName: users.name,
      role: memberships.role,
      branchId: memberships.branchId,
      dueToday: sql<number>`count(*) filter (where ${followUps.dueAt} >= ${dayStart}::timestamptz and ${followUps.dueAt} <= ${dayEnd}::timestamptz)::int`,
      overdue: sql<number>`count(*) filter (where ${followUps.dueAt} < ${dayStart}::timestamptz)::int`,
      todayNames: sql<
        string[]
      >`coalesce((array_agg(concat_ws(' ', ${prospects.firstName}, ${prospects.lastName}) order by ${followUps.dueAt}) filter (where ${followUps.dueAt} >= ${dayStart}::timestamptz and ${followUps.dueAt} <= ${dayEnd}::timestamptz))[1:${MAX_NAMES}], '{}')`,
      todayProspectId: sql<
        string | null
      >`(array_agg(${prospects.id}::text order by ${followUps.dueAt}) filter (where ${followUps.dueAt} >= ${dayStart}::timestamptz and ${followUps.dueAt} <= ${dayEnd}::timestamptz))[1]`,
    })
    .from(followUps)
    .innerJoin(
      prospects,
      and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
    )
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, followUps.tenantId),
        eq(memberships.userId, followUps.assignedUserId),
      ),
    )
    .innerJoin(users, eq(users.id, followUps.assignedUserId))
    .where(
      and(
        eq(followUps.tenantId, tenantId),
        eq(followUps.status, "pending"),
        sql`${followUps.dueAt} <= ${dayEnd}::timestamptz`,
        isNull(prospects.deletedAt),
        eq(memberships.isActive, true),
      ),
    )
    .groupBy(followUps.assignedUserId, users.name, memberships.role, memberships.branchId);

  const items: NewNotification[] = [];
  const digests = new Map<string, DigestInput>();
  for (const r of counts as Row[]) {
    digests.set(r.userId, {
      name: r.userName,
      dueToday: r.dueToday,
      overdue: r.overdue,
      todayNames: r.todayNames.slice(0, MAX_NAMES),
      teamLate: [],
    });
    if (r.dueToday > 0) {
      const names = r.todayNames.slice(0, MAX_NAMES).join(", ");
      const more = r.dueToday > MAX_NAMES ? ` y ${r.dueToday - MAX_NAMES} más` : "";
      items.push({
        userId: r.userId,
        kind: "follow_ups_due_today",
        title:
          r.dueToday === 1 ? "Hoy tienes 1 seguimiento" : `Hoy tienes ${r.dueToday} seguimientos`,
        body: `${names}${more}.`,
        href:
          r.dueToday === 1 && r.todayProspectId ? `/prospects/${r.todayProspectId}` : "/follow-ups",
        dedupeKey: `due-today:${dayKey}`,
      });
    }
    if (r.overdue > 0) {
      // Same text as the live refresh in the bell (`syncOverdueNotice`).
      items.push({
        userId: r.userId,
        kind: OVERDUE_NOTICE_KIND,
        title: overdueNoticeTitle(r.overdue),
        body: overdueNoticeBody(!can({ role: r.role }, "prospects:bypass_overdue_block")),
        href: OVERDUE_FOLLOW_UPS_HREF,
        dedupeKey: OVERDUE_NOTICE_KEY,
      });
    }
  }

  // Digests for managers: who on their team has overdue follow-ups.
  const late = (counts as Row[]).filter((r) => r.overdue > 0);
  if (late.length > 0) {
    const managers = await db
      .select({
        userId: memberships.userId,
        role: memberships.role,
        branchId: memberships.branchId,
      })
      .from(memberships)
      .where(and(eq(memberships.tenantId, tenantId), eq(memberships.isActive, true)));

    for (const m of managers) {
      if (!can({ role: m.role }, "prospects:authorize_exception")) continue;
      const team = late.filter((r) => r.userId !== m.userId && memberCoversBranch(m, r.branchId));
      if (team.length === 0) continue;
      const own = digests.get(m.userId);
      const teamLate = team.map((r) => `${fullName(r.userName)} (${r.overdue})`);
      digests.set(m.userId, {
        name: own?.name ?? "",
        dueToday: own?.dueToday ?? 0,
        overdue: own?.overdue ?? 0,
        todayNames: own?.todayNames ?? [],
        teamLate,
      });
      items.push({
        userId: m.userId,
        kind: TEAM_OVERDUE_KIND,
        // Same text as the live refresh in the bell (`syncTeamOverdueNotice`).
        ...teamOverdueText(team.map((r) => ({ name: fullName(r.userName), overdue: r.overdue }))),
        href: OVERDUE_FOLLOW_UPS_HREF,
        dedupeKey: TEAM_OVERDUE_KEY,
      });
    }
  }

  const fresh = await notify(db, tenantId, items, { refreshBefore: dayStartAt, now });
  // Ongoing notices this run did not refresh are resolved (also clears the per-day copies
  // stored before the key became stable).
  await db
    .delete(notifications)
    .where(
      and(
        eq(notifications.tenantId, tenantId),
        inArray(notifications.kind, [...ONGOING_KINDS]),
        lt(notifications.createdAt, dayStartAt),
      ),
    );
  // ponytail: Motos opens Monday to Saturday; make it a tenant setting if a tenant opens on Sundays.
  const whatsapp =
    local.getDay() === 0
      ? { whatsappSent: 0, whatsappFailed: 0 }
      : await sendWhatsAppDigests(tenantId, digests, new Set(fresh));
  return { notified: fresh.length, ...whatsapp };
}

/**
 * WhatsApp digest for sellers, branch managers and supervisors with a WhatsApp number
 * (administrators excluded, per the client). No-op until a provider and template exist.
 * Each message is paid, so only users whose reminder was inserted in this run (`fresh`) get one:
 * a second run on the same day (cron retry, manual call) inserts nothing and sends nothing.
 */
async function sendWhatsAppDigests(
  tenantId: string,
  digests: Map<string, DigestInput>,
  fresh: Set<string>,
): Promise<{ whatsappSent: number; whatsappFailed: number }> {
  const provider = getWhatsAppProvider();
  const template = whatsAppDigestTemplate();
  if (provider.name === "none" || !template || digests.size === 0) {
    return { whatsappSent: 0, whatsappFailed: 0 };
  }
  const recipients = await db
    .select({
      userId: memberships.userId,
      role: memberships.role,
      phone: memberships.whatsappPhone,
      name: users.name,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        eq(memberships.tenantId, tenantId),
        eq(memberships.isActive, true),
        isNotNull(memberships.whatsappPhone),
      ),
    );

  let whatsappSent = 0;
  let whatsappFailed = 0;
  for (const r of recipients) {
    const digest = digests.get(r.userId);
    // Administrators (tenant configuration holders) do not receive the WhatsApp digest.
    if (!digest || !r.phone || !fresh.has(r.userId) || can({ role: r.role }, "tenant:settings"))
      continue;
    const content = { ...digest, name: digest.name || r.name };
    if (!hasDigestContent(content)) continue;
    const result = await provider.send(buildDailyDigest(content, r.phone, template));
    if (result.status === "sent") whatsappSent++;
    else {
      whatsappFailed++;
      console.error(`[daily-reminders] WhatsApp to ${r.userId} failed:`, result.reason);
    }
  }
  return { whatsappSent, whatsappFailed };
}
