import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  description?: string;
  /** Nothing to draw: the card is not rendered at all (an empty frame only adds scrolling). */
  empty: boolean;
  className?: string;
  children: React.ReactNode;
};

/** Uniform frame for every dashboard chart: title, description and content. */
export function ChartCard({ title, description, empty, className, children }: Props) {
  if (empty) return null;
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="flex-1">{children}</CardContent>
    </Card>
  );
}
