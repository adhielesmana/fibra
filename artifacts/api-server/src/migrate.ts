import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "@workspace/db";
import { logger } from "./lib/logger";

const migrationsFolder =
  process.env.DB_MIGRATIONS_DIR ??
  path.resolve(process.cwd(), "lib/db/drizzle");

try {
  await migrate(db, { migrationsFolder });
  logger.info({ migrationsFolder }, "Database migrations applied");
} catch (error) {
  logger.error({ err: error, migrationsFolder }, "Database migration failed");
  process.exitCode = 1;
} finally {
  await pool.end();
}
