import { BarChart3 } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  description?: string;
  /** When true the chart is replaced by the "Sin datos en el periodo" empty state. */
  empty: boolean;
  emptyLabel?: string;
  className?: string;
  children: React.ReactNode;
};

/** Uniform frame for every dashboard chart: title, description and the shared empty state. */
export function ChartCard({
  title,
  description,
  empty,
  emptyLabel = "Sin datos en el periodo",
  className,
  children,
}: Props) {
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="flex-1">
        {empty ? (
          <div className="text-muted-foreground flex h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm">
            <BarChart3 className="size-5" aria-hidden />
            {emptyLabel}
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}
