# Fibra

Fibra is an FTTH access-network marketplace. Network providers publish demarcation points, ODPs, port capacity, groups, and recurring prices. ISPs discover available ports and manage subscriptions and billing from a shared catalog.

## Product capabilities

- Provider workspaces for demarcations, ODPs, capacity, groups, and price rules.
- ISP marketplace for searching available ports and subscribing to provider capacity.
- Price lookup precedence: port price, then ODP price, then ODP-group price.
- Tenant memberships for provider and ISP workspaces.
- Subscription and invoice views, payment-status updates, and manually recorded invoice reminders.
- Global superadmin console for reviewing, editing, and deleting tenant records, with an admin activity log.

The current billing flow manages subscription and invoice records; automated invoice generation, reminder delivery, and payment-provider settlement are not configured.

## Run locally

This repository uses a pnpm workspace with separate web and API artifacts. In Replit, use the configured workflows rather than creating replacement run commands:

- `artifacts/fibra: web` — React/Vite marketplace.
- `artifacts/api-server: API Server` — Express API under `/api`.

Useful checks and generation commands:

```bash
pnpm install --frozen-lockfile
pnpm --filter @workspace/api-server run typecheck
pnpm --filter @workspace/fibra run typecheck
pnpm --filter @workspace/api-spec run codegen
```

For a database schema change, generate a versioned migration with:

```bash
pnpm --filter @workspace/db run generate -- --name descriptive_name
```

`pnpm --filter @workspace/db run push` is for the development database only. Do not point it at production.

## Self-host

The web app, API, PostgreSQL, and migrations run in Docker Compose. Host Nginx and Certbot handle public traffic and TLS. Install on a supported Ubuntu or Debian server with:

```bash
sudo bash ./install.sh
```

Before installation, configure DNS and create a self-managed production Clerk application. The installer saves the Clerk keys in the server's protected `.env` file; Replit-managed development auth is not used by the self-hosted deployment.

Read [the complete self-hosting guide](docs/self-hosting.md) for prerequisites, environment settings, first-superadmin provisioning, upgrades, backups, and troubleshooting. Read [the project guide](docs/project-guide.md) for architecture and development handoff details.

## Security

- Never commit `.env`, Clerk secrets, passwords, or database credentials.
- Do not set a shared/default superadmin password. The seed command creates an account without setting a password and only grants the role after the email is verified.
- Superadmin deletions can remove dependent inventory, subscriptions, invoices, and reminders. Admin activity records are retained.
- The Replit development Clerk tenant and a self-hosted production Clerk tenant have separate users and keys.
