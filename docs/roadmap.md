# Fibra Roadmap

Canonical direction: [`PRD.md`](./PRD.md). Architecture: [`architecture.md`](./architecture.md).

Status reflects the repository, not the aspiration. Update this file when a
milestone changes state.

The repository may be ahead of the running deployment. Milestone 1 is
implemented in code and locally typechecked; deployment verification is pending.

## Current state

Working today:

- Email/password auth, DB-backed sessions, tenant memberships, superadmin
- Provider inventory: demarcations, ODPs, ports, groups, price rules
- Leaflet/OSM maps: ISP marketplace, provider coverage, superadmin coverage with
  provider filter
- Market-to-subscription flow, invoices, manual reminders, admin console
- Self-hosted Docker + host Nginx + TLS deployment

Not yet implemented (PRD gap):

- PostGIS feasibility / drop-distance matching, bulk GIS import
- Port reservations with TTL, order state machine, installation proofs
- Wallet / escrow, KYB, rate cards, RBAC granularity
- Field-tech PWA, tickets/SLA, OLT abstraction, clearinghouse payouts

## Milestone 0 — Marketplace foundation (done)

- Auth, provider/ISP/superadmin portals, ODP inventory, map, pricing,
  subscriptions, invoices, Docker deployment
- Built-in email/password auth; demo data seeder removed

## Milestone 1 — Reservations & orders (implemented in code; deployment verification pending)

Goal: replace immediate subscribe with a safe reservation and provisioning
lifecycle.

- [x] PostGIS extension and ODP geometry; Redis service and port-lock guard
- [x] Organization KYB fields, wallet balance; ODP `max_drop_meters`,
      `safety_buffer`
- [x] Port states `IDLE` / `RESERVED` / `ACTIVE` / `FAULTY` / `MAINTENANCE`,
      reservation owner and expiry
- [x] `fibra_orders`, `fibra_order_events`, `fibra_installation_proofs`,
      `fibra_wallet_transactions`
- [x] Atomic reserve with TTL and automatic expiry/release
- [x] Order transitions: reserve → dispatch → install proof → accept/reject →
      active / terminate
- [x] Escrow hold on reserve, release on cancel/expiry, charge on activation
- [x] Manual wallet top-up by superadmin
- [x] ISP Orders page, provider order queue, TTL countdowns, notifications
- [x] Map availability colors and reserve-from-popup
- [x] Append-only order/audit events

Definition of done: an ISP can reserve a port, a provider can dispatch and
submit installation proof, the ISP can accept and the circuit activates with
billing; expiry and cancel release the port and escrow; every transition is
audited.

Status: implemented and typechecked locally. End-to-end verification and
deployment are pending server access.

## Milestone 2 — GIS feasibility & catalog

- PostGIS `ST_DWithin` / `ST_Distance` feasibility lookup
- Single coordinate search and bulk CSV lead checker with enriched export
- KMZ/KML/GeoJSON/CSV ODP importer with validation and map preview
- Drop-distance limits, safety buffer, ODP capacity status colors
- Rate cards: bandwidth tiers, MRC, OTC, free drop meters, minimum term

## Milestone 3 — Field operations, KYB, tickets

- Field-tech PWA: guided checklist, camera/OPM capture, offline sync
- Installation proof review (accept/reject/rework)
- KYB onboarding and superadmin approval desk
- Circuit-ID tickets, SLA countdown, outage blast radius
- In-app, email, WhatsApp/Telegram, webhook notifications

## Phase 2 — Financial automation

- Proration and consolidated monthly invoicing
- Supplier split payouts, commission, tax withholding
- SLA rebate engine and wallet ledger automation
- OSRM/Valhalla road-distance routing

## Phase 3 — Network automation

- Multi-vendor OLT abstraction (Huawei/ZTE/FiberHome/Nokia)
- PROVISIONING_VLAN automation with `AUTO_API` and `MANUAL_NOC` modes
- ONT telemetry (`dBm`, `LOS`) and outage blast-radius detection
- Developer portal: API keys, OpenAPI sandbox, signed webhooks

## Working rules

1. Deliver in vertical slices; keep the app deployable after every commit.
2. Every schema change is a versioned migration; never `push` to production.
3. Preserve tenant isolation and server-side authorization.
4. Write order/financial transitions transactionally and audit them.
5. Commit, push `origin/main`, then redeploy after changes.
6. Update `roadmap.md` status and `PRD.md`/`architecture.md` when direction
   changes.
