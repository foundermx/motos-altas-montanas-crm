/**
 * What a seller was typing in "Nuevo prospecto", so an idle sign-out (shared computers, short
 * timeout) does not throw it away. `sessionStorage`: it dies with the tab and never reaches another
 * window; one key per user, so whoever signs in next in that tab does not get it.
 */
const MAX_AGE_MS = 12 * 60 * 60 * 1000;
const key = (userId: string) => `crm:prospect-draft:${userId}`;

export function saveDraft(userId: string, values: unknown, now = Date.now()): void {
  try {
    sessionStorage.setItem(key(userId), JSON.stringify({ at: now, values }));
  } catch {
    // Storage off or full: the form works the same, only without the safety net.
  }
}

export function clearDraft(userId: string): void {
  try {
    sessionStorage.removeItem(key(userId));
  } catch {}
}

/** The stored values, or `null` when there are none, they are old or unreadable. */
export function readDraft(userId: string, now = Date.now()): Record<string, unknown> | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key(userId)) ?? "null") as {
      at: number;
      values: Record<string, unknown>;
    } | null;
    if (!draft || typeof draft.values !== "object" || now - draft.at > MAX_AGE_MS) return null;
    return draft.values;
  } catch {
    return null;
  }
}
