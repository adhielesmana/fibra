# Fibra

Fibra is an FTTH access-network marketplace. Network providers publish demarcation points, ODPs, port capacity, groups, and recurring prices. ISPs discover available ports and manage subscriptions and billing from a shared catalog.

## Product capabilities

- Provider workspaces for demarcations, ODPs, capacity, groups, and price rules.
- Provider coverage map with a click/drag map picker for ODP locations.
- ISP marketplace for searching and subscribing from the ODP map popup, with ports, price, and provider details.
- Provider order list with an active-order notification count and auto-refresh.
- Global coverage map for superadmins, color-coded and filterable by provider.
- Price lookup precedence: port price, then ODP price, then ODP-group price.
- Tenant memberships for provider and ISP workspaces.
- Subscription and invoice views, payment-status updates, and manually recorded invoice reminders.
- Global superadmin console for reviewing, editing, and deleting tenant records, with an admin activity log.

The current billing flow manages subscription and invoice records; automated invoice generation, reminder delivery, and payment-provider settlement are not configured.

## Run locally

This repository uses a pnpm workspace with separate web and API artifacts. Start each app with its workspace script:

- `pnpm --filter @workspace/fibra run dev` — React/Vite marketplace.
- `pnpm --filter @workspace/api-server run dev` — Express API under `/api`.

The web dev server requires `PORT` and `BASE_PATH`; the API requires `DATABASE_URL`. Vite proxies `/api` to `API_PROXY_TARGET` (default `http://127.0.0.1:18080`).

Useful checks and generation commands:

```bash
pnpm install --frozen-lockfile
pnpm --filter @workspace/api-server run typecheck
pnpm --filter @workspace/fibra run typecheck
pnpm --filter @workspace/api-spec run codegen
```

For a database schema change, generate a versioned migration with:

```bash
pnpm --filter @workspace/db exec drizzle-kit generate --dialect postgresql --schema ./src/schema/index.ts --out ./drizzle --name descriptive_name
```

`pnpm --filter @workspace/db run push` is for the development database only. Do not point it at production.

## Self-host

The web app, API, PostgreSQL, and migrations run in Docker Compose. Host Nginx and Certbot handle public traffic and TLS. Install on a supported Ubuntu or Debian server with:

```bash
sudo bash ./install.sh
```

Before installation, point both the apex and `www` DNS records at the server. The installer writes a production `.env` with a generated PostgreSQL password; no third-party auth service is required.

Read [the complete self-hosting guide](docs/self-hosting.md) for prerequisites, environment settings, first-superadmin provisioning, upgrades, backups, and troubleshooting. Read [the project guide](docs/project-guide.md) for architecture and development handoff details.

## Security

- Never commit `.env`, passwords, or database credentials.
- Do not set a shared/default superadmin password. The seed command generates one and prints it once, or accepts an explicit `--password`.
- Superadmin deletions can remove dependent inventory, subscriptions, invoices, and reminders. Admin activity records are retained.
- Development and production databases have separate accounts.
