# Fibra project guide

This file is the product and codebase handoff for agents working on Fibra. For server installation, use [self-hosting.md](./self-hosting.md).

## Product

Fibra is a multi-tenant FTTH-as-a-service marketplace:

- **Network providers** publish demarcation points, ODP boxes and their locations, port capacity, ODP groups, and recurring prices.
- **ISPs** search network inventory and subscribe to available ODP ports.
- A demarcation point may be associated with multiple ODP groups.
- Effective price lookup is **specific port → ODP → ODP group**. Provider prices currently use IDR.
- Workspaces have memberships and roles. A platform superadmin can inspect all provider and ISP tenants.

## Implemented behavior

- Provider inventory CRUD for demarcations, ODPs, groups, ports, and pricing.
- Provider coverage map with a click/drag location picker when creating an ODP or editing an ODP location.
- ISP map-first subscription selection: click an ODP pin, choose a port, and subscribe from the map popup.
- Provider order list (ISP subscriptions) with an active-order sidebar count and automatic refresh.
- Superadmin coverage map of every mapped ODP, color-coded and filterable by provider.
- Subscription lifecycle and invoice status views.
- Manual invoice reminder records; no email/SMS reminder provider is configured.
- Platform-wide admin views for organizations, memberships, demarcations, groups, ODPs, ports, price rules, subscriptions, invoices, reminders, and recent admin activity.
- Admin edit/delete operations are protected by a server-side allowlist. Deletions that require it remove dependent records; admin audit entries are retained.
- Superadmin access is stored in `fibra_platform_admins`, separate from tenant memberships.

Automated recurring invoice generation, an external payment/settlement integration, and automatic reminder delivery are not currently configured.

## Workspace layout

| Path | Purpose |
| --- | --- |
| `artifacts/fibra/` | React/Vite web client and marketplace/admin UI |
| `artifacts/api-server/` | Express API, authentication middleware, business routes, and superadmin seed command |
| `lib/db/` | PostgreSQL connection, Drizzle schema, and versioned migrations |
| `lib/api-spec/openapi.yaml` | API contract source of truth |
| `lib/api-client-react/` | Generated React Query client |
| `lib/api-zod/` | Generated API validation/types |
| `install.sh` | Ubuntu/Debian installer for Docker Compose plus host Nginx |
| `docker-compose.yml` and `Dockerfile` | Self-hosted services and builds |
| `docs/self-hosting.md` | Production setup and operational runbook |

## Authentication and authorization

- Accounts use email/password sign-in. Passwords are hashed with scrypt and stored in `fibra_users`; active sessions are stored in `fibra_sessions` and carried in an HttpOnly, SameSite=Lax cookie.
- Tenant access comes from `fibra_memberships`; platform superadmin access comes from `fibra_platform_admins`.
- The UI checks `/api/workspace/me` to choose the workspace or `/admin` route. Admin endpoints also enforce the superadmin role on the server.
- The auth endpoints are `/api/auth/sign-up`, `/api/auth/sign-in`, `/api/auth/sign-out`, and `/api/auth/me`.
- The initial account is provisioned with `pnpm --filter @workspace/api-server run seed:superadmin -- --email ... --username ...` in development, or with the Docker command in the self-hosting guide in production.
- Without `--password` (or `SUPERADMIN_PASSWORD`), the seed command generates a password and prints it once. Pass `--password` to set a specific one or to replace an existing account's password.
- Never store a user-supplied password in source, docs, or environment configuration.

## Database and API workflow

1. Update the Drizzle schema in `lib/db/src/schema/`.
2. Generate a versioned migration:

   ```bash
   pnpm --filter @workspace/db exec drizzle-kit generate --dialect postgresql --schema ./src/schema/index.ts --out ./drizzle --name descriptive_name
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

6. Run API and web typechecks. The self-hosted Docker migration service applies versioned migration files before the API starts.

Do not run `push` or `push-force` against a production database. Production schema changes should be delivered as migrations and applied by the Compose migration service after a database backup.

## Local checks

```bash
pnpm --filter @workspace/api-server run typecheck
pnpm --filter @workspace/fibra run typecheck
pnpm --filter @workspace/api-server run build
```

The Vite build requires `PORT` and `BASE_PATH`; for a root-domain production build, use `PORT=4173 BASE_PATH=/`.

## Agent safety notes

- Read the relevant schema and route before editing; preserve the pnpm workspace boundaries.
- Keep tenant data scoped to the authenticated workspace except inside the explicitly superadmin-protected routes.
- Keep authorization checks on the server, even when the UI hides a feature.
- Treat admin delete operations as destructive and retain the confirmation and audit behavior.
- Production credentials belong in the server’s protected `.env` or secret manager. Never copy development keys into a production server.
- For installation and upgrades, follow [self-hosting.md](./self-hosting.md) instead of inventing one-off Docker or Nginx steps.
