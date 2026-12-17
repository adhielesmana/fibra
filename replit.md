# Fibra workspace

Fibra is a multi-tenant FTTH marketplace for network providers and ISPs. The app includes provider inventory and pricing, ISP port subscriptions, invoice/reminder views, and a server-protected platform superadmin console.

## Project handoff

- [README.md](README.md) — current product implementation, architecture, development, self-hosting, and safety boundaries.
- [attached blueprint](attached_assets/ftth_open_access_marketplace_prd_architecture_blueprint_1796553052800.md) — product requirements; do not treat unimplemented blueprint phases as shipped.

## Workflows

- Use `artifacts/fibra: web` for the Fibra web preview.
- Use `artifacts/api-server: API Server` for the shared API.
- Do not create replacement workflows or rely on a root `pnpm dev`; managed artifact workflows configure the preview ports and paths.

## Development conventions

- Keep the API contract in `lib/api-spec/openapi.yaml`; regenerate clients with `pnpm --filter @workspace/api-spec run codegen`.
- Keep database tables in `lib/db/src/schema/` and generate migrations with `pnpm --filter @workspace/db run generate`.
- Use `pnpm --filter @workspace/db run push` only for the development database. Production must use versioned migrations.
- Enforce tenant boundaries and platform roles in API routes; UI route guards are not authorization.
- Keep Fibra-managed email/password authentication in PostgreSQL; do not reintroduce an external auth provider. Never add default passwords or commit `.env` files or database credentials.

## Main packages

- `artifacts/fibra/` — React/Vite web application.
- `artifacts/api-server/` — Express API and superadmin seed command.
- `lib/db/` — PostgreSQL/Drizzle schema and migrations.
- `lib/api-spec/`, `lib/api-client-react/`, `lib/api-zod/` — OpenAPI source and generated API packages.

Fibra uses app-managed email/password accounts and database-backed sessions in every environment. The self-hosted installation uses the repository's Docker Compose stack; no external auth tenant or provider keys are required.
