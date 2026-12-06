# Fibra Architecture

Canonical direction: [`PRD.md`](./PRD.md). Delivery plan: [`roadmap.md`](./roadmap.md).

## Decision: evolve the current stack

We keep the working TypeScript workspace and add capabilities instead of
rewriting to the PRD's suggested Next.js/NestJS/Go stack.

| Layer | Current / chosen | Notes |
| --- | --- | --- |
| Web | React 19 + Vite + Tailwind + shadcn | Existing provider, ISP, admin portals and map UI |
| API | Express 5 + TypeScript | Existing auth, workspace scoping, admin, orders API |
| Data access | Drizzle ORM | Versioned migrations in `lib/db/drizzle` |
| Database | PostgreSQL 16 + **PostGIS** | PostGIS for ODP/customer geometry and feasibility |
| Locks / TTL | **Redis** + PostgreSQL row locks | Redis is a fast guard; PostgreSQL is the source of truth |
| Maps | Leaflet + OpenStreetMap now | Move to MapLibre/Deck.gl only when marker volume requires it |
| Field tech | Responsive PWA in this app | Native app only if offline/PWA limits are proven insufficient |
| Jobs | In-process scheduler first | Move to BullMQ/Redis workers when job volume grows |

A rewrite is explicitly out of scope. Working auth, maps, inventory, billing,
deployment, and tenant isolation must not be discarded.

## Repository layout

| Path | Purpose |
| --- | --- |
| `artifacts/fibra/` | React/Vite ISP, provider, and superadmin portals |
| `artifacts/api-server/` | Express API, auth, order lifecycle, admin, seed commands |
| `lib/db/` | Drizzle schema and versioned migrations |
| `lib/api-spec/openapi.yaml` | API contract source of truth |
| `lib/api-client-react/`, `lib/api-zod/` | Generated client and validation types |
| `deploy/` | Host Nginx template |
| `install.sh`, `docker-compose.yml`, `Dockerfile` | Self-hosting |
| `docs/PRD.md` | Canonical product direction |
| `docs/roadmap.md` | Phases, milestones, and status |

## Domain model mapping

The PRD names are the target. Existing Fibra tables are evolved additively.

| PRD entity | Fibra table | Status |
| --- | --- | --- |
| `organizations` (SUPPLIER/ISP/HYBRID) | `fibra_organizations` (`kind`, plus KYB/ASN/license/wallet) | Extending |
| `users` | `fibra_users` + `fibra_memberships` + `fibra_platform_admins` | Exists |
| `odps` | `fibra_odps` (`latitude`/`longitude` + PostGIS `geom`, `max_drop_meters`, `safety_buffer`) | Extending |
| `odp_ports` | `fibra_ports` (`IDLE`/`RESERVED`/`ACTIVE`/`FAULTY`/`MAINTENANCE`, reservation owner and expiry) | Extending |
| `rate_cards` | `fibra_price_rules` (group/ODP/port monthly price now; rate cards later) | Partial |
| `orders` | `fibra_orders` + `fibra_order_events` | Adding |
| `installation_proofs` | `fibra_installation_proofs` | Adding |
| `ledger_transactions` | `fibra_wallet_transactions` (+ `wallet_balance`) | Adding |
| `tickets` | not yet modeled | Planned |
| `olts`, `network_pops`, `nni_interconnects` | not yet modeled | Planned |
| Active circuits / billing | `fibra_subscriptions`, `fibra_invoices`, `fibra_invoice_reminders` | Exists; activated from orders |

## Order state machine

Target states (see PRD §2.2):

`INQUIRY → PORT_RESERVED → TECH_DISPATCHED → INSTALLED_PENDING_QC →
PROVISIONING_VLAN → ACTIVE → SUSPENDED / TERMINATED`

Plus `CANCELLED` and `EXPIRED`.

Rules:

- A port can have at most one open order.
- Reserving is atomic: PostgreSQL conditional update / row lock, with a Redis
  lock as an additional guard.
- Reservations expire after a configurable TTL (default 72 hours). Expiry
  releases the port to `IDLE`, releases any escrow hold, and writes an order
  event.
- Every transition is written to `fibra_order_events`; financial transitions
  also write to `fibra_wallet_transactions`. Audit records are append-only.
- Activation creates the billing circuit (`fibra_subscriptions`) and its first
  invoice; billing starts at handover acceptance.

## API surface (target)

Existing:

- `/api/auth/*`, `/api/workspace/*`
- `/api/marketplace`, `/api/provider/*`
- `/api/subscriptions`, `/api/invoices`, `/api/dashboard`
- `/api/admin/*`

Adding for Phase 1:

- `GET /api/orders`, `POST /api/orders` (reserve), `GET /api/orders/:id`
- `POST /api/orders/:id/cancel`
- `POST /api/orders/:id/dispatch` (provider)
- `POST /api/orders/:id/installation` (provider proof)
- `POST /api/orders/:id/accept` (ISP handover)
- `POST /api/orders/:id/reject` (ISP rework)
- `GET /api/wallet`; superadmin manual top-up
- Later: feasibility, bulk import, tickets, circuits, payouts

## Security and tenancy

- Keep authorization server-side. UI guards are not authorization.
- Every tenant query is scoped to the authenticated workspace, except
  superadmin-protected routes.
- Passwords use scrypt; sessions are DB-backed HttpOnly cookies.
- No plaintext secrets in source, docs, or Markdown.
- Financial and state transitions must be transactional and auditable.

## Deployment

`docker-compose.yml` runs Postgres (moving to PostGIS), Redis, the one-shot
migration service, the API, and the static web service behind host Nginx.
Production deploys use the repository's install/deploy flow, not ad-hoc builds.
See [`self-hosting.md`](./self-hosting.md).
