---
name: Drizzle migration generation
description: Reliable Drizzle Kit migration generation in this workspace.
---

Generate migrations with explicit relative schema/output paths via the package
executor:

```bash
pnpm --filter @workspace/db exec drizzle-kit generate \
  --dialect postgresql --schema ./src/schema/index.ts --out ./drizzle \
  --name <migration_name>
```

Do not use `pnpm --filter @workspace/db run generate -- --name ...`; pnpm 10
appends the `--` separator and drizzle-kit rejects it. Do not pass `--config`:
the absolute `out` path in `drizzle.config.ts` was joined incorrectly while
locating snapshots.

**Why:** Drizzle Kit failed to find `meta/0000_snapshot.json` with the config but
succeeded with explicit relative paths.

**How to apply:** Use the exec form for future schema changes. Keep the configured
`push` command for local development only; production applies versioned
migrations.
