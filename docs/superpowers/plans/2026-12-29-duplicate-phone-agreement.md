# Teléfono repetido con otro vendedor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Block a new prospect whose phone belongs to another seller's live lead, notify the involved managers + Director/Supervisor, and let it through once an authorizer presses "Llegamos a un acuerdo".

**Architecture:** New `prospect_duplicate_requests` table + `features/duplicate-requests` (same shape as `features/phone-changes`). `assertNoDuplicateProspect` computes a phone gate inside the create transaction; a blocked create opens a request outside that transaction and fails. Requests are decided from a new section of `/authorizations`.

**Tech Stack:** Next 16 server actions, Drizzle 0.45, Zod 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-duplicate-phone-agreement-design.md`

## Global Constraints

- Authorizer permission: `prospects:authorize_exception` (no new permission). "Can agree" = that permission AND `memberCoversBranch(actor, existingLead.branchId)`.
- "Own" duplicate = some live lead with that phone is assigned to the NEW lead's assignee ⇒ hard block (today's message).
- One open request (`pending`|`approved`) per (tenant, seller, phone_normalized); approval never expires; consumed by one create.
- Copy: button **"Llegamos a un acuerdo"**; blocked message **"Este cliente ya lo atiende otro vendedor. Avisamos a los gerentes; podrás registrarlo cuando lleguen a un acuerdo."**
- Requester never sees another branch's lead details (`describeMatch`); managers' notices show folio/name/branch/seller.
- Edit path and same-name warning unchanged.

## Review Focus

- Seller registers again after their own agreed duplicate exists ⇒ "own" (hard block), not a new request.
- Admin creating a lead assigned to seller X whose phone X already has ⇒ hard block (own is about the assignee).
- Editing an agreed duplicate without touching the phone ⇒ no phone error in the form.
- Two saves of the same blocked phone ⇒ one request, one notice per manager.
- Branch manager of the requester's branch (not the original's) ⇒ sees the request, no approve button, server refuses.

---

### Task 1: Table + rules

**Files:** Create `src/db/schema/prospect-duplicate-requests.ts`, migration via `pnpm db:generate`; `src/features/duplicate-requests/services/duplicate-rules.ts`; test `src/features/duplicate-requests/__tests__/duplicate-rules.test.ts`. Modify schema index, `src/db/seed/reset.ts`.

**Produces:** `prospectDuplicateRequests`; `phoneDuplicateOwner(assigneeId, matches): "none"|"own"|"other"`; `canAgreeOnDuplicate(actor, existingBranchId): boolean`; `duplicateNoticeRecipients(members, actorUserId, branchIds): string[]`; `DUPLICATE_REQUESTED_KIND`, `duplicateNoticeKey(id)`, `DUPLICATE_BLOCKED_MESSAGE`.

- [ ] Tests: own/other/none; seller can't agree; branch manager agrees only for own branch; admin/supervisor agree anywhere; recipients = authorizers covering either branch minus actor.
- [ ] Implement, `pnpm test`, `pnpm db:generate`, commit.

### Task 2: Gate in create + check

**Files:** Modify `find-prospect-duplicates.ts` (add `assignedUserId`, `phones[]`), `assert-no-duplicates.ts` (optional `agreement` arg ⇒ returns `phoneGate`), `create-prospect.ts`, `check-prospect-duplicates.ts`, `prospect-schema.ts` (`confirmPhoneAgreement`, check `assignedUserId`). Create `services/duplicate-gate.ts` (`getPhoneDuplicateGate`), `services/open-duplicate-request.ts`, `services/consume-duplicate-approval.ts`.

- [ ] Gate kinds: `none | own | approved(requestId) | can_agree | blocked(pendingRequestId)`; precedence own → approved → can_agree → blocked.
- [ ] Blocked create: tx returns without writing; `openDuplicateRequest` (insert on conflict do nothing + audit `prospect.duplicate_requested` + notify) then `BUSINESS_RULE` with `phone` field error.
- [ ] Approved: consume inside the create tx; `prospect.created` metadata `phoneAgreement`.
- [ ] typecheck, commit.

### Task 3: Decide + Authorizations section + badges + audit

**Files:** Create `actions/decide-duplicate-request.ts`, `queries/list-duplicate-requests.ts` (+ cached count), `components/duplicate-requests-table.tsx`, `schemas/duplicate-request-schema.ts`. Modify `authorizations/page.tsx`, `(dashboard)/layout.tsx`, `app-sidebar.tsx`, `team-today.tsx`, `record-activity.ts`, `retention.ts`, `action-labels.ts`, `notify.ts` kinds.

- [ ] Decide: NOT_FOUND outside both branches; BUSINESS_RULE if only the requester's branch; can't decide own; pending only; notify seller; rewrite authorizers' notices.
- [ ] typecheck + lint, commit.

### Task 4: Form + e2e + docs

**Files:** `prospect-form.tsx`, `e2e/client-requirements.spec.ts`, `CLAUDE.md` (Fase 1 line).

- [ ] Form states: taken / blocked / pending / approved / can_agree (alert + button, submit disabled until pressed); edit mode with unchanged phone shows nothing.
- [ ] e2e: Centro seller registers; Norte manager blocked + notified; Centro manager agrees in /authorizations; Norte manager saves.
- [ ] `pnpm typecheck && pnpm lint && pnpm test`, commit.
