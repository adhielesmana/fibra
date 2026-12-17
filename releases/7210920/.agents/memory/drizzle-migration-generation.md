---
name: Drizzle migration generation
description: Reliable Drizzle Kit migration generation in this workspace.
---

Generate migrations with the `@workspace/db` package's `generate` script, which supplies the PostgreSQL dialect and relative schema/output paths. Avoid passing `--config` to `drizzle-kit generate` here: the current absolute `out` path in the config was joined incorrectly while locating the prior snapshot.

**Why:** Drizzle Kit failed to find `meta/0000_snapshot.json` when generation used the config, but succeeded with explicit relative paths.

**How to apply:** Use `pnpm --filter @workspace/db run generate -- --name <migration_name>` for future schema changes; continue using the configured `push` command for the development database.
