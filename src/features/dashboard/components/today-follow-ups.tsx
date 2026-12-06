import { CalendarCheck2, CalendarClock } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRelative, formatTime } from "@/lib/utils/format";

import type { TodayFollowUp } from "../queries/get-today-follow-ups";

/** Seller's agenda for today: overdue + due-today pending follow-ups (top N), linking to /follow-ups. */
export function TodayFollowUps({ items }: { items: TodayFollowUp[] }) {
  return (
    <Card className="min-w-0" data-testid="today-follow-ups">
      <CardHeader className="flex items-start justify-between gap-2">
        <div>
          <CardTitle>Hoy</CardTitle>
          <CardDescription>Seguimientos pendientes para hoy y vencidos</CardDescription>
        </div>
        <Link href="/follow-ups" className="shrink-0 text-lg text-(--primary-text) hover:underline">
          Ver todos
        </Link>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {items.length === 0 ? (
          <div className="text-muted-foreground flex min-h-24 flex-1 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed text-sm">
            <CalendarCheck2 className="size-5" aria-hidden />
            Sin seguimientos pendientes para hoy
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {items.map((f) => (
              <li key={f.id} className="flex items-center gap-3 rounded-2xl border px-4 py-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full border">
                  <CalendarClock className="text-primary size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/prospects/${f.prospectId}`}
                    className="block truncate text-base hover:underline"
                  >
                    {f.prospectName}
                  </Link>
                  <p className="text-muted-foreground truncate text-sm">{f.title}</p>
                </div>
                {f.overdue ? (
                  <Badge variant="destructive" className="shrink-0">
                    Vencido · {formatRelative(f.dueAt)}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="shrink-0 tabular-nums">
                    {formatTime(f.dueAt)}
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
