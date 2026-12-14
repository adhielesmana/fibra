# AGENTS.md — Fibra working guide

## Canonical direction

Read these before changing product behavior:

1. [`docs/PRD.md`](docs/PRD.md) — canonical product direction. Supersedes all
   earlier product framing.
2. [`docs/architecture.md`](docs/architecture.md) — chosen stack, data model
   mapping, API surface, security rules.
3. [`docs/roadmap.md`](docs/roadmap.md) — phases, current milestone, status.

If code and the PRD disagree, the PRD is the target and the gap belongs in the
roadmap.

## Product in one line

A B2B open-access FTTH infrastructure marketplace where infrastructure providers
publish ODP/FAT ports and ISPs find, reserve, provision, and manage wholesale
ports on a unified GIS map.

## Engineering decisions

- **Evolve this stack.** React/Vite + Express + Drizzle + PostgreSQL. Do not
  rewrite to Next.js/NestJS/Go. Add PostGIS and Redis for the PRD capabilities.
- **PostgreSQL is the source of truth.** Redis is a fast lock/TTL guard; it never
  replaces transactional database state.
- **Leaflet now, MapLibre/Deck.gl later.** Only switch when marker volume
  requires it.
- **Field tech starts as a responsive PWA** in this app. A native app is a later
  decision.
- **No plaintext secrets.** No `.env`, credentials, passwords, or tokens in git,
  docs, or Markdown.

## Delivery discipline

- Work in vertical milestones from `docs/roadmap.md`; keep the app deployable.
- Any schema change gets a versioned Drizzle migration in `lib/db/drizzle`.
  Never run `push`/`push-force` against production.
- Order and financial transitions must be transactional, idempotent where
  possible, and written to append-only audit/event tables.
- Enforce tenant isolation and authorization on the server. UI guards are not
  authorization.
- Keep the API contract in `lib/api-spec/openapi.yaml`; regenerate
  `api-client-react` and `api-zod` when it changes.
- Run typechecks/builds before committing:
  - `pnpm --filter @workspace/api-server run typecheck`
  - `pnpm --filter @workspace/fibra run typecheck`

## Commit, push, and redeploy

After every change:

1. Run the relevant typechecks/build.
2. Commit with a concise message.
3. Push to `origin main`.
4. Redeploy using the repository deploy flow and verify the API health endpoint
   and the public site.

The GitHub remote is `origin` (private repository). The production stack runs via
Docker Compose behind host Nginx; see [`docs/self-hosting.md`](docs/self-hosting.md).

## Current milestone

Milestone 1 — reservations and orders. Deployed and verified end-to-end. See
`docs/roadmap.md` for the checklist and definition of done. Do not claim
later-phase features (feasibility, KYB, wallet automation, field tech, OLT,
tickets) as complete until they exist.

## Domain vocabulary

- **Infrastructure Provider / Supplier / InfraCo** — owns OLT/ODP/FAT assets and
  lists wholesale ports.
- **ISP / Buyer** — leases ports and serves retail subscribers.
- **ODP / FAT** — Optical Distribution Point / Fiber Access Terminal; the
  marketplace product granularity.
- **Port** — a splitter port on an ODP with a lifecycle state.
- **Order** — reservation and provisioning lifecycle for a port.
- **Circuit** — an active subscribed service (currently `fibra_subscriptions`).
- **MRC / OTC** — monthly recurring charge / one-time charge.
- **KYB** — know-your-business verification.
- **NNI / PoP** — network-to-network interconnect / point of presence.
- **Production server** — `203.175.11.12` running Docker Compose with `fibra-api`, `fibra-db`, `fibra-redis`, `fibra-web`; latest commit `e276965`; health: `/api/healthz` → `{"status":"ok"}`, site 200, all bundle markers present.
