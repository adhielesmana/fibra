import { index, integer, numeric, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { invoicesTable, organizationsTable } from "./fibra";

export const fibraInvoicePaymentClaimsTable = pgTable(
  "fibra_invoice_payment_claims",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id").notNull().references(() => invoicesTable.id, { onDelete: "cascade" }),
    payerOrganizationId: uuid("payer_organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    paymentMode: text("payment_mode").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    bankReference: text("bank_reference").notNull(),
    status: text("status").notNull().default("pending"),
    submittedByUserId: text("submitted_by_user_id").notNull(),
    reviewedByUserId: text("reviewed_by_user_id"),
    reviewNote: text("review_note"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("fibra_invoice_payment_claim_pending_idx")
      .on(table.invoiceId)
      .where(sql`${table.status} = 'pending'`),
    index("fibra_invoice_payment_claim_org_idx").on(table.payerOrganizationId, table.submittedAt),
    index("fibra_invoice_payment_claim_status_idx").on(table.status, table.submittedAt),
  ],
);

export const fibraInvoicePaymentNotificationsTable = pgTable(
  "fibra_invoice_payment_notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    claimId: uuid("claim_id")
      .notNull()
      .references(() => fibraInvoicePaymentClaimsTable.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    deliveryErrorCode: text("delivery_error_code"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fibra_invoice_payment_notification_claim_idx").on(table.claimId),
    index("fibra_invoice_payment_notification_delivery_idx").on(table.status, table.nextAttemptAt),
  ],
);

export const fibraProviderFeeReceivablesTable = pgTable(
  "fibra_provider_fee_receivables",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id").notNull().references(() => invoicesTable.id, { onDelete: "cascade" }),
    providerOrganizationId: uuid("provider_organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    invoiceAmount: numeric("invoice_amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    commissionBps: integer("commission_bps").notNull(),
    feeAmount: numeric("fee_amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    status: text("status").notNull().default("outstanding"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fibra_provider_fee_receivable_invoice_idx").on(table.invoiceId),
    index("fibra_provider_fee_receivable_provider_idx").on(table.providerOrganizationId, table.status),
    index("fibra_provider_fee_receivable_status_idx").on(table.status, table.createdAt),
  ],
);

export const fibraProviderFeePaymentClaimsTable = pgTable(
  "fibra_provider_fee_payment_claims",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    receivableId: uuid("receivable_id").notNull().references(() => fibraProviderFeeReceivablesTable.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    bankReference: text("bank_reference").notNull(),
    status: text("status").notNull().default("pending"),
    submittedByUserId: text("submitted_by_user_id").notNull(),
    reviewedByUserId: text("reviewed_by_user_id"),
    reviewNote: text("review_note"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("fibra_provider_fee_payment_claim_pending_idx")
      .on(table.receivableId)
      .where(sql`${table.status} = 'pending'`),
    index("fibra_provider_fee_payment_claim_receivable_idx").on(table.receivableId, table.submittedAt),
    index("fibra_provider_fee_payment_claim_status_idx").on(table.status, table.submittedAt),
  ],
);
