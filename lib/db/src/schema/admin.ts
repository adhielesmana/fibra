import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const platformAdminsTable = pgTable("fibra_platform_admins", {
  userId: text("user_id").primaryKey(),
  email: text("email").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const platformAdminAuditTable = pgTable(
  "fibra_platform_admin_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: text("actor_user_id").notNull(),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id").notNull(),
    changes: jsonb("changes").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_platform_admin_audit_created_idx").on(table.createdAt)],
);
