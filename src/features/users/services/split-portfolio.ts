export type PortfolioLead = { id: string; name: string; branchId: string };
export type PortfolioTarget = { userId: string; name: string; branchId: string | null };

export type PortfolioSplit = {
  /** Lead id → user id of who receives it. */
  owners: Map<string, string>;
  /** Leads nobody chosen can take (another branch). */
  orphans: PortfolioLead[];
};

/**
 * Who receives each lead of someone who is leaving: only sellers of the lead's branch, evenly, in
 * the order given. Pure and deterministic, so the preview on screen is exactly what the server does.
 */
export function splitPortfolio(
  leads: readonly PortfolioLead[],
  targets: readonly PortfolioTarget[],
): PortfolioSplit {
  const load = new Map(targets.map((t) => [t.userId, 0]));
  const owners = new Map<string, string>();
  const orphans: PortfolioLead[] = [];
  for (const lead of leads) {
    let best: string | null = null;
    for (const t of targets) {
      if (t.branchId !== lead.branchId) continue;
      if (best === null || load.get(t.userId)! < load.get(best)!) best = t.userId;
    }
    if (best === null) {
      orphans.push(lead);
      continue;
    }
    owners.set(lead.id, best);
    load.set(best, load.get(best)! + 1);
  }
  return { owners, orphans };
}
