# Fibra project guide

This file is the engineering handoff for agents and developers. Product direction
lives in [`PRD.md`](./PRD.md); the stack/data mapping lives in
[`architecture.md`](./architecture.md); delivery status lives in
[`roadmap.md`](./roadmap.md). For server installation, use
[`self-hosting.md`](./self-hosting.md).

## Product

Fibra is a B2B multi-vendor FTTH infrastructure marketplace:

- **Infrastructure providers (suppliers)** publish ODP/FAT locations, ports,
  capacity, coverage, and wholesale pricing.
- **ISPs (buyers)** search a unified map, check drop-cable feasibility, reserve
  ports, provision subscribers, and manage circuits.
- **Superadmins** govern KYB, coverage overlap, wallet/clearinghouse, SLA
  disputes, and platform data.

The target order lifecycle is:

`INQUIRY → PORT_RESERVED → TECH_DISPATCHED → INSTALLED_PENDING_QC →
PROVISIONING_VLAN → ACTIVE → SUSPENDED / TERMINATED`

Plus `CANCELLED` and `EXPIRED`. See `PRD.md` §2.2.

## Implemented in code

- Email/password auth, DB sessions, tenant memberships, platform superadmins
- Provider inventory: demarcations, ODPs, ports, groups, price rules
- Maps: ISP marketplace, provider coverage, superadmin coverage with provider
  filter; ODP location picker
- Milestone 1 reservations: PostGIS geometry, Redis locks, port TTL, order state
  machine, installation proof, wallet escrow, manual top-up
- ISP Orders page, provider fulfillment queue, active-circuit subscription view
- Invoices and manual reminders; superadmin console and admin activity audit
- Docker Compose deployment, host Nginx, TLS, Cloudflare-compatible setup

Deployment note: the running deployment still needs the Milestone 1 migration
and images applied. The repository code is typechecked locally; end-to-end
verification is pending server access.

Not implemented yet: GIS feasibility and bulk import, rate cards, KYB, RBAC
granularity, field-tech PWA, tickets/SLA, OLT abstraction, payouts. These are
tracked in `roadmap.md`.

## Workspace layout

| Path | Purpose |
| --- | --- |
| `artifacts/fibra/` | React/Vite ISP, provider, and superadmin portals |
| `artifacts/api-server/` | Express API, auth, routes, seed commands |
| `lib/db/` | PostgreSQL connection, Drizzle schema, versioned migrations |
| `lib/api-spec/openapi.yaml` | API contract source of truth |
| `lib/api-client-react/` | Generated React Query client |
| `lib/api-zod/` | Generated API validation/types |
| `install.sh` | Ubuntu/Debian installer for Docker Compose plus host Nginx |
| `docker-compose.yml`, `Dockerfile` | Self-hosted services and builds |
| `docs/PRD.md` | Canonical product direction |
| `docs/architecture.md` | Stack, data mapping, API surface |
| `docs/roadmap.md` | Phases, milestones, status |

## Authentication and authorization

- Email/password accounts are stored in `fibra_users`; sessions are stored in
  `fibra_sessions` and carried in an HttpOnly, SameSite=Lax cookie.
- Tenant access comes from `fibra_memberships`; platform superadmin access comes
  from `fibra_platform_admins`.
- `/api/workspace/me` chooses the workspace or `/admin` route. Admin endpoints
  also enforce the superadmin role on the server.
- Auth endpoints: `/api/auth/sign-up`, `/api/auth/sign-in`,
  `/api/auth/sign-out`, `/api/auth/me`.
- Provision the first account with
  `pnpm --filter @workspace/api-server run seed:superadmin -- --email ... --username ...`.
  Without `--password` (or `SUPERADMIN_PASSWORD`) it generates a password and
  prints it once.
- Never store a user-supplied password in source, docs, or environment config.

## Data and order rules

- PostgreSQL is the source of truth. Redis (once added) is only a fast lock/TTL
  guard.
- Port status is a lifecycle, not a boolean:
  `IDLE`, `RESERVED`, `ACTIVE`, `FAULTY`, `MAINTENANCE`.
- A port can have at most one open order. Reserve atomically with a conditional
  update or row lock; never read-then-write without locking.
- Reservations carry a TTL (default 72 hours). Expiry returns the port to
  `IDLE`, releases escrow, and writes an order event.
- Order and financial transitions are transactional and append-only audited.
- Activation creates the billing circuit (`fibra_subscriptions`) and first
  invoice; billing begins at handover acceptance.

## Database and API workflow

1. Update the Drizzle schema in `lib/db/src/schema/`.
2. Generate a versioned migration:

   ```bash
   pnpm --filter @workspace/db exec drizzle-kit generate \
     --dialect postgresql --schema ./src/schema/index.ts --out ./drizzle \
     --name descriptive_name
   ```

3. For local development only, apply schema changes with:

   ```bash
   pnpm --filter @workspace/db run push
   ```

4. Update `lib/api-spec/openapi.yaml` for API contract changes.
5. Regenerate the client and Zod package:

   ```bash
   pnpm --filter @workspace/api-spec run codegen
   ```

6. Run API and web typechecks. The self-hosted Docker migration service applies
   versioned migration files before the API starts.

Do not run `push` or `push-force` against production. Production schema changes
are migrations applied by the Compose migration service after a backup.

## Local checks

```bash
pnpm --filter @workspace/api-server run typecheck
pnpm --filter @workspace/fibra run typecheck
pnpm --filter @workspace/api-server run build
```

The Vite build requires `PORT` and `BASE_PATH`; for a root-domain production
build use `PORT=4173 BASE_PATH=/`.

## Agent safety notes

- Read the PRD, architecture, and current milestone before editing.
- Preserve pnpm workspace boundaries and existing working features.
- Keep tenant data scoped to the authenticated workspace except inside
  explicitly superadmin-protected routes.
- Keep authorization checks on the server even when the UI hides a feature.
- Treat admin/destructive operations as destructive; retain confirmation and
  audit behavior.
- Production credentials belong in the server's protected `.env` or secret
  manager.
- After every change: typecheck/build, commit, push `origin main`, redeploy, and
  verify `/api/healthz` and the public site.
