import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizationsTable } from "./fibra";

export const fibraWorkspaceInvitationsTable = pgTable(
  "fibra_workspace_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull().references(() => organizationsTable.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    status: text("status").notNull().default("pending"),
    invitedByUserId: text("invited_by_user_id").notNull(),
    acceptedByUserId: text("accepted_by_user_id"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fibra_workspace_invites_pending_email_idx")
      .on(table.organizationId, sql`lower(${table.email})`)
      .where(sql`${table.status} = 'pending'`),
    index("fibra_workspace_invites_org_idx").on(table.organizationId, table.createdAt),
    index("fibra_workspace_invites_expiry_idx").on(table.status, table.expiresAt),
  ],
);

export const fibraWorkspaceBillingContactsTable = pgTable(
  "fibra_workspace_billing_contacts",
  {
    organizationId: uuid("organization_id")
      .primaryKey()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    verifiedEmail: text("verified_email"),
    pendingEmail: text("pending_email"),
    verificationTokenHash: text("verification_token_hash").unique(),
    verificationExpiresAt: timestamp("verification_expires_at", { withTimezone: true }),
    lastVerificationRequestAt: timestamp("last_verification_request_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

export const fibraWorkspaceBillingReminderSchedulesTable = pgTable(
  "fibra_workspace_billing_reminder_schedules",
  {
    organizationId: uuid("organization_id")
      .primaryKey()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    checkpoints: integer("checkpoints").array().notNull().default(sql`ARRAY[-3, 0, 7, 14]::integer[]`),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);
