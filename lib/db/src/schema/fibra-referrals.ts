import { index, numeric, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { organizationsTable } from "./fibra";

export const fibraWalletTopupsTable = pgTable(
  "fibra_wallet_topups",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    amount: numeric("amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    currency: text("currency").notNull().default("IDR"),
    bankReference: text("bank_reference").notNull(),
    status: text("status").notNull().default("pending"),
    submittedByUserId: text("submitted_by_user_id").notNull(),
    reviewedByUserId: text("reviewed_by_user_id"),
    reviewNote: text("review_note"),
    ledgerTransactionId: uuid("ledger_transaction_id"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("fibra_wallet_topup_org_reference_idx").on(table.organizationId, table.bankReference),
    index("fibra_wallet_topup_org_idx").on(table.organizationId, table.submittedAt),
    index("fibra_wallet_topup_status_idx").on(table.status, table.submittedAt),
  ],
);

export const fibraReferralSettingsTable = pgTable("fibra_referral_settings", {
  id: text("id").primaryKey().default("global"),
  ispRewardAmount: numeric("isp_reward_amount", { precision: 14, scale: 2, mode: "number" }).notNull().default(0),
  providerRewardAmount: numeric("provider_reward_amount", { precision: 14, scale: 2, mode: "number" }).notNull().default(0),
  updatedByUserId: text("updated_by_user_id"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const fibraReferralCodesTable = pgTable(
  "fibra_referral_codes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull().references(() => organizationsTable.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fibra_referral_code_org_idx").on(table.organizationId),
    uniqueIndex("fibra_referral_code_value_idx").on(table.code),
  ],
);

export const fibraReferralsTable = pgTable(
  "fibra_referrals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    referrerOrganizationId: uuid("referrer_organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    referredOrganizationId: uuid("referred_organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    referralCode: text("referral_code").notNull(),
    rewardAmount: numeric("reward_amount", { precision: 14, scale: 2, mode: "number" }).notNull().default(0),
    currency: text("currency").notNull().default("IDR"),
    status: text("status").notNull().default("pending"),
    firstPaymentReference: text("first_payment_reference"),
    rewardLedgerTransactionId: uuid("reward_ledger_transaction_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    firstPaymentAt: timestamp("first_payment_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("fibra_referral_referred_org_idx").on(table.referredOrganizationId),
    index("fibra_referral_referrer_idx").on(table.referrerOrganizationId, table.createdAt),
    index("fibra_referral_status_idx").on(table.status, table.createdAt),
  ],
);
