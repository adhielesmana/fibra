# Fibra

Fibra is a multi-tenant FTTH open-access marketplace. Network providers publish demarcations, ODP locations, port capacity, groups, and recurring prices; ISPs search verified coverage, reserve ports, and follow installation through activation and billing.

## Source of truth

- The product requirements are in [`attached_assets/ftth_open_access_marketplace_prd_architecture_blueprint_1796553052800.md`](attached_assets/ftth_open_access_marketplace_prd_architecture_blueprint_1796553052800.md).
- This README describes the code that exists today, how it is organized, and how to run or install it.
- [`replit.md`](replit.md) contains short contributor instructions. It is not a product specification.
- Earlier overlapping project-guide and self-hosting documents have been removed so contributors use one current handoff.

## Product workflows

### Provider network

- Provider business details are reviewed by a platform superadmin before its capacity appears in ISP coverage search. Inventory can be prepared while verification is pending.
- Manage demarcation points, ODP boxes, coordinates, capacity, availability, and ODP groups. An ODP group can link to multiple demarcations and ODPs.
- View provider-owned inventory on a map using exact coordinates; the ISP coverage map uses rounded coordinates and does not expose an address, provider code, or port ID before dispatch.
- Set recurring IDR prices at port, ODP, or group level. The effective price is **port → ODP → group**.
- Import parsed inventory records through the provider import endpoint. CSV, GeoJSON, KML, and KMZ parsing belongs in the web client.

### ISP access and service activation

1. Complete business verification (KYB); a platform superadmin reviews the ISP profile. Unverified ISP workspaces cannot search or reserve capacity.
2. Search nearby, priced provider capacity. Coverage uses straight-line distance and each provider's maximum drop setting.
3. Reserve one available port. The API locks capacity atomically, holds the monthly price in the ISP wallet, and uses a provider-configured expiry (48 hours by default).
4. A provider dispatches a work order. The exact service location is then available to the assigned technician and both transaction parties.
5. The technician uploads four required evidence types and an optical power reading. SLA time can be paused while a documented site exception is open.
6. The ISP accepts or returns the installation evidence. Provider provisioning defaults to a manual NOC queue. A provider confirms the OLT change before Fibra activates the subscription and creates the first prorated invoice.

The old unmasked `GET /marketplace` endpoint and direct `POST /subscriptions` activation path are retired with HTTP 410. Use `GET /coverage`, `POST /reservations`, and the order workflow instead.

### Billing and support

- Reservation holds are visible separately from wallet balance. Wallet entries are append-only.
- Invoices recur monthly. The initial month is prorated. Fibra-managed activation captures that first charge from the ISP wallet; direct-to-provider activation releases the wallet hold and leaves the invoice payable to the provider.
- Providers choose Fibra-managed or direct-to-provider bank transfer. Each invoice stores its payment route and destination details. The ISP submits a bank reference; Fibra's superadmin verifies Fibra-managed receipts, while provider owners/admins verify direct receipts.
- Fibra-managed paid invoices are included in monthly provider statements. Direct-to-provider invoices stay outside provider settlements. When the provider confirms a direct transfer, Fibra records a separate commission receivable using the configured rate; the provider submits a fee transfer reference and a superadmin reconciles it independently.
- A superadmin records a bank reference when marking a Fibra-managed supplier statement released. This is an audit record, not a money transfer. Fibra does not initiate bank transfers.
- Scheduled email reminders run three days before an invoice is due, on the due date, and 7 and 14 days overdue. They go to verified ISP owners/admins, pause while a transfer awaits review, and retry up to five times. SMTP is required; the invoice screen still allows a provider to log a manual reminder.
- Ticket records include severity-based response deadlines. Administrators can also record a wallet credit after independently confirming a bank transfer.

### Platform access

- Tenant data is scoped to the signed-in workspace. Membership roles are `owner`, `admin`, and `member`.
- Owners and admins can invite users by email as admins or members. Invitations expire after seven days; recipients must register or sign in with the invited address and use the emailed invitation link. Users can switch among every workspace they belong to.
- The separate platform superadmin role can inspect all tenant inventory and operations, review KYB, edit organizations, memberships, network inventory, provider settings, subscriptions, invoices, verification profiles, and support records, and administer wallets and settlements through audited actions. Deleting an organization removes its tenant data and is irreversible.
- Fibra manages email/password accounts and sessions in PostgreSQL. Superadmin access is granted to an existing account through the seed command below. Do not store passwords in source or use a shared default password.

## Current limits (do not assume these are live integrations)

- The OLT/API adapter is not implemented. Selecting automatic provisioning returns an explicit configuration error; manual NOC confirmation is the supported path.
- No card processor, automatic bank reconciliation, automated wallet top-up, or actual supplier payout is configured.
- No card processor, automatic bank reconciliation, automated wallet top-up, or actual supplier payout is configured. Transfers are verified and recorded by an authorized person.
- Direct-to-provider ISP payments are never counted as money received by Fibra. Providers must separately pay any commission receivable to Fibra's configured bank account, and a superadmin must confirm that fee transfer. Confirm the commercial and tax treatment before enabling this mode.
- Automated SLA rebates, tax calculation (VAT/PPN or withholding), and jurisdiction-specific settlement rules are not configured.
- Distance checks use straight-line Haversine calculations, not street routing. This is suitable for screening, not a final engineering survey.
- Technician screens are mobile-friendly, but offline sync and a background upload queue are not implemented.

## Architecture

| Path | Responsibility |
| --- | --- |
| `artifacts/fibra/` | React/Vite web application, map views, provider and ISP consoles |
| `artifacts/api-server/` | Express API, Fibra-managed session authentication, tenant-scoped routes, expiry/billing jobs, superadmin seeding |
| `lib/db/src/schema/` | PostgreSQL/Drizzle schema |
| `lib/db/drizzle/` | Versioned SQL migrations used by self-hosted installs |
| `lib/api-spec/openapi.yaml` | API contract source |
| `lib/api-client-react/` | Generated React Query client (do not edit generated files) |
| `lib/api-zod/` | Generated request/response validation |
| `docker-compose.yml`, `Dockerfile` | PostgreSQL, migration, API, and web containers |
| `deploy/nginx/fibra.conf.template` | Host Nginx reverse proxy |
| `install.sh` | Ubuntu/Debian one-command installer |

The application runtime has no Replit SDK or Replit service dependency. The Docker build excludes Replit workspace metadata. Authentication uses Fibra-managed email/password accounts and database-backed sessions; no external auth provider is required.

## Self-host installation

Requirements: an Ubuntu or Debian server, a domain pointed to it, and inbound TCP 80/443.

```bash
sudo ./install.sh
```

The installer installs Docker/Compose, host Nginx, and Certbot; asks for the domain, certificate email, and an optional SMTP URL/sender; generates a database password; writes a mode-`600` `.env`; builds the containers; and configures HTTPS. Leave SMTP blank to disable invitation and reminder email until it is configured. URL-encode special characters in SMTP credentials. It does not replace unrelated Nginx sites.

To enable email later, set `EMAIL_SMTP_URL` and `EMAIL_FROM` in the server's `.env`, then run `sudo docker compose up -d --force-recreate api`. Keep the `.env` file private; the SMTP URL contains the mail account credentials.

The stack keeps PostgreSQL data and technician evidence in Docker volumes. Production schema migrations run through the Compose migration service before the API starts.

Create the initial platform superadmin after installation:

```bash
sudo docker compose run --rm api \
  node /app/dist/seed-superadmin.mjs \
  --email admin@example.com
```

First register a Fibra account using that email address and a strong, unique password. Then run the command to grant that existing account platform superadmin access. The seed command never creates an account or sets a password. Seeding in a development workspace does not create the production user.

Operate and update:

```bash
sudo docker compose ps
sudo docker compose logs -f api
sudo docker compose up -d --build
```

Back up PostgreSQL before upgrades or maintenance:

```bash
sudo docker compose exec -T db sh -c \
  'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > "fibra-$(date +%F).sql"
```

The installer provisions a self-hosted database; it does not copy records from a development or other server. Existing self-hosted database volumes remain the source of their current accounts, workspaces, and data.

## Development and verification

Use Node.js 24 and pnpm 10.26.1:

```bash
pnpm install --frozen-lockfile
pnpm --filter @workspace/api-spec run codegen
pnpm --filter @workspace/api-server run typecheck
pnpm --filter @workspace/fibra run typecheck
pnpm run typecheck
```

For local development outside Replit, provide a PostgreSQL `DATABASE_URL` through a local environment/secrets manager. Never put credentials in Markdown, tracked files, or browser code.

When changing the API, update `lib/api-spec/openapi.yaml` and regenerate the client. When changing tables, update `lib/db/src/schema/` and generate a versioned migration:

```bash
pnpm --filter @workspace/db run generate
```

`pnpm --filter @workspace/db run push` is only for the development database. Never run `push` against production; use versioned migrations and back up first.

## Data and security boundaries

- Tenant scoping and role checks belong in API handlers. UI route guards are not authorization.
- Use `/coverage` for ISP discovery. Never add exact infrastructure addresses or port identifiers to the public coverage response.
- Reservation, wallet, invoice, order-event, settlement, and admin audit records represent commercial operations. Do not mutate them casually or claim an external transfer happened unless it was independently confirmed.
- Treat superadmin delete actions as destructive; the API retains an audit entry and removes required dependents transactionally.
- Keep `.env`, database credentials, passwords, and backups out of Git.
