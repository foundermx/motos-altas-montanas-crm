import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * CONTRACT (implemented by the follow-ups feature):
 * Async Server Component rendered inside the prospect detail page. It must resolve the tenant
 * context itself (`requireTenantContext()`), load the prospect's follow-ups with scope checks,
 * render pending/overdue/completed items and the "Programar seguimiento" UI when `canEdit` is true.
 */
export async function ProspectFollowUpsSection({ prospectId, canEdit }: { prospectId: string; canEdit: boolean }) {
  void prospectId;
  void canEdit;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Seguimientos</CardTitle>
      </CardHeader>
      <CardContent className="text-muted-foreground text-sm">Pendiente de implementación.</CardContent>
    </Card>
  );
}
