import {
  boolean,
  customType,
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

const geographyPoint = customType<{ data: string; driverData: string }>({
  dataType() {
    return "geography(Point,4326)";
  },
});

export const organizationsTable = pgTable("fibra_organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  kybStatus: text("kyb_status").notNull().default("pending"),
  asn: text("asn"),
  licenseNumber: text("license_number"),
  walletBalance: numeric("wallet_balance", { precision: 14, scale: 2, mode: "number" })
    .notNull()
    .default(0),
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
    maxDropMeters: integer("max_drop_meters").notNull().default(200),
    safetyBuffer: integer("safety_buffer").notNull().default(0),
    geom: geographyPoint("geom"),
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
    status: text("status").notNull().default("IDLE"),
    reservedByIspId: uuid("reserved_by_isp_id").references(() => organizationsTable.id, {
      onDelete: "set null",
    }),
    reservationExpiresAt: timestamp("reservation_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fibra_ports_odp_number_idx").on(table.odpId, table.portNumber),
    index("fibra_ports_status_idx").on(table.status),
    index("fibra_ports_reservation_idx").on(table.reservationExpiresAt),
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
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("fibra_invoices_isp_idx").on(table.ispOrganizationId),
    index("fibra_invoices_provider_idx").on(table.providerOrganizationId),
    index("fibra_invoices_due_idx").on(table.dueDate, table.status),
  ],
);

export const invoiceRemindersTable = pgTable(
  "fibra_invoice_reminders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoicesTable.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id").notNull(),
    channel: text("channel").notNull().default("manual"),
    note: text("note"),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_invoice_reminders_invoice_idx").on(table.invoiceId)  ],
);

export const fibraInvoiceReminderSchedulesTable = pgTable(
  "fibra_invoice_reminder_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    checkpointName: text("checkpoint_name").notNull(),
    daysOffset: integer("days_offset").notNull(),
    isEnabled: boolean("is_enabled").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fibra_invoice_reminder_schedules_org_checkpoint_idx").on(
      table.organizationId,
      table.checkpointName,
    ),
  ],
);

export const ordersTable = pgTable(
  "fibra_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    circuitId: text("circuit_id").notNull(),
    ispOrganizationId: uuid("isp_organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "restrict" }),
    providerOrganizationId: uuid("provider_organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "restrict" }),
    odpId: uuid("odp_id")
      .notNull()
      .references(() => odpsTable.id, { onDelete: "restrict" }),
    portId: uuid("port_id")
      .notNull()
      .references(() => portsTable.id, { onDelete: "restrict" }),
    status: text("status").notNull().default("PORT_RESERVED"),
    customerName: text("customer_name"),
    customerAddress: text("customer_address"),
    customerLatitude: numeric("customer_latitude", { precision: 10, scale: 7, mode: "number" }),
    customerLongitude: numeric("customer_longitude", { precision: 10, scale: 7, mode: "number" }),
    dropDistanceMeters: numeric("drop_distance_meters", { precision: 8, scale: 2, mode: "number" }),
    ontSn: text("ont_sn"),
    ontMac: text("ont_mac"),
    wanMode: text("wan_mode"),
    svlan: integer("svlan"),
    cvlan: integer("cvlan"),
    monthlyPrice: numeric("monthly_price", { precision: 12, scale: 2, mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    reservationExpiresAt: timestamp("reservation_expires_at", { withTimezone: true }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("fibra_orders_circuit_idx").on(table.circuitId),
    index("fibra_orders_isp_idx").on(table.ispOrganizationId),
    index("fibra_orders_provider_idx").on(table.providerOrganizationId),
    index("fibra_orders_status_idx").on(table.status),
    index("fibra_orders_port_idx").on(table.portId),
    index("fibra_orders_expiry_idx").on(table.reservationExpiresAt),
  ],
);

export const orderEventsTable = pgTable(
  "fibra_order_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => ordersTable.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id").notNull(),
    action: text("action").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_order_events_order_idx").on(table.orderId, table.createdAt)],
);

export const installationProofsTable = pgTable(
  "fibra_installation_proofs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => ordersTable.id, { onDelete: "cascade" }),
    proofType: text("proof_type").notNull().default("installation"),
    photoUrl: text("photo_url"),
    opmDbm: numeric("opm_dbm", { precision: 6, scale: 2, mode: "number" }),
    capturedLatitude: numeric("captured_latitude", { precision: 10, scale: 7, mode: "number" }),
    capturedLongitude: numeric("captured_longitude", { precision: 10, scale: 7, mode: "number" }),
    note: text("note"),
    createdByUserId: text("created_by_user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_installation_proofs_order_idx").on(table.orderId)],
);

export const walletTransactionsTable = pgTable(
  "fibra_wallet_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").references(() => ordersTable.id, { onDelete: "set null" }),
    type: text("type").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
    balanceAfter: numeric("balance_after", { precision: 14, scale: 2, mode: "number" }).notNull(),
    note: text("note"),
    actorUserId: text("actor_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fibra_wallet_transactions_org_idx").on(table.organizationId, table.createdAt)],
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
export type Order = typeof ordersTable.$inferSelect;
export type OrderEvent = typeof orderEventsTable.$inferSelect;
export type InstallationProof = typeof installationProofsTable.$inferSelect;
export type WalletTransaction = typeof walletTransactionsTable.$inferSelect;
