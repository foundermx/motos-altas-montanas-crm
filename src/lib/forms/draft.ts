/**
 * What someone was typing in a form or a dialog, so a refresh or an idle sign-out (shared
 * computers, short timeout) does not throw it away. `sessionStorage`: it dies with the tab and never
 * reaches another window or the server; one key per user, so whoever signs in next in that tab does
 * not get it. `open` says which dialog was open (and for what); `values`, what was typed in it.
 */
export type Draft = { open?: string; values: Record<string, unknown> };

const MAX_AGE_MS = 12 * 60 * 60 * 1000;
const storageKey = (owner: string, key: string) => `crm:draft:${owner}:${key}`;

/** The stored draft, or `null` when there is none, it is old or unreadable. */
export function readDraft(owner: string, key: string, now = Date.now()): Draft | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(storageKey(owner, key)) ?? "null") as
      (Draft & { at: number }) | null;
    if (!raw || typeof raw.values !== "object" || now - raw.at > MAX_AGE_MS) return null;
    return { open: raw.open, values: raw.values };
  } catch {
    return null;
  }
}

export function writeDraft(owner: string, key: string, draft: Draft, now = Date.now()): void {
  try {
    sessionStorage.setItem(storageKey(owner, key), JSON.stringify({ ...draft, at: now }));
  } catch {
    // Storage off or full: the form works the same, only without the safety net.
  }
}

export function clearDraft(owner: string, key: string): void {
  try {
    sessionStorage.removeItem(storageKey(owner, key));
  } catch {}
}
