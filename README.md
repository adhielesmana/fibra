# Fibra

Fibra is a B2B open-access FTTH infrastructure marketplace. Infrastructure
providers publish ODP/FAT ports and coverage; ISPs find capacity on a unified GIS
map, check feasibility, reserve ports, provision subscribers, and manage
wholesale services and billing.

## Canonical direction

Read these first:

1. [`docs/PRD.md`](docs/PRD.md) — canonical product and architecture blueprint.
   Supersedes all earlier product framing.
2. [`docs/architecture.md`](docs/architecture.md) — chosen stack and data model
   mapping.
3. [`docs/roadmap.md`](docs/roadmap.md) — phases, current milestone, status.
4. [`AGENTS.md`](AGENTS.md) — engineering and delivery rules.

## Product direction in one line

A multi-vendor ODP/FAT exchange: providers list idle ports, ISPs reserve and
provision wholesale ports on a shared map, and the platform handles the order
lifecycle, wallet, billing, SLA, and audits.

## Current status

Implemented foundation:

- Email/password authentication with DB-backed sessions
- Provider inventory: demarcations, ODPs, ports, groups, and price rules
- Leaflet/OpenStreetMap maps for ISP marketplace, provider coverage, and
  superadmin coverage with provider filtering
- Provider inventory plus order and active-circuit views
- Superadmin console and append-only admin activity records
- Docker Compose self-hosting behind host Nginx and TLS

Milestone 1 — implemented in code, deployment verification pending:

- PostGIS and Redis services, port locks, and reservation TTL
- Atomic port reservation and automatic expiry/release
- Order lifecycle: reserve → dispatch → installation proof → accept → active
- Wallet escrow ledger with manual superadmin top-up
- ISP Orders page, provider fulfillment queue, TTL countdowns, and nav badge
- Map availability colors and reserve-from-popup

Planned after Milestone 1: GIS feasibility and bulk import, rate cards, KYB,
field-tech PWA, tickets/SLA, wallet automation, OLT abstraction, and payouts.
See [`docs/roadmap.md`](docs/roadmap.md). Do not treat planned features as
complete.

## Run locally

This repository uses a pnpm workspace with separate web and API artifacts.

```bash
pnpm install --frozen-lockfile
pnpm --filter @workspace/api-server run typecheck
pnpm --filter @workspace/fibra run typecheck
pnpm --filter @workspace/fibra run dev
pnpm --filter @workspace/api-server run dev
```

The web dev server requires `PORT` and `BASE_PATH`; the API requires
`DATABASE_URL`. Vite proxies `/api` to `API_PROXY_TARGET` (default
`http://127.0.0.1:18080`).

For schema changes, create a versioned migration:

```bash
pnpm --filter @workspace/db exec drizzle-kit generate --dialect postgresql --schema ./src/schema/index.ts --out ./drizzle --name descriptive_name
```

Never run `push`/`push-force` against production.

## Self-host

The web app, API, PostgreSQL, and migrations run in Docker Compose. Host Nginx
and Certbot handle public traffic and TLS.

```bash
sudo bash ./install.sh
```

Before installing, point the apex and `www` DNS records at the server. Configure
the database and credentials in the server's protected `.env`; never commit
`.env`, passwords, or tokens. Read [`docs/self-hosting.md`](docs/self-hosting.md)
for prerequisites, first superadmin provisioning, upgrades, backups,
Cloudflare/TLS notes, and troubleshooting.

## Security

- Never commit `.env`, passwords, or database credentials.
  Fibra uses built-in auth; no third-party login tenant is required.
- Passwords are stored as scrypt hashes; sessions are DB-backed and carried in
  HttpOnly, SameSite=Lax cookies.
- Do not set a shared/default superadmin password. The seed command generates
  one and prints it once, or accepts an explicit `--password`.
- Superadmin deletions can remove dependent inventory, orders, circuits,
  invoices, and reminders. Audit records are retained.
- Keep authorization and tenant isolation on the server; UI guards are not
  authorization.

## Commit, push, redeploy

After every change: run typechecks/build, commit, push to `origin main`, then
redeploy and verify `/api/healthz` and the public site.
