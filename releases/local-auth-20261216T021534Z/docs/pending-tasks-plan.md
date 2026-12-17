# Fibra Pending, Queued, and Draft Task Plans

Snapshot generated on December 11, 2026.

- **Active (currently running):** 2
- **Active (queued for next background slot):** 14
- **Drafts (not yet accepted):** 8
- **Total open tasks:** 24

## Summary

| Task | Title | Status | Depends on |
|------|-------|--------|------------|
| #26 | Catch provider fee export filter regressions | Active (running in background) | #22 |
| #27 | Save common provider fee export filters | Active (queued) | #22 |
| #30 | Prevent email scanners from consuming verification links | Active (queued) | #24 |
| #31 | Notify existing contacts when billing emails change | Active (queued) | #24 |
| #32 | Let ISPs choose billing reminder timing | Active (queued) | #3 |
| #33 | Confirm recurring billing never issues duplicate invoices | Active (queued) | #3 |
| #34 | Let workspace owners change member roles or remove access | Active (queued) | #4 |
| #35 | Let owners resend failed or expired invitations | Active (queued) | #4 |
| #37 | Record manual invoice refunds without erasing payment history | Active (queued) | #5 |
| #38 | Verify concurrent manual payment reviews cannot double-count an invoice | Active (queued) | #5 |
| #40 | Protect invoice amounts and recipients after payment | Active (queued) | #18 |
| #41 | Verify paid-invoice locks through the admin endpoint | Active (queued) | #18 |
| #42 | Download provider settlement reports for accounting | Active (queued) | #36 |
| #43 | Prevent payments from slipping through during fee disputes | Draft | #19 |
| #44 | Tell providers when Fibra resolves fee disputes | Draft | #19 |
| #45 | Prevent duplicate wallet credits during simultaneous reviews | Active (queued) | #39 |
| #46 | Export wallet and referral activity for accounting | Active (queued) | #39 |
| #47 | Notify provider owners when transfer decision emails fail | Draft | #20 |
| #48 | Test that transfer email alerts clear only after delivery succeeds | Draft | #20 |
| #49 | Extract Fibra design system | Active (main workspace) | None |
| #50 | Keep interrupted transfer emails visible after a server restart | Draft | #21 |
| #51 | Let support download transfer email histories | Draft | #21 |
| #52 | Prevent simultaneous requests from sending duplicate billing emails | Draft | #25 |
| #53 | Confirm removing a billing contact does not reset the email cooldown | Draft | #25 |

## 1. Active — Currently Running

Tasks currently in progress on the background runner or main workspace.

### Task #26 — Catch provider fee export filter regressions

- **Status:** Active (running in background)
- **Depends on:** #22

### Catch provider fee export filter regressions

#### What & Why
The new export query separates receivable creation dates from payment submission dates. Automated checks can protect inclusive date boundaries, provider filtering, and the unfiltered all-records export.

#### Done looks like
- Tests cover provider-only, date-only, combined, and empty filters
- Boundary dates are inclusive and invalid ranges are rejected
- Receivable and payment-review dates use their documented date fields

#### Relevant files
- artifacts/api-server/src/routes/admin.ts
- lib/api-spec/openapi.yaml
- artifacts/api-server/tests/

---

### Task #49 — Extract Fibra design system

- **Status:** Active (main workspace)
- **Depends on:** None

### Extract Fibra Design System

#### What & Why
Create a separate, source-backed Fibra design-system artifact from the current app so future screens can reuse its real brand tokens, logo, and component patterns without changing the existing product screens now.

#### Done looks like
- A presented Fibra design-system artifact documents the current light and dark palettes, typography, spacing, and brand assets.
- The system includes a source-backed component inventory, a reviewed pilot, and previews of the components that have been approved and implemented.
- Existing Fibra screens remain unchanged until the user separately approves applying the system.
- After the complete design system is presented, the user is asked whether to apply it to Fibra screens.

#### Out of scope
- Applying the design system to Fibra screens before the user approves.
- Changing product behavior, APIs, or the current Fibra app's branding.

#### Steps
1. **Extract Fibra's visual language** -- Map the existing app's light and dark colors, font families, radius, spacing, logo, and documented usage patterns into the design-system format.
2. **Inventory reusable components** -- Record the shared component families and their source evidence, then build and validate only the first component pilot.
3. **Review and complete the catalog** -- Present the pilot and wait for approval before building later inventory chunks; keep the existing Fibra screens untouched.
4. **Present the finished system** -- Validate the design-system preview in both themes, present the completed artifact, and ask whether the user wants it applied to existing Fibra screens.

#### Relevant files
- `artifacts/fibra/src/index.css`
- `artifacts/fibra/src/App.tsx`
- `artifacts/fibra/src/pages/operations.css`
- `artifacts/fibra/src/components/ui/button.tsx`
- `artifacts/fibra/src/components/ui/card.tsx`
- `artifacts/fibra/src/components/ui/input.tsx`
- `artifacts/fibra/src/components/ui/badge.tsx`
- `artifacts/fibra/src/components/ui/sidebar.tsx`
- `artifacts/fibra/public/logo.svg`
- `artifacts/fibra/public/fibra-logo.webp`

---

## 2. Active — Queued

Accepted tasks waiting for an open background execution slot. All upstream prerequisites are already merged.

### Task #27 — Save common provider fee export filters

- **Status:** Active (queued)
- **Depends on:** #22

### Save common provider fee export filters

#### What & Why
Finance teams often reconcile the same provider or accounting periods repeatedly. Saved filter presets would reduce setup time while keeping the existing CSVs and reports separate.

#### Done looks like
- Superadmins can save, rename, and remove provider/date filter presets
- Selecting a preset restores its provider and inclusive date range
- Both provider fee CSVs use the selected preset without affecting ISP invoices or settlements

#### Relevant files
- artifacts/fibra/src/pages/operations.tsx
- artifacts/fibra/src/pages/operations.css
- artifacts/api-server/src/routes/admin.ts
- lib/api-spec/openapi.yaml

---

### Task #30 — Prevent email scanners from consuming verification links

- **Status:** Active (queued)
- **Depends on:** #24

### Prevent email scanners from consuming verification links

#### What & Why
The verification endpoint currently changes contact state on a GET request. Email security scanners can open links automatically, verifying an address before the owner clicks it.

#### Done looks like
- Opening a verification link does not consume the token
- The owner must take an explicit confirmation action to verify the address
- Expired and reused links still show a clear invalid state

#### Relevant files
- artifacts/api-server/src/routes/workspace.ts
- artifacts/fibra/src/pages/team.tsx

---

### Task #31 — Notify existing contacts when billing emails change

- **Status:** Active (queued)
- **Depends on:** #24

### Notify existing contacts when billing emails change

#### What & Why
When an owner requests a replacement billing address, the existing verified address remains active, but its owner receives no notice that a change is pending. A notice helps expose unauthorized changes.

#### Done looks like
- Requesting a replacement sends a security notice to the current verified address
- Removing a contact sends a notice to the removed address
- Delivery failures do not change the verified contact or block the owner's request

#### Relevant files
- artifacts/api-server/src/routes/workspace.ts
- artifacts/api-server/src/lib/email.ts

---

### Task #32 — Let ISPs choose billing reminder timing

- **Status:** Active (queued)
- **Depends on:** #3

### Let ISPs choose billing reminder timing

#### What & Why
Reminder checkpoints are currently fixed at three days before the due date, on the due date, and seven and fourteen days overdue. Let each ISP workspace set a schedule that fits its billing process.

#### Done looks like
- ISP owners and admins can configure reminder checkpoints
- The scheduler uses each workspace's saved schedule
- Changing a schedule does not duplicate reminders already sent

#### Relevant files
- artifacts/api-server/src/lib/fibra-billing.ts
- artifacts/api-server/src/lib/fibra-jobs.ts
- lib/db/src/schema/fibra-team.ts
- artifacts/fibra/src/pages/team.tsx

---

### Task #33 — Confirm recurring billing never issues duplicate invoices

- **Status:** Active (queued)
- **Depends on:** #3

### Confirm recurring billing never issues duplicate invoices

#### What & Why
Date calculations are covered, and the scheduler locks subscription rows while it creates invoices. Add focused coverage for overlapping scheduler runs and existing invoices so the duplicate-prevention guarantee is tested at the database boundary.

#### Done looks like
- Two overlapping billing runs create at most one invoice per subscription and billing period
- An already-issued period advances the subscription without creating a second invoice
- Tests verify missed periods are eventually caught up

#### Relevant files
- artifacts/api-server/src/lib/fibra-jobs.ts
- artifacts/api-server/src/lib/fibra-billing.ts
- artifacts/api-server/tests/fibra-billing.test.mjs

---

### Task #34 — Let workspace owners change member roles or remove access

- **Status:** Active (queued)
- **Depends on:** #4

### Let workspace owners change member roles or remove access

#### What & Why
Owners can assign a role when they invite someone, but they cannot update an existing member’s role or revoke their workspace access. Add controlled member administration for teams whose responsibilities change.

#### Done looks like
- Workspace owners can change a member between admin and member roles.
- Owners can remove a member without affecting that person’s memberships in other workspaces.
- An owner cannot accidentally remove the last owner.

#### Relevant files
- artifacts/api-server/src/routes/workspace.ts
- lib/db/src/schema/fibra.ts
- artifacts/fibra/src/pages/team.tsx
- lib/api-spec/openapi.yaml

---

### Task #35 — Let owners resend failed or expired invitations

- **Status:** Active (queued)
- **Depends on:** #4

### Let owners resend failed or expired invitations

#### What & Why
The current team view exposes invitation status and allows revoking pending invitations. Add a clear resend path for a delivery failure or an expired invitation so owners can issue a fresh secure link without recreating the entry manually.

#### Done looks like
- Owners and admins can resend a delivery-failed or expired invitation.
- Resending creates a fresh token and expiry while keeping old tokens unusable.
- The team page shows delivery and resend outcomes.

#### Relevant files
- artifacts/api-server/src/routes/workspace.ts
- lib/db/src/schema/fibra-team.ts
- artifacts/fibra/src/pages/team.tsx
- lib/api-spec/openapi.yaml

---

### Task #37 — Record manual invoice refunds without erasing payment history

- **Status:** Active (queued)
- **Depends on:** #5

### Record manual invoice refunds without erasing payment history

#### What & Why
The bank-transfer flow records confirmation and rejection, but not a later manually verified refund or reversal. Add an append-only refund record that preserves the original payment review instead of reopening the invoice.

#### Done looks like
- Authorized staff can record a verified refund amount, bank reference, and note
- The original confirmation remains visible in the payment history
- Provider settlement totals reflect the recorded adjustment without changing invoice status

#### Relevant files
- artifacts/api-server/src/routes/operations.ts
- lib/db/src/schema/fibra-payments.ts
- artifacts/fibra/src/pages/operations.tsx
- lib/api-spec/openapi.yaml

---

### Task #38 — Verify concurrent manual payment reviews cannot double-count an invoice

- **Status:** Active (queued)
- **Depends on:** #5

### Verify concurrent manual payment reviews cannot double-count an invoice

#### What & Why
Current regression tests cover the review-state helpers and pending-claim uniqueness. A database-backed route test would exercise competing confirmations against the actual transaction and invoice locks.

#### Done looks like
- Competing confirmations for one invoice result in one paid transition
- A rejected claim can be retried without allowing two pending claims
- Provider and Fibra-managed reviewer access rules are tested

#### Relevant files
- artifacts/api-server/src/routes/operations.ts
- artifacts/api-server/tests/provider-fees.test.mjs
- artifacts/api-server/tests/invoice-payment-notifications.test.mjs

---

### Task #40 — Protect invoice amounts and recipients after payment

- **Status:** Active (queued)
- **Depends on:** #18

### Protect invoice amounts and recipients after payment

#### What & Why
Superadmins can still edit financial invoice fields such as amount, currency, or provider after payment. These edits can make the invoice disagree with a provider-fee receivable that was already calculated from the original invoice data.

#### Done looks like
- Define which invoice fields become immutable after payment confirmation
- Reject post-payment edits to financial and ownership fields that would invalidate payment or fee records
- Preserve unrelated administrative edits where safe
- Add regression coverage for blocked and permitted edits

#### Relevant files
- artifacts/api-server/src/routes/admin.ts
- artifacts/api-server/src/lib/provider-fees.ts
- artifacts/api-server/tests/provider-fees.test.mjs

---

### Task #41 — Verify paid-invoice locks through the admin endpoint

- **Status:** Active (queued)
- **Depends on:** #18

### Verify paid-invoice locks through the admin endpoint

#### What & Why
Current regression tests exercise the shared status policy. Add an authenticated route-level test to confirm the admin endpoint returns a conflict for each attempted downgrade and does not change the invoice or its payment mode.

#### Done looks like
- Exercise the invoice PATCH endpoint for paid invoices
- Verify unpaid, overdue, and draft downgrades return HTTP 409
- Verify the invoice and its payment mode remain unchanged
- Verify status edits before payment still work

#### Relevant files
- artifacts/api-server/src/routes/admin.ts
- artifacts/api-server/tests/provider-fees.test.mjs

---

### Task #42 — Download provider settlement reports for accounting

- **Status:** Active (queued)
- **Depends on:** #36

### Download provider settlement reports for accounting

#### What & Why
Providers can now inspect paid invoices behind each settlement in Fibra. Give them a portable record they can share with their accounting team and use for month-end reconciliation.

#### Done looks like
- Providers can download a CSV or printable report for one settlement.
- The report includes settlement period, release reference, invoice number, ISP, service, amount, currency, platform fee, SLA penalty, and provider net.
- The exported invoice total matches the settlement gross amount, and the export only includes the current provider workspace.

#### Relevant files
- `artifacts/fibra/src/pages/operations.tsx`
- `artifacts/api-server/src/routes/operations.ts`
- `lib/api-spec/openapi.yaml`

---

### Task #45 — Prevent duplicate wallet credits during simultaneous reviews

- **Status:** Active (queued)
- **Depends on:** #39

### Prevent duplicate wallet credits during simultaneous reviews

#### What & Why
The top-up review route locks a pending request and uses a unique ledger idempotency key, but the current concurrency test covers referral awards rather than two superadmins confirming the same top-up. A database-backed test should guard the full financial path.

#### Done looks like
- Run two confirmation requests concurrently against one pending top-up.
- Exactly one request credits the wallet and writes one ledger entry.
- The other request returns a conflict without a second credit or audit mutation.

#### Relevant files
- artifacts/api-server/src/routes/admin.ts
- artifacts/api-server/src/lib/referral-rewards.ts
- artifacts/api-server/tests/

---

### Task #46 — Export wallet and referral activity for accounting

- **Status:** Active (queued)
- **Depends on:** #39

### Export wallet and referral activity for accounting

#### What & Why
Superadmins can review top-ups, referral attributions, and wallet ledger entries in Fibra, but cannot export these records for reconciliation. A CSV export would complement the separate provider settlement export without changing transfer or settlement accounting.

#### Done looks like
- Superadmins can export top-up requests and review decisions with workspace, amount, reference, and timestamps.
- Superadmins can export referral rewards alongside the ledger credit reference and first-payment status.
- Exported amounts retain IDR values and do not net direct-to-provider invoices or supplier settlements.

#### Relevant files
- artifacts/fibra/src/pages/operations.tsx
- artifacts/api-server/src/routes/admin.ts
- lib/api-spec/openapi.yaml

---

## 3. Drafts — Not Yet Accepted

Suggested follow-up tasks that remain in Drafts until accepted in the Tasks panel.

### Task #43 — Prevent payments from slipping through during fee disputes

- **Status:** Draft
- **Depends on:** #19

### Prevent payments from slipping through during fee disputes

#### What & Why
The dispute submission and payment submission both lock a receivable, and the status check blocks payment while a dispute is open. Add an integration test that exercises those routes under concurrent requests so this financial lock remains reliable as the API changes.

#### Done looks like
- A provider cannot create a payment claim while a fee is disputed
- Concurrent dispute and payment submissions produce only one successful state transition
- Resolved disputes restore payment eligibility only when the fee remains payable

#### Relevant files
- artifacts/api-server/src/routes/operations.ts
- artifacts/api-server/src/routes/admin.ts
- artifacts/api-server/tests/provider-fees.test.mjs

---

### Task #44 — Tell providers when Fibra resolves fee disputes

- **Status:** Draft
- **Depends on:** #19

### Tell providers when Fibra resolves fee disputes

#### What & Why
Providers can see a dispute's outcome in their billing screen, but they must return to the app to discover that it was resolved. Send the verified billing contact a clear notice when a superadmin upholds or dismisses a commission dispute.

#### Done looks like
- A resolution sends a notice to the provider's verified billing contact
- The message identifies the invoice, decision, and whether the fee remains payable
- Failed delivery is visible and retryable without changing the dispute decision

#### Relevant files
- artifacts/api-server/src/routes/admin.ts
- artifacts/api-server/src/lib/invoice-payment-notifications.ts
- artifacts/fibra/src/App.tsx

---

### Task #47 — Notify provider owners when transfer decision emails fail

- **Status:** Draft
- **Depends on:** #20

### Notify provider owners when transfer decision emails fail

#### What & Why
The new platform alert tells administrators when the provider workspace must retry a direct-to-provider transfer email. Provider owners and admins should also see that alert in their own workspace so the person who can act is notified directly.

#### Done looks like
- Provider owners and admins see unresolved direct-to-provider email alerts in their workspace
- The alert identifies the affected claim and delivery error
- A successful retry removes the provider-facing alert

#### Relevant files
- artifacts/api-server/src/routes/admin.ts
- artifacts/api-server/src/routes/operations.ts
- artifacts/fibra/src/pages/operations.tsx

---

### Task #48 — Test that transfer email alerts clear only after delivery succeeds

- **Status:** Draft
- **Depends on:** #20

### Test that transfer email alerts clear only after delivery succeeds

#### What & Why
The notification state and retry behavior have unit coverage, but the authenticated admin alert endpoint and rendered alert lifecycle are not exercised together. An integration test can catch regressions that hide the alert too early or leave it open after success.

#### Done looks like
- An exhausted delivery appears in the admin alert endpoint with its claim and error
- The alert remains visible while a retry is queued or fails
- A successful delivery removes the alert

#### Relevant files
- artifacts/api-server/src/routes/admin.ts
- artifacts/api-server/src/routes/operations.ts
- artifacts/api-server/tests/invoice-payment-notifications.test.mjs
- artifacts/fibra/src/pages/operations.tsx

---

### Task #50 — Keep interrupted transfer emails visible after a server restart

- **Status:** Draft
- **Depends on:** #21

### Keep interrupted transfer emails visible after a server restart

#### What & Why
The worker marks an in-flight attempt as interrupted when it recovers a stale send. A focused regression test would protect this audit trail and verify that the next retry gets a new attempt number rather than replacing the earlier record.

#### Done looks like
- A stale sending attempt becomes interrupted with a completion time and error code.
- A later send receives the next lifetime attempt number after the notification retry counter resets.

#### Relevant files
- artifacts/api-server/src/lib/fibra-jobs.ts
- artifacts/api-server/tests/invoice-payment-notifications.test.mjs
- lib/db/src/schema/fibra-payments.ts

---

### Task #51 — Let support download transfer email histories

- **Status:** Draft
- **Depends on:** #21

### Let support download transfer email histories

#### What & Why
Support can inspect attempt outcomes in Fibra Operations, but cannot attach a complete delivery history to an incident or accounting record. A CSV export would make timestamps, outcomes, and delivery error codes easy to preserve and share.

#### Done looks like
- Authorized operations users can export one transfer's attempt history as CSV.
- The file includes the transfer reference, attempt number, time, outcome, and error code.

#### Relevant files
- artifacts/fibra/src/pages/operations.tsx
- lib/api-spec/openapi.yaml
- artifacts/api-server/src/routes/operations.ts

---

### Task #52 — Prevent simultaneous requests from sending duplicate billing emails

- **Status:** Draft
- **Depends on:** #25

### Prevent simultaneous requests from sending duplicate billing emails

#### What & Why
The cooldown now uses a locked workspace row so concurrent requests should result in one email. The current route tests submit sequentially and do not model concurrent database transactions. A database-backed concurrency test would confirm the protection under real contention.

#### Done looks like
- Two verification requests submitted at the same time result in one email
- The second request receives the cooldown response
- The active verified billing contact remains unchanged

#### Relevant files
- artifacts/api-server/src/routes/workspace.ts
- artifacts/api-server/tests/fibra-billing-contact.test.mjs
- lib/db/src/schema/fibra-team.ts

---

### Task #53 — Confirm removing a billing contact does not reset the email cooldown

- **Status:** Draft
- **Depends on:** #25

### Confirm removing a billing contact does not reset the email cooldown

#### What & Why
Removal clears active and pending addresses but intentionally retains the workspace's recent verification timestamp. Add a route test so future changes cannot make removal a way to bypass the email limit.

#### Done looks like
- A request made shortly after removal still receives the cooldown response
- A request after the cooldown succeeds normally
- Removing a contact continues to remove its verified address and pending link

#### Relevant files
- artifacts/api-server/src/routes/workspace.ts
- artifacts/api-server/tests/fibra-billing-contact.test.mjs

---
