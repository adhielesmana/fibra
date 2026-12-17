import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { organizationsTable } from "./fibra";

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

export const providerFeeExportPresetsTable = pgTable(
  "fibra_provider_fee_export_presets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    providerOrganizationId: uuid("provider_organization_id")
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    fromDate: text("from_date"),
    toDate: text("to_date"),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("fibra_provider_fee_export_presets_name_idx").on(table.name)],
);
