import {
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { organizationsTable, portsTable, subscriptionsTable } from "./fibra";

export const fibraBusinessProfilesTable = pgTable("fibra_business_profiles", {
  organizationId: uuid("organization_id").primaryKey().references(() => organizationsTable.id, { onDelete: "cascade" }),
  legalName: text("legal_name"),
  registrationNumber: text("registration_number"),
  taxNumber: text("tax_number"),
  telecomLicense: text("telecom_license"),
  asn: text("asn"),
  kybStatus: text("kyb_status").notNull().default("draft"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedBy: text("reviewed_by"),
  reviewNote: text("review_note"),
  documents: jsonb("documents").$type<Array<{ label: string; storageKey: string }>>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const fibraReservationsTable = pgTable(
  "fibra_reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portId: uuid("port_id").notNull().references(() => portsTable.id, { onDelete: "restrict" }),
    ispOrganizationId: uuid("isp_organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    providerOrganizationId: uuid("provider_organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    status: text("status").notNull().default("reserved"),
    monthlyPrice: numeric("monthly_price", { precision: 12, scale: 2, mode: "number" }).notNull(),
    currency: text("currency").notNull().default("IDR"),
    customerLatitude: numeric("customer_latitude", { precision: 10, scale: 7, mode: "number" }),
    customerLongitude: numeric("customer_longitude", { precision: 10, scale: 7, mode: "number" }),
    customerLabel: text("customer_label"),
    dropDistanceMeters: integer("drop_distance_meters"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    convertedAt: timestamp("converted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("fibra_reservations_isp_idx").on(table.ispOrganizationId, table.createdAt),
    index("fibra_reservations_provider_idx").on(table.providerOrganizationId, table.createdAt),
    index("fibra_reservations_expiry_idx").on(table.status, table.expiresAt),
  ],
);

export const fibraOrdersTable = pgTable(
  "fibra_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    circuitId: text("circuit_id").notNull().unique(),
    reservationId: uuid("reservation_id").notNull().references(() => fibraReservationsTable.id, { onDelete: "restrict" }),
    subscriptionId: uuid("subscription_id").references(() => subscriptionsTable.id, { onDelete: "set null" }),
    state: text("state").notNull().default("PORT_RESERVED"),
    customerAddress: text("customer_address"),
    ontSerial: text("ont_serial"),
    ontMac: text("ont_mac"),
    accessMode: text("access_mode"),
    handoverPop: text("handover_pop"),
    svlan: integer("svlan"),
    cvlan: integer("cvlan"),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    terminatedAt: timestamp("terminated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("fibra_orders_reservation_idx").on(table.reservationId),
    index("fibra_orders_state_idx").on(table.state, table.updatedAt),
  ],
);

export const fibraOrderEventsTable = pgTable(
  "fibra_order_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id").notNull().references(() => fibraOrdersTable.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id").notNull(),
    actorOrganizationId: uuid("actor_organization_id").references(() => organizationsTable.id, { onDelete: "set null" }),
    fromState: text("from_state"),
    toState: text("to_state").notNull(),
    note: text("note"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_order_events_order_idx").on(table.orderId, table.createdAt)],
);

export const fibraWorkOrdersTable = pgTable(
  "fibra_work_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id").notNull().references(() => fibraOrdersTable.id, { onDelete: "restrict" }),
    technicianUserId: text("technician_user_id"),
    status: text("status").notNull().default("unassigned"),
    priority: text("priority").notNull().default("P2"),
    slaDeadlineAt: timestamp("sla_deadline_at", { withTimezone: true }),
    slaPausedAt: timestamp("sla_paused_at", { withTimezone: true }),
    slaPausedSeconds: integer("sla_paused_seconds").notNull().default(0),
    assignedAt: timestamp("assigned_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    exceptionCode: text("exception_code"),
    exceptionNote: text("exception_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_work_orders_assignee_idx").on(table.technicianUserId, table.status)],
);

export const fibraInstallationProofsTable = pgTable(
  "fibra_installation_proofs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workOrderId: uuid("work_order_id").notNull().references(() => fibraWorkOrdersTable.id, { onDelete: "restrict" }),
    technicianUserId: text("technician_user_id").notNull(),
    photoType: text("photo_type").notNull(),
    storageKey: text("storage_key").notNull(),
    capturedLatitude: numeric("captured_latitude", { precision: 10, scale: 7, mode: "number" }),
    capturedLongitude: numeric("captured_longitude", { precision: 10, scale: 7, mode: "number" }),
    opmDbmValue: numeric("opm_dbm_value", { precision: 5, scale: 2, mode: "number" }),
    ontSerial: text("ont_serial"),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_installation_proofs_work_order_idx").on(table.workOrderId)],
);

export const fibraWalletAccountsTable = pgTable(
  "fibra_wallet_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull().unique().references(() => organizationsTable.id, { onDelete: "restrict" }),
    balance: numeric("balance", { precision: 14, scale: 2, mode: "number" }).notNull().default(0),
    heldBalance: numeric("held_balance", { precision: 14, scale: 2, mode: "number" }).notNull().default(0),
    currency: text("currency").notNull().default("IDR"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_wallet_accounts_org_idx").on(table.organizationId)],
);

export const fibraLedgerTransactionsTable = pgTable(
  "fibra_ledger_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    orderId: uuid("order_id").references(() => fibraOrdersTable.id, { onDelete: "set null" }),
    type: text("type").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    balanceAfter: numeric("balance_after", { precision: 14, scale: 2, mode: "number" }).notNull(),
    heldBalanceAfter: numeric("held_balance_after", { precision: 14, scale: 2, mode: "number" }).notNull(),
    reference: text("reference"),
    actorUserId: text("actor_user_id").notNull(),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("fibra_ledger_org_idx").on(table.organizationId, table.createdAt),
    uniqueIndex("fibra_ledger_idempotency_idx").on(table.idempotencyKey),
  ],
);

export const fibraTicketsTable = pgTable(
  "fibra_tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketNumber: text("ticket_number").notNull().unique(),
    orderId: uuid("order_id").notNull().references(() => fibraOrdersTable.id, { onDelete: "restrict" }),
    openedByOrganizationId: uuid("opened_by_organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    providerOrganizationId: uuid("provider_organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    severity: text("severity").notNull().default("P2"),
    status: text("status").notNull().default("open"),
    title: text("title").notNull(),
    description: text("description").notNull(),
    slaDeadlineAt: timestamp("sla_deadline_at", { withTimezone: true }).notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_tickets_provider_idx").on(table.providerOrganizationId, table.status, table.slaDeadlineAt)],
);

export const fibraTicketMessagesTable = pgTable(
  "fibra_ticket_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketId: uuid("ticket_id").notNull().references(() => fibraTicketsTable.id, { onDelete: "restrict" }),
    organizationId: uuid("organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    authorUserId: text("author_user_id").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_ticket_messages_idx").on(table.ticketId, table.createdAt)],
);

export const fibraProviderSettingsTable = pgTable("fibra_provider_settings", {
  organizationId: uuid("organization_id").primaryKey().references(() => organizationsTable.id, { onDelete: "cascade" }),
  provisioningMode: text("provisioning_mode").notNull().default("MANUAL_NOC"),
  oltVendor: text("olt_vendor"),
  paymentMode: text("payment_mode").notNull().default("fibra_managed"),
  bankName: text("bank_name"),
  bankAccountName: text("bank_account_name"),
  bankAccountNumber: text("bank_account_number"),
  maxDropMeters: integer("max_drop_meters").notNull().default(250),
  reservationTtlHours: integer("reservation_ttl_hours").notNull().default(48),
  capacityBuffer: integer("capacity_buffer").notNull().default(0),
  platformCommissionBps: integer("platform_commission_bps").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const fibraSettlementsTable = pgTable(
  "fibra_settlements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerOrganizationId: uuid("provider_organization_id").notNull().references(() => organizationsTable.id, { onDelete: "restrict" }),
    periodStart: date("period_start", { mode: "string" }).notNull(),
    periodEnd: date("period_end", { mode: "string" }).notNull(),
    grossAmount: numeric("gross_amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    platformFee: numeric("platform_fee", { precision: 14, scale: 2, mode: "number" }).notNull().default(0),
    slaPenalty: numeric("sla_penalty", { precision: 14, scale: 2, mode: "number" }).notNull().default(0),
    netAmount: numeric("net_amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    currency: text("currency").notNull().default("IDR"),
    status: text("status").notNull().default("pending"),
    bankReference: text("bank_reference"),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("fibra_settlements_provider_idx").on(table.providerOrganizationId, table.status),
    uniqueIndex("fibra_settlements_period_idx").on(table.providerOrganizationId, table.periodStart, table.periodEnd),
  ],
);

export const fibraPlatformPaymentSettingsTable = pgTable("fibra_platform_payment_settings", {
  id: text("id").primaryKey().default("global"),
  bankName: text("bank_name"),
  bankAccountName: text("bank_account_name"),
  bankAccountNumber: text("bank_account_number"),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
