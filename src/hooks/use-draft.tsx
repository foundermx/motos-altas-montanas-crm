"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { clearDraft, readDraft, writeDraft } from "@/lib/forms/draft";

/**
 * Nothing typed is lost on a refresh (see lib/forms/draft.ts). A dialog opened with
 * `useDraftDialog`/`useDraftOpen` opens again with what was typed in it (`useFormDraft` for a
 * react-hook-form form, `useDraftField` for loose `useState` fields, all under the same key); a page
 * form with `useFormDraft` gets its values back on the next visit. Passwords are never wired in.
 */
const DraftOwner = createContext("");

/** Drafts belong to the signed-in user. Set once in the app shell. */
export function DraftOwnerProvider({
  userId,
  children,
}: {
  userId: string;
  children: React.ReactNode;
}) {
  return <DraftOwner value={userId}>{children}</DraftOwner>;
}

// ponytail: nothing else writes these keys, so there is nothing to subscribe to.
const noSubscribe = () => () => {};

/**
 * `useState` for which dialog is open (`null` = closed), kept in the tab: after a refresh it opens
 * again. Closing it (Cancelar, X, Esc, after saving) drops its draft.
 */
export function useDraftDialog<T extends string>(key: string) {
  const owner = useContext(DraftOwner);
  // The server and the hydration render see it closed; the stored one opens right after.
  const stored = useSyncExternalStore(
    noSubscribe,
    () => (readDraft(owner, key)?.open ?? null) as T | null,
    () => null,
  );
  const [local, setLocal] = useState<T | null | undefined>(undefined);
  const open = local === undefined ? stored : local;
  const setOpen = useCallback(
    (next: T | null) => {
      if (next === open) return;
      setLocal(next);
      if (next === null) clearDraft(owner, key);
      else writeDraft(owner, key, { open: next, values: {} });
    },
    [owner, key, open],
  );
  return [open, setOpen] as const;
}

/** `useDraftDialog` for a dialog that is just open or closed. */
export function useDraftOpen(key: string) {
  const [open, setOpen] = useDraftDialog<"open">(key);
  const set = useCallback((next: boolean) => setOpen(next ? "open" : null), [setOpen]);
  return [open !== null, set] as const;
}

/**
 * `useState` for one field of a dialog's draft (same key as its `useDraftDialog`); with a `null` key
 * it is plain `useState` (a dialog that can't come back, like one over a row selection).
 */
export function useDraftField<T>(key: string | null, field: string, initial: T) {
  const owner = useContext(DraftOwner);
  const [value, setValue] = useState<T>(() => {
    const values = key === null ? undefined : readDraft(owner, key)?.values;
    return values && field in values ? (values[field] as T) : initial;
  });
  const set = useCallback(
    (next: T) => {
      setValue(next);
      if (key === null) return;
      const draft = readDraft(owner, key);
      // Only into the open dialog's draft: a write after closing would bring it back.
      if (draft) writeDraft(owner, key, { ...draft, values: { ...draft.values, [field]: next } });
    },
    [owner, key, field],
  );
  return [value, set] as const;
}

/**
 * Keeps a react-hook-form form in the tab while it differs from its defaults. `keep`: fields whose
 * current value wins over the draft (what this user can't choose). Returns `clear`, to call once the
 * form is saved (a dialog's draft also goes when it closes).
 */
export function useFormDraft<T extends FieldValues>(
  form: UseFormReturn<T>,
  key: string,
  keep: (keyof T)[] = [],
) {
  const owner = useContext(DraftOwner);
  useEffect(() => {
    const draft = readDraft(owner, key);
    const inDialog = draft?.open !== undefined;
    if (draft && Object.keys(draft.values).length > 0) {
      const current = form.getValues();
      const kept = Object.fromEntries(keep.map((k) => [k, current[k]]));
      form.reset({ ...current, ...draft.values, ...kept }, { keepDefaultValues: true });
      // A reopened dialog speaks for itself; a page could look like it was saved.
      if (!inDialog) {
        toast.info("Recuperamos lo que estabas capturando", {
          id: `draft:${key}`,
          action: {
            label: "Empezar de cero",
            onClick: () => {
              clearDraft(owner, key);
              form.reset();
            },
          },
        });
      }
    }
    return form.subscribe({
      formState: { values: true, isDirty: true },
      callback: ({ values, isDirty }) => {
        if (!inDialog) {
          if (isDirty) writeDraft(owner, key, { values });
          else clearDraft(owner, key);
          return;
        }
        const open = readDraft(owner, key)?.open;
        // Closed while the form unmounts: don't bring the draft back.
        if (open !== undefined) writeDraft(owner, key, { open, values: isDirty ? values : {} });
      },
    });
    // Once per form: the draft is read on arrival and then only written.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return useCallback(() => clearDraft(owner, key), [owner, key]);
}
