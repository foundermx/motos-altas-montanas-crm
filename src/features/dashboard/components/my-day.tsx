import { AlarmClock, CalendarCheck, CalendarClock, Flame } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PhoneActions } from "@/components/shared/phone-link";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent } from "@/components/ui/card";
import { FollowUpItem } from "@/features/follow-ups/components/follow-up-item";
import { ContactCatalogProvider } from "@/features/interactions/components/contact-catalog-context";
import { getContactCatalog } from "@/features/interactions/queries/get-contact-catalog";
import { TemperatureBadge } from "@/features/prospects/components/temperature-badge";
import { UNTOUCHED_DAYS } from "@/features/prospects/services/untouched";
import type { TenantContext } from "@/lib/tenant/types";
import { formatRelative, fullName } from "@/lib/utils/format";

import { getMyDay } from "../queries/get-my-day";

/** Seller's home: three numbers, then the work itself with its actions in line. */
export async function MyDaySection({ ctx }: { ctx: TenantContext }) {
  const [day, catalog] = await Promise.all([getMyDay(ctx), getContactCatalog(ctx)]);
  const { untouched } = day;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-3 gap-2 sm:gap-4" data-testid="my-day-counts">
        <StatCard
          label="Vencidos"
          value={day.overdue}
          tone="green"
          icon={<AlarmClock />}
          alert={day.overdue > 0}
          href="/follow-ups?status=overdue"
        />
        <StatCard
          label="Hoy"
          tone="blue"
          value={day.today}
          icon={<CalendarClock />}
          href="/follow-ups"
        />
        <StatCard
          label="Calientes sin contactar"
          value={day.hotUntouched}
          icon={<Flame />}
          href="/prospects?temperature=hot&untouched=1"
        />
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="day-follow-ups">
        <h2 id="day-follow-ups" className="px-5 text-xl font-semibold">
          Por hacer hoy
        </h2>
        {day.followUps.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            title="Estás al corriente"
            description="Sin seguimientos vencidos ni para hoy."
            className="py-6"
          />
        ) : (
          <ContactCatalogProvider catalog={catalog}>
            <ul className="flex flex-col gap-2.5" data-testid="today-follow-ups">
              {day.followUps.map((item) => (
                <FollowUpItem key={item.id} item={item} showAssignee={false} />
              ))}
            </ul>
          </ContactCatalogProvider>
        )}
      </section>

      {untouched.total > 0 ? (
        <section className="flex flex-col gap-3" aria-labelledby="day-untouched">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-5">
            <h2 id="day-untouched" className="text-xl font-semibold">
              Sin tocar hace más de {UNTOUCHED_DAYS} días{" "}
              <span className="text-muted-foreground font-normal tabular-nums">
                ({untouched.total})
              </span>
            </h2>
            {untouched.total > untouched.items.length ? (
              <Link
                href="/prospects?untouched=1&sort=lastContactAt&dir=asc"
                className="font-medium underline-offset-4 hover:underline"
              >
                Ver todos
              </Link>
            ) : null}
          </div>
          <Card>
            <CardContent>
              <ul className="divide-y">
                {untouched.items.map((p) => {
                  const name = fullName(p.firstName, p.lastName);
                  return (
                    <li key={p.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link href={`/prospects/${p.id}`} className="font-medium hover:underline">
                            {name}
                          </Link>
                          <TemperatureBadge temperature={p.temperature} size="sm" />
                        </div>
                        <p className="text-muted-foreground truncate text-sm">
                          {p.lastContactAt
                            ? `Último contacto ${formatRelative(p.lastContactAt)}`
                            : `Sin contacto · alta ${formatRelative(p.createdAt)}`}
                          {p.primaryProductName ? ` · ${p.primaryProductName}` : ""}
                        </p>
                      </div>
                      {p.phone ? <PhoneActions phone={p.phone} name={name} /> : null}
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
