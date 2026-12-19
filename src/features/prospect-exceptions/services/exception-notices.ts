/**
 * One "X solicita registrar un prospecto" notice per authorizer and request, under this key, so
 * deciding the request (by anyone) rewrites every copy with the outcome and marks it read (49).
 */
export function exceptionNoticeKey(exceptionId: string): string {
  return `exception:${exceptionId}`;
}

/** The seller's notice with the answer: undoing an approval takes it back by this key. */
export function exceptionAnswerKey(exceptionId: string): string {
  return `exception-answer:${exceptionId}`;
}

/** What authorizers read while the request waits (sent on request, restored when undone). */
export function exceptionRequestNotice(r: {
  sellerName: string;
  branchName: string | null;
  overdue: number;
  reason: string | null;
}): { title: string; body: string } {
  const pending = r.overdue === 1 ? "1 seguimiento vencido" : `${r.overdue} seguimientos vencidos`;
  return {
    title: `${r.sellerName} solicita registrar un prospecto`,
    body: `Tiene ${pending}${r.branchName ? ` (${r.branchName})` : ""}. Motivo: ${r.reason ?? "—"}`,
  };
}
