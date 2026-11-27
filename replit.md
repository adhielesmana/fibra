# Fibra workspace

Multi-app workspace prepared for Fibra. The Fibra web artifact is an unmodified platform scaffold; marketplace features belong to the follow-up build.

## Run & Operate

- Install dependencies with `pnpm install --frozen-lockfile`.
- Start Fibra through the managed workflow `artifacts/fibra: web`.
- Start the shared API, when needed, through `artifacts/api-server: API Server`.
- Do not run a root `pnpm dev` or create replacement workflows: artifact workflows supply ports and base paths.
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- The empty web scaffold needs no credentials. Future database-backed features require `DATABASE_URL`; no database setup or schema changes were made in this preparation step.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/fibra/` — separate React + Vite package, `@workspace/fibra`, served at `/`.
- `artifacts/api-server/` — preserved platform API scaffold, routed under `/api`.
- `artifacts/mockup-sandbox/` — preserved platform canvas scaffold, routed under `/__mockup`.
- `lib/` — shared database, API specification, generated client, and validation packages.
- `scripts/` — workspace utilities and platform post-merge setup.
- Each artifact's `.replit-artifact/artifact.toml` owns its routing and managed services. Change it only through the validated artifact configuration workflow.

## Architecture decisions

- This project started clean: there is no legacy application to copy or visually match. `.migration-backup/` contains only the platform scaffold marker.
- Preserve platform-created scaffolding. Do not treat it as a pre-existing Fibra implementation.
- Fibra owns the root preview route so the workspace opens its web app; additional apps must have distinct route prefixes.

## Product

Not implemented yet. Marketplace pages, data models, authentication, payments, and integrations are outside workspace preparation.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
