import { beforeEach, describe, expect, it } from "vitest";

import { clearDraft, readDraft, writeDraft } from "../draft";

const store = new Map<string, string>();
globalThis.sessionStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
} as Storage;

describe("form drafts", () => {
  beforeEach(() => store.clear());

  it("gives back what was written, per user and key", () => {
    writeDraft("u1", "lead:1", { open: "interaction", values: { notes: "llamó" } });
    expect(readDraft("u1", "lead:1")).toEqual({ open: "interaction", values: { notes: "llamó" } });
    expect(readDraft("u2", "lead:1")).toBeNull();
    expect(readDraft("u1", "lead:2")).toBeNull();
  });

  it("drops a draft older than 12 hours", () => {
    writeDraft("u1", "k", { values: { a: 1 } }, 0);
    expect(readDraft("u1", "k", 12 * 60 * 60 * 1000)).not.toBeNull();
    expect(readDraft("u1", "k", 12 * 60 * 60 * 1000 + 1)).toBeNull();
  });

  it("clears, and survives garbage in storage", () => {
    writeDraft("u1", "k", { values: {} });
    clearDraft("u1", "k");
    expect(readDraft("u1", "k")).toBeNull();
    store.set("crm:draft:u1:k", "{not json");
    expect(readDraft("u1", "k")).toBeNull();
  });
});
