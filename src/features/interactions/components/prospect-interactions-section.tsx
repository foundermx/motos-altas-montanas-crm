import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * CONTRACT (implemented by the interactions feature):
 * Async Server Component rendered inside the prospect detail page. It must resolve the tenant
 * context itself (`requireTenantContext()`), load the prospect's interactions with scope checks,
 * render the chronological timeline and the "Registrar interacción" UI when `canEdit` is true.
 */
export async function ProspectInteractionsSection({ prospectId, canEdit }: { prospectId: string; canEdit: boolean }) {
  void prospectId;
  void canEdit;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Interacciones</CardTitle>
      </CardHeader>
      <CardContent className="text-muted-foreground text-sm">Pendiente de implementación.</CardContent>
    </Card>
  );
}
