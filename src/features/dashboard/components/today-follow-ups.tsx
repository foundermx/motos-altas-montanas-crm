import { CalendarCheck2, CalendarClock } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime, formatTime } from "@/lib/utils/format";

import type { TodayFollowUps as TodayData } from "../queries/get-today-follow-ups";

/** The day's agenda: overdue first, then due today (top N), with the same counts as the KPI. */
export function TodayFollowUps({ data }: { data: TodayData }) {
  const { items, overdue, today } = data;
  return (
    <Card className="min-w-0" data-testid="today-follow-ups">
      <CardHeader className="flex items-start justify-between gap-2">
        <div>
          <CardTitle>Hoy</CardTitle>
          <CardDescription>
            {items.length > 0
              ? `${overdue} ${overdue === 1 ? "vencido" : "vencidos"} · ${today} para hoy`
              : "Seguimientos pendientes para hoy y vencidos"}
          </CardDescription>
        </div>
        <Link href="/follow-ups" className="shrink-0 text-lg font-medium underline-offset-4 hover:underline">
          Ver todos
        </Link>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {items.length === 0 ? (
          <div className="text-muted-foreground flex min-h-24 flex-1 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed text-sm">
            <CalendarCheck2 className="size-5" aria-hidden />
            Sin seguimientos vencidos ni para hoy
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {items.map((f) => (
              <li key={f.id} className="flex items-center gap-3 rounded-2xl border px-4 py-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full border">
                  <CalendarClock className="text-muted-foreground size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/prospects/${f.prospectId}`}
                    className="block truncate text-base hover:underline"
                  >
                    {f.prospectName}
                  </Link>
                  <p className="text-muted-foreground truncate text-sm">
                    {f.overdue ? `${f.title} · ${formatDateTime(f.dueAt)}` : f.title}
                  </p>
                </div>
                {f.overdue ? (
                  <Badge variant="destructive" className="shrink-0">
                    Vencido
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
