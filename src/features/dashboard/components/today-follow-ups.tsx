import { ArrowRight, CalendarCheck2 } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRelative, formatTime } from "@/lib/utils/format";

import type { TodayFollowUp } from "../queries/get-today-follow-ups";

/** Seller's agenda for today: overdue + due-today pending follow-ups (top N), linking to /follow-ups. */
export function TodayFollowUps({ items }: { items: TodayFollowUp[] }) {
  return (
    <Card size="sm" className="min-w-0" data-testid="today-follow-ups">
      <CardHeader className="flex items-start justify-between gap-2">
        <div>
          <CardTitle>Hoy</CardTitle>
          <CardDescription>Seguimientos pendientes para hoy y vencidos</CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm" className="shrink-0">
          <Link href="/follow-ups">
            Ver todos
            <ArrowRight />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <div className="text-muted-foreground flex h-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-sm">
            <CalendarCheck2 className="size-5" aria-hidden />
            Sin seguimientos pendientes para hoy
          </div>
        ) : (
          <ul className="divide-y">
            {items.map((f) => (
              <li key={f.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/prospects/${f.prospectId}`}
                    className="block truncate text-sm font-medium hover:underline"
                  >
                    {f.prospectName}
                  </Link>
                  <p className="text-muted-foreground truncate text-xs">{f.title}</p>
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
