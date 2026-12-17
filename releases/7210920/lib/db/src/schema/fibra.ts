import {
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const organizationsTable = pgTable("fibra_organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const membershipsTable = pgTable(
  "fibra_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    role: text("role").notNull().default("owner"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fibra_memberships_org_user_idx").on(table.organizationId, table.userId),
    index("fibra_memberships_user_idx").on(table.userId),
  ],
);

export const demarcationsTable = pgTable(
  "fibra_demarcations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerOrganizationId: uuid("provider_organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code").notNull(),
    city: text("city").notNull(),
    address: text("address"),
    latitude: numeric("latitude", { precision: 10, scale: 7, mode: "number" }),
    longitude: numeric("longitude", { precision: 10, scale: 7, mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_demarcations_provider_idx").on(table.providerOrganizationId)],
);

export const odpGroupsTable = pgTable(
  "fibra_odp_groups",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerOrganizationId: uuid("provider_organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_odp_groups_provider_idx").on(table.providerOrganizationId)],
);

export const odpsTable = pgTable(
  "fibra_odps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerOrganizationId: uuid("provider_organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    demarcationId: uuid("demarcation_id")
      .notNull()
      .references(() => demarcationsTable.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    code: text("code").notNull(),
    city: text("city").notNull(),
    address: text("address"),
    latitude: numeric("latitude", { precision: 10, scale: 7, mode: "number" }),
    longitude: numeric("longitude", { precision: 10, scale: 7, mode: "number" }),
    capacity: integer("capacity").notNull(),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("fibra_odps_provider_idx").on(table.providerOrganizationId),
    index("fibra_odps_demarcation_idx").on(table.demarcationId),
  ],
);

export const odpGroupDemarcationsTable = pgTable(
  "fibra_odp_group_demarcations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => odpGroupsTable.id, { onDelete: "cascade" }),
    demarcationId: uuid("demarcation_id")
      .notNull()
      .references(() => demarcationsTable.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("fibra_group_demarcation_pair_idx").on(table.groupId, table.demarcationId),
    index("fibra_group_demarcations_demarcation_idx").on(table.demarcationId),
  ],
);

export const odpGroupOdpsTable = pgTable(
  "fibra_odp_group_odps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => odpGroupsTable.id, { onDelete: "cascade" }),
    odpId: uuid("odp_id")
      .notNull()
      .references(() => odpsTable.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("fibra_group_odp_pair_idx").on(table.groupId, table.odpId),
    index("fibra_group_odps_odp_idx").on(table.odpId),
  ],
);

export const portsTable = pgTable(
  "fibra_ports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    odpId: uuid("odp_id")
      .notNull()
      .references(() => odpsTable.id, { onDelete: "cascade" }),
    portNumber: integer("port_number").notNull(),
    status: text("status").notNull().default("available"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fibra_ports_odp_number_idx").on(table.odpId, table.portNumber),
    index("fibra_ports_status_idx").on(table.status),
  ],
);

export const priceRulesTable = pgTable(
  "fibra_price_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerOrganizationId: uuid("provider_organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    scope: text("scope").notNull(),
    targetId: uuid("target_id").notNull(),
    monthlyPrice: numeric("monthly_price", { precision: 12, scale: 2, mode: "number" }).notNull(),
    currency: text("currency").notNull().default("IDR"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fibra_price_rules_scope_target_idx").on(table.scope, table.targetId),
    index("fibra_price_rules_provider_idx").on(table.providerOrganizationId),
  ],
);

export const subscriptionsTable = pgTable(
  "fibra_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ispOrganizationId: uuid("isp_organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "restrict" }),
    providerOrganizationId: uuid("provider_organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "restrict" }),
    portId: uuid("port_id")
      .notNull()
      .references(() => portsTable.id, { onDelete: "restrict" }),
    monthlyPrice: numeric("monthly_price", { precision: 12, scale: 2, mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    status: text("status").notNull().default("active"),
    startDate: date("start_date", { mode: "string" }).notNull(),
    nextBillingDate: date("next_billing_date", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("fibra_subscriptions_isp_idx").on(table.ispOrganizationId),
    index("fibra_subscriptions_provider_idx").on(table.providerOrganizationId),
    index("fibra_subscriptions_port_idx").on(table.portId),
  ],
);

export const invoicesTable = pgTable(
  "fibra_invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceNumber: text("invoice_number").notNull().unique(),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => subscriptionsTable.id, { onDelete: "restrict" }),
    ispOrganizationId: uuid("isp_organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "restrict" }),
    providerOrganizationId: uuid("provider_organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "restrict" }),
    serviceLabel: text("service_label").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2, mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    billingStart: date("billing_start", { mode: "string" }).notNull(),
    billingEnd: date("billing_end", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    status: text("status").notNull().default("unpaid"),
    paymentMode: text("payment_mode").notNull().default("fibra_managed"),
    paymentBankName: text("payment_bank_name"),
    paymentAccountName: text("payment_account_name"),
    paymentAccountNumber: text("payment_account_number"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("fibra_invoices_isp_idx").on(table.ispOrganizationId),
    index("fibra_invoices_provider_idx").on(table.providerOrganizationId),
    index("fibra_invoices_due_idx").on(table.dueDate, table.status),
    uniqueIndex("fibra_invoices_subscription_billing_start_idx").on(table.subscriptionId, table.billingStart),
  ],
);

export const invoiceRemindersTable = pgTable(
  "fibra_invoice_reminders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoicesTable.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id").notNull().default("fibra-system"),
    channel: text("channel").notNull().default("manual"),
    deliveryStatus: text("delivery_status").notNull().default("recorded"),
    idempotencyKey: text("idempotency_key"),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    deliveryErrorCode: text("delivery_error_code"),
    note: text("note"),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("fibra_invoice_reminders_invoice_idx").on(table.invoiceId),
    index("fibra_invoice_reminders_delivery_idx").on(table.deliveryStatus, table.nextAttemptAt),
    uniqueIndex("fibra_invoice_reminders_idempotency_idx").on(table.idempotencyKey),
  ],
);

export type Organization = typeof organizationsTable.$inferSelect;
export type Membership = typeof membershipsTable.$inferSelect;
export type Demarcation = typeof demarcationsTable.$inferSelect;
export type OdpGroup = typeof odpGroupsTable.$inferSelect;
export type Odp = typeof odpsTable.$inferSelect;
export type Port = typeof portsTable.$inferSelect;
export type PriceRule = typeof priceRulesTable.$inferSelect;
export type Subscription = typeof subscriptionsTable.$inferSelect;
export type Invoice = typeof invoicesTable.$inferSelect;
