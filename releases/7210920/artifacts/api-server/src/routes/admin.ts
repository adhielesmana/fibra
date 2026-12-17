import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { getAuth } from "@clerk/express";
import { and, asc, desc, eq, gte, inArray, isNull, lt, or } from "drizzle-orm";
import { Router, type IRouter, type RequestHandler } from "express";
import { alias } from "drizzle-orm/pg-core";
import {
  GetPlatformPaymentSettingsResponse,
  GetAdminReferralSettingsResponse,
  GetAdminWalletReferralExportsResponse,
  GetProviderFeeExportsQueryParams,
  GetProviderFeeExportsResponse,
  CreateProviderFeeExportPresetBody,
  CreateProviderFeeExportPresetResponse,
  DeleteProviderFeeExportPresetParams,
  ListProviderFeeExportPresetsResponse,
  ListAdminTransferEmailAlertsResponse,
  ListAdminReferralsResponse,
  ListAdminWalletTopupsResponse,
  ReviewProviderFeePaymentBody,
  ReviewProviderFeePaymentParams,
  ReviewProviderFeePaymentResponse,
  ReviewProviderFeeDisputeBody,
  ReviewProviderFeeDisputeParams,
  ReviewProviderFeeDisputeResponse,
  ReviewWalletTopupBody,
  ReviewWalletTopupParams,
  ReviewWalletTopupResponse,
  UpdatePlatformPaymentSettingsBody,
  UpdatePlatformPaymentSettingsResponse,
  UpdateAdminReferralSettingsBody,
  UpdateAdminReferralSettingsResponse,
  UpdateProviderFeeExportPresetBody,
  UpdateProviderFeeExportPresetParams,
  UpdateProviderFeeExportPresetResponse,
} from "@workspace/api-zod";
import {
  canManuallyChangeInvoiceStatus,
  getPaidInvoiceImmutableChanges,
  providerFeeDisputeResolution,
  providerFeePaymentReviewTransition,
} from "../lib/provider-fees";
import { createProviderFeeExportFilterPlan } from "../lib/provider-fee-export-filters";
import {
  db,
  demarcationsTable,
  fibraBusinessProfilesTable,
  fibraInstallationProofsTable,
  fibraInvoicePaymentClaimsTable,
  fibraInvoicePaymentRefundsTable,
  fibraInvoicePaymentNotificationsTable,
  fibraPlatformPaymentSettingsTable,
  fibraProviderFeePaymentClaimsTable,
  fibraProviderFeeDisputesTable,
  fibraProviderFeeReceivablesTable,
  fibraLedgerTransactionsTable,
  fibraOrderEventsTable,
  fibraOrdersTable,
  fibraProviderSettingsTable,
  fibraReservationsTable,
  fibraSettlementsTable,
  fibraTicketMessagesTable,
  fibraTicketsTable,
  fibraWalletAccountsTable,
  fibraWalletTopupsTable,
  fibraReferralSettingsTable,
  fibraReferralsTable,
  fibraWorkOrdersTable,
  invoiceRemindersTable,
  invoicesTable,
  membershipsTable,
  odpGroupDemarcationsTable,
  odpGroupOdpsTable,
  odpGroupsTable,
  odpsTable,
  organizationsTable,
  platformAdminAuditTable,
  platformAdminsTable,
  providerFeeExportPresetsTable,
  portsTable,
  priceRulesTable,
  subscriptionsTable,
} from "@workspace/db";
import { awardReferralOnFirstPayment } from "../lib/referral-rewards";

const router: IRouter = Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const uploadDirectory = process.env.FIBRA_UPLOAD_DIR ?? "./uploads";

const requireSuperadmin: RequestHandler = async (req, res, next) => {
  const userId = getAuth(req).userId;
  if (!userId) {
    res.status(401).json({ error: "Sign in to continue." });
    return;
  }
  try {
    const [admin] = await db
      .select({ userId: platformAdminsTable.userId })
      .from(platformAdminsTable)
      .where(eq(platformAdminsTable.userId, userId))
      .limit(1);
    if (!admin) {
      res.status(403).json({ error: "Platform superadmin access is required." });
      return;
    }
    res.locals.platformAdminUserId = userId;
    next();
  } catch (error) {
    next(error);
  }
};

router.use(requireSuperadmin);

class AdminRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const entityFields: Record<string, string[]> = {
  organization: ["name", "kind"],
  membership: ["organizationId", "userId", "role"],
  demarcation: ["providerOrganizationId", "name", "code", "city", "address", "latitude", "longitude"],
  group: ["providerOrganizationId", "name", "description", "demarcationIds", "odpIds"],
  odp: ["providerOrganizationId", "demarcationId", "name", "code", "city", "address", "latitude", "longitude", "capacity", "status"],
  port: ["odpId", "portNumber", "status"],
  priceRule: ["providerOrganizationId", "scope", "targetId", "monthlyPrice", "currency"],
  subscription: ["ispOrganizationId", "providerOrganizationId", "portId", "monthlyPrice", "currency", "status", "startDate", "nextBillingDate"],
  invoice: ["invoiceNumber", "subscriptionId", "ispOrganizationId", "providerOrganizationId", "serviceLabel", "amount", "currency", "billingStart", "billingEnd", "dueDate", "status", "paymentMode", "paymentBankName", "paymentAccountName", "paymentAccountNumber"],
  reminder: ["invoiceId", "channel", "deliveryStatus", "note", "sentAt"],
  businessProfile: ["legalName", "registrationNumber", "taxNumber", "telecomLicense", "asn", "reviewNote"],
  providerSettings: ["provisioningMode", "oltVendor", "maxDropMeters", "reservationTtlHours", "capacityBuffer", "platformCommissionBps", "paymentMode", "bankName", "bankAccountName", "bankAccountNumber"],
  ticket: ["severity", "status", "title", "description", "slaDeadlineAt"],
  ticketMessage: ["body"],
};

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function getId(req: Parameters<RequestHandler>[0]): string {
  const id = req.params.id;
  if (typeof id !== "string" || !UUID_RE.test(id)) throw new AdminRequestError(400, "A valid record ID is required.");
  return id;
}

function getEntity(req: Parameters<RequestHandler>[0]): string {
  const entity = req.params.entity;
  if (typeof entity !== "string" || !Object.hasOwn(entityFields, entity)) throw new AdminRequestError(404, "Record type not found.");
  return entity;
}

function sanitizePatch(entity: string, body: unknown): Record<string, unknown> {
  if (!isObject(body)) throw new AdminRequestError(400, "Send a JSON object of editable fields.");
  const allowed = entityFields[entity]!;
  const unsupported = Object.keys(body).filter((key) => !allowed.includes(key));
  if (unsupported.length) {
    throw new AdminRequestError(400, `These fields cannot be changed: ${unsupported.join(", ")}.`);
  }
  if (!Object.keys(body).length) throw new AdminRequestError(400, "Include at least one field to update.");
  return body;
}

function requireString(patch: Record<string, unknown>, key: string, minLength = 1): void {
  if (key in patch && (typeof patch[key] !== "string" || patch[key].trim().length < minLength)) {
    throw new AdminRequestError(400, `${key} must be a non-empty string.`);
  }
}

function requireUuid(patch: Record<string, unknown>, key: string): void {
  if (key in patch && (typeof patch[key] !== "string" || !UUID_RE.test(patch[key] as string))) {
    throw new AdminRequestError(400, `${key} must be a valid record ID.`);
  }
}

function requireEnum(patch: Record<string, unknown>, key: string, allowed: string[]): void {
  if (key in patch && (typeof patch[key] !== "string" || !allowed.includes(patch[key] as string))) {
    throw new AdminRequestError(400, `${key} must be one of: ${allowed.join(", ")}.`);
  }
}

function requireNumber(patch: Record<string, unknown>, key: string, min: number, max = Number.MAX_SAFE_INTEGER): void {
  if (key in patch && (typeof patch[key] !== "number" || !Number.isFinite(patch[key]) || patch[key] < min || patch[key] > max)) {
    throw new AdminRequestError(400, `${key} must be a number from ${min} to ${max}.`);
  }
}

function validatePatch(entity: string, patch: Record<string, unknown>): void {
  if (entity === "organization") {
    requireString(patch, "name", 2);
    requireEnum(patch, "kind", ["provider", "isp"]);
  } else if (entity === "membership") {
    requireUuid(patch, "organizationId");
    requireString(patch, "userId");
    requireEnum(patch, "role", ["owner", "admin", "member"]);
  } else if (entity === "demarcation") {
    requireUuid(patch, "providerOrganizationId");
    for (const key of ["name", "code", "city"]) requireString(patch, key, 2);
    for (const key of ["latitude", "longitude"]) {
      if (key in patch && patch[key] !== null) {
        requireNumber(patch, key, key === "latitude" ? -90 : -180, key === "latitude" ? 90 : 180);
      }
    }
  } else if (entity === "group") {
    requireUuid(patch, "providerOrganizationId");
    requireString(patch, "name", 2);
    for (const key of ["demarcationIds", "odpIds"]) {
      if (key in patch && (!Array.isArray(patch[key]) || !(patch[key] as unknown[]).every((id) => typeof id === "string" && UUID_RE.test(id)))) {
        throw new AdminRequestError(400, `${key} must be an array of valid record IDs.`);
      }
    }
  } else if (entity === "odp") {
    requireUuid(patch, "providerOrganizationId");
    requireUuid(patch, "demarcationId");
    for (const key of ["name", "code", "city"]) requireString(patch, key, 2);
    requireNumber(patch, "capacity", 1, 512);
    if ("capacity" in patch && !Number.isInteger(patch.capacity)) throw new AdminRequestError(400, "capacity must be a whole number.");
    requireEnum(patch, "status", ["active", "maintenance", "offline"]);
  } else if (entity === "port") {
    requireUuid(patch, "odpId");
    requireNumber(patch, "portNumber", 1, 512);
    if ("portNumber" in patch && !Number.isInteger(patch.portNumber)) throw new AdminRequestError(400, "portNumber must be a whole number.");
    requireEnum(patch, "status", ["available", "subscribed", "offline"]);
  } else if (entity === "priceRule") {
    requireUuid(patch, "providerOrganizationId");
    requireEnum(patch, "scope", ["group", "odp", "port"]);
    requireUuid(patch, "targetId");
    requireNumber(patch, "monthlyPrice", 0);
    requireEnum(patch, "currency", ["IDR"]);
  } else if (entity === "subscription") {
    requireUuid(patch, "ispOrganizationId");
    requireUuid(patch, "providerOrganizationId");
    requireUuid(patch, "portId");
    requireNumber(patch, "monthlyPrice", 0);
    requireString(patch, "currency");
    requireEnum(patch, "status", ["active", "cancelled"]);
    for (const key of ["startDate", "nextBillingDate"]) {
      if (key in patch && (typeof patch[key] !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(patch[key] as string))) {
        throw new AdminRequestError(400, `${key} must use YYYY-MM-DD format.`);
      }
    }
  } else if (entity === "invoice") {
    for (const key of ["subscriptionId", "ispOrganizationId", "providerOrganizationId"]) requireUuid(patch, key);
    for (const key of ["invoiceNumber", "serviceLabel", "currency"]) requireString(patch, key);
    requireNumber(patch, "amount", 0);
    requireEnum(patch, "status", ["unpaid", "overdue", "paid", "draft"]);
    requireEnum(patch, "paymentMode", ["fibra_managed", "direct_to_provider"]);
    for (const key of ["paymentBankName", "paymentAccountName", "paymentAccountNumber"]) {
      if (key in patch && patch[key] !== null && typeof patch[key] !== "string") {
        throw new AdminRequestError(400, `${key} must be text or null.`);
      }
    }
    for (const key of ["billingStart", "billingEnd", "dueDate"]) {
      if (key in patch && (typeof patch[key] !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(patch[key] as string))) {
        throw new AdminRequestError(400, `${key} must use YYYY-MM-DD format.`);
      }
    }
  } else if (entity === "reminder") {
    requireUuid(patch, "invoiceId");
    requireEnum(patch, "channel", ["manual", "email"]);
    requireEnum(patch, "deliveryStatus", ["recorded", "pending", "sending", "sent", "failed"]);
    if ("note" in patch && patch.note !== null && typeof patch.note !== "string") {
      throw new AdminRequestError(400, "note must be text or null.");
    }
  } else if (entity === "businessProfile") {
    for (const key of ["legalName", "registrationNumber", "taxNumber", "telecomLicense"]) requireString(patch, key);
    if ("asn" in patch && patch.asn !== null && typeof patch.asn !== "string") throw new AdminRequestError(400, "asn must be text or null.");
    if ("reviewNote" in patch && patch.reviewNote !== null && typeof patch.reviewNote !== "string") throw new AdminRequestError(400, "reviewNote must be text or null.");
  } else if (entity === "providerSettings") {
    requireEnum(patch, "provisioningMode", ["MANUAL_NOC", "AUTO_API"]);
    if ("oltVendor" in patch && patch.oltVendor !== null) requireEnum(patch, "oltVendor", ["HUAWEI", "ZTE", "FIBERHOME", "NOKIA"]);
    requireNumber(patch, "maxDropMeters", 1, 5000);
    requireNumber(patch, "reservationTtlHours", 1, 168);
    requireNumber(patch, "capacityBuffer", 0, 32);
    requireNumber(patch, "platformCommissionBps", 0, 5000);
    requireEnum(patch, "paymentMode", ["fibra_managed", "direct_to_provider"]);
    for (const key of ["bankName", "bankAccountName", "bankAccountNumber"]) {
      if (key in patch && patch[key] !== null && typeof patch[key] !== "string") {
        throw new AdminRequestError(400, `${key} must be text or null.`);
      }
    }
    if (patch.paymentMode === "direct_to_provider"
      && ["bankName", "bankAccountName", "bankAccountNumber"].some((key) =>
        typeof patch[key] !== "string" || !(patch[key] as string).trim(),
      )) {
      throw new AdminRequestError(400, "Enabling direct payment requires all three provider bank details in the same update.");
    }
    for (const key of ["maxDropMeters", "reservationTtlHours", "capacityBuffer", "platformCommissionBps"]) {
      if (key in patch && !Number.isInteger(patch[key])) throw new AdminRequestError(400, `${key} must be a whole number.`);
    }
  } else if (entity === "ticket") {
    requireEnum(patch, "severity", ["P1", "P2", "P3"]);
    requireEnum(patch, "status", ["open", "investigating", "resolved", "closed"]);
    requireString(patch, "title", 3);
    requireString(patch, "description", 3);
    if ("slaDeadlineAt" in patch && (typeof patch.slaDeadlineAt !== "string" || Number.isNaN(new Date(patch.slaDeadlineAt).getTime()))) {
      throw new AdminRequestError(400, "slaDeadlineAt must be a valid timestamp.");
    }
  } else if (entity === "ticketMessage") {
    requireString(patch, "body", 1);
  }
}

function actorId(res: Parameters<RequestHandler>[1]): string {
  return res.locals.platformAdminUserId as string;
}

async function audit(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  actorUserId: string,
  action: "update" | "delete",
  entity: string,
  entityId: string,
  changes: Record<string, unknown>,
): Promise<void> {
  await tx.insert(platformAdminAuditTable).values({
    actorUserId,
    action,
    entity,
    entityId,
    changes,
  });
}

async function deleteInvoicesForSubscriptions(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  subscriptionIds: string[],
): Promise<void> {
  if (!subscriptionIds.length) return;
  const invoices = await tx
    .select({ id: invoicesTable.id })
    .from(invoicesTable)
    .where(inArray(invoicesTable.subscriptionId, subscriptionIds));
  const invoiceIds = invoices.map((invoice) => invoice.id);
  if (invoiceIds.length) {
    await tx.delete(invoiceRemindersTable).where(inArray(invoiceRemindersTable.invoiceId, invoiceIds));
  }
  await tx.delete(invoicesTable).where(inArray(invoicesTable.subscriptionId, subscriptionIds));
}

async function deleteSubscriptionsForPorts(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  portIds: string[],
): Promise<void> {
  if (!portIds.length) return;
  const subscriptions = await tx
    .select({ id: subscriptionsTable.id })
    .from(subscriptionsTable)
    .where(inArray(subscriptionsTable.portId, portIds));
  const subscriptionIds = subscriptions.map((subscription) => subscription.id);
  await deleteInvoicesForSubscriptions(tx, subscriptionIds);
  if (subscriptionIds.length) {
    await tx.delete(subscriptionsTable).where(inArray(subscriptionsTable.id, subscriptionIds));
  }
}

async function deleteOdp(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  odpId: string,
): Promise<Record<string, unknown> | null> {
  const [odp] = await tx.select().from(odpsTable).where(eq(odpsTable.id, odpId)).limit(1);
  if (!odp) return null;
  const ports = await tx.select({ id: portsTable.id }).from(portsTable).where(eq(portsTable.odpId, odpId));
  const portIds = ports.map((port) => port.id);
  await deleteSubscriptionsForPorts(tx, portIds);
  const priceTargetIds = [odpId, ...portIds];
  await tx.delete(priceRulesTable).where(inArray(priceRulesTable.targetId, priceTargetIds));
  await tx.delete(odpsTable).where(eq(odpsTable.id, odpId));
  return odp as unknown as Record<string, unknown>;
}

router.get("/transfer-email-alerts", async (_req, res): Promise<void> => {
  const alerts = await db.select({
    notificationId: fibraInvoicePaymentNotificationsTable.id,
    claimId: fibraInvoicePaymentClaimsTable.id,
    invoiceNumber: invoicesTable.invoiceNumber,
    bankReference: fibraInvoicePaymentClaimsTable.bankReference,
    paymentMode: fibraInvoicePaymentClaimsTable.paymentMode,
    deliveryErrorCode: fibraInvoicePaymentNotificationsTable.deliveryErrorCode,
    attemptCount: fibraInvoicePaymentNotificationsTable.attemptCount,
    status: fibraInvoicePaymentNotificationsTable.status,
  }).from(fibraInvoicePaymentNotificationsTable)
    .innerJoin(
      fibraInvoicePaymentClaimsTable,
      eq(fibraInvoicePaymentNotificationsTable.claimId, fibraInvoicePaymentClaimsTable.id),
    )
    .innerJoin(invoicesTable, eq(fibraInvoicePaymentClaimsTable.invoiceId, invoicesTable.id))
    .where(or(
      eq(fibraInvoicePaymentNotificationsTable.retryLimitAlertOpen, true),
      and(
        eq(fibraInvoicePaymentNotificationsTable.status, "failed"),
        gte(fibraInvoicePaymentNotificationsTable.attemptCount, 5),
        isNull(fibraInvoicePaymentNotificationsTable.nextAttemptAt),
      ),
    ))
    .orderBy(desc(fibraInvoicePaymentNotificationsTable.lastAttemptAt));
  res.json(ListAdminTransferEmailAlertsResponse.parse(alerts));
});

router.get("/data", async (_req, res): Promise<void> => {
  const [
    organizations,
    memberships,
    demarcations,
    groups,
    groupDemarcations,
    groupOdps,
    odps,
    ports,
    priceRules,
    subscriptions,
    invoices,
    reminders,
    invoicePayments,
    invoicePaymentRefunds,
    paymentNotifications,
    providerFeeReceivables,
    providerFeePayments,
    providerFeeDisputes,
    businessProfiles,
    reservations,
    orders,
    orderEvents,
    workOrders,
    installationProofs,
    walletAccounts,
    ledgerTransactions,
    tickets,
    ticketMessages,
    providerSettings,
    settlements,
    auditLogs,
  ] = await Promise.all([
    db.select().from(organizationsTable).orderBy(desc(organizationsTable.createdAt)),
    db.select().from(membershipsTable).orderBy(desc(membershipsTable.createdAt)),
    db.select().from(demarcationsTable).orderBy(desc(demarcationsTable.createdAt)),
    db.select().from(odpGroupsTable).orderBy(desc(odpGroupsTable.createdAt)),
    db.select().from(odpGroupDemarcationsTable),
    db.select().from(odpGroupOdpsTable),
    db.select().from(odpsTable).orderBy(desc(odpsTable.createdAt)),
    db.select().from(portsTable).orderBy(desc(portsTable.createdAt)),
    db.select().from(priceRulesTable).orderBy(desc(priceRulesTable.createdAt)),
    db.select().from(subscriptionsTable).orderBy(desc(subscriptionsTable.createdAt)),
    db.select().from(invoicesTable).orderBy(desc(invoicesTable.createdAt)),
    db.select().from(invoiceRemindersTable).orderBy(desc(invoiceRemindersTable.sentAt)),
    db.select().from(fibraInvoicePaymentClaimsTable).orderBy(desc(fibraInvoicePaymentClaimsTable.submittedAt)),
    db.select().from(fibraInvoicePaymentRefundsTable).orderBy(desc(fibraInvoicePaymentRefundsTable.recordedAt)),
    db.select().from(fibraInvoicePaymentNotificationsTable),
    db.select({
      receivable: fibraProviderFeeReceivablesTable,
      providerName: organizationsTable.name,
      invoiceNumber: invoicesTable.invoiceNumber,
    }).from(fibraProviderFeeReceivablesTable)
      .innerJoin(organizationsTable, eq(fibraProviderFeeReceivablesTable.providerOrganizationId, organizationsTable.id))
      .innerJoin(invoicesTable, eq(fibraProviderFeeReceivablesTable.invoiceId, invoicesTable.id))
      .orderBy(desc(fibraProviderFeeReceivablesTable.createdAt)),
    db.select().from(fibraProviderFeePaymentClaimsTable)
      .orderBy(desc(fibraProviderFeePaymentClaimsTable.submittedAt)),
    db.select().from(fibraProviderFeeDisputesTable)
      .orderBy(desc(fibraProviderFeeDisputesTable.submittedAt)),
    db.select().from(fibraBusinessProfilesTable).orderBy(desc(fibraBusinessProfilesTable.updatedAt)),
    db.select().from(fibraReservationsTable).orderBy(desc(fibraReservationsTable.createdAt)),
    db.select().from(fibraOrdersTable).orderBy(desc(fibraOrdersTable.createdAt)),
    db.select().from(fibraOrderEventsTable).orderBy(desc(fibraOrderEventsTable.createdAt)),
    db.select().from(fibraWorkOrdersTable).orderBy(desc(fibraWorkOrdersTable.createdAt)),
    db.select().from(fibraInstallationProofsTable).orderBy(desc(fibraInstallationProofsTable.createdAt)),
    db.select().from(fibraWalletAccountsTable).orderBy(desc(fibraWalletAccountsTable.updatedAt)),
    db.select().from(fibraLedgerTransactionsTable).orderBy(desc(fibraLedgerTransactionsTable.createdAt)),
    db.select().from(fibraTicketsTable).orderBy(desc(fibraTicketsTable.createdAt)),
    db.select().from(fibraTicketMessagesTable).orderBy(desc(fibraTicketMessagesTable.createdAt)),
    db.select().from(fibraProviderSettingsTable).orderBy(desc(fibraProviderSettingsTable.updatedAt)),
    db.select().from(fibraSettlementsTable).orderBy(desc(fibraSettlementsTable.createdAt)),
    db.select().from(platformAdminAuditTable).orderBy(desc(platformAdminAuditTable.createdAt)).limit(200),
  ]);
  const groupsWithLinks = groups.map((group) => ({
    ...group,
    demarcationIds: groupDemarcations.filter((link) => link.groupId === group.id).map((link) => link.demarcationId),
    odpIds: groupOdps.filter((link) => link.groupId === group.id).map((link) => link.odpId),
  }));
  const paymentNotificationByClaim = new Map(paymentNotifications.map((notification) => [notification.claimId, notification]));
  const refundsByClaim = new Map<string, typeof invoicePaymentRefunds>();
  for (const refund of invoicePaymentRefunds) {
    const list = refundsByClaim.get(refund.claimId) ?? [];
    list.push(refund);
    refundsByClaim.set(refund.claimId, list);
  }
  const invoiceById = new Map(invoices.map((invoice) => [invoice.id, invoice]));
  res.json({
    organizations,
    memberships,
    demarcations,
    groups: groupsWithLinks,
    groupLinks: [...groupDemarcations, ...groupOdps],
    odps,
    ports,
    priceRules,
    subscriptions,
    invoices,
    reminders,
    invoicePayments: invoicePayments.map((claim) => ({
      ...claim,
      invoiceNumber: invoiceById.get(claim.invoiceId)?.invoiceNumber ?? null,
      notification: paymentNotificationByClaim.get(claim.id) ?? null,
      refunds: refundsByClaim.get(claim.id) ?? [],
    })),
    providerFeeReceivables: providerFeeReceivables.map(({ receivable, providerName, invoiceNumber }) => ({
      ...receivable,
      providerName,
      invoiceNumber,
    })),
    providerFeePayments,
    providerFeeDisputes,
    businessProfiles,
    reservations,
    orders,
    orderEvents,
    workOrders,
    installationProofs,
    walletAccounts,
    ledgerTransactions,
    tickets,
    ticketMessages,
    providerSettings,
    settlements,
    auditLogs,
  });
});

router.get("/provider-fee-exports", async (req, res): Promise<void> => {
  const parsed = GetProviderFeeExportsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const filterResult = createProviderFeeExportFilterPlan(parsed.data);
  if (!filterResult.ok) {
    const error = filterResult.error === "invalid_date"
      ? "Dates must be valid calendar dates."
      : "The start date must be on or before the end date.";
    res.status(400).json({ error });
    return;
  }

  const { providerOrganizationId, receivableCreatedAt, paymentSubmittedAt } = filterResult.filters;
  const receivableFilters = [
    providerOrganizationId
      ? eq(fibraProviderFeeReceivablesTable.providerOrganizationId, providerOrganizationId)
      : undefined,
    receivableCreatedAt.fromInclusive
      ? gte(
        fibraProviderFeeReceivablesTable[receivableCreatedAt.field],
        receivableCreatedAt.fromInclusive,
      )
      : undefined,
    receivableCreatedAt.beforeExclusive
      ? lt(
        fibraProviderFeeReceivablesTable[receivableCreatedAt.field],
        receivableCreatedAt.beforeExclusive,
      )
      : undefined,
  ].filter((condition): condition is NonNullable<typeof condition> => condition !== undefined);
  const paymentFilters = [
    providerOrganizationId
      ? eq(fibraProviderFeeReceivablesTable.providerOrganizationId, providerOrganizationId)
      : undefined,
    paymentSubmittedAt.fromInclusive
      ? gte(
        fibraProviderFeePaymentClaimsTable[paymentSubmittedAt.field],
        paymentSubmittedAt.fromInclusive,
      )
      : undefined,
    paymentSubmittedAt.beforeExclusive
      ? lt(
        fibraProviderFeePaymentClaimsTable[paymentSubmittedAt.field],
        paymentSubmittedAt.beforeExclusive,
      )
      : undefined,
  ].filter((condition): condition is NonNullable<typeof condition> => condition !== undefined);

  const [receivableRows, paymentRows] = await Promise.all([
    db.select({
      receivable: fibraProviderFeeReceivablesTable,
      providerName: organizationsTable.name,
      invoiceNumber: invoicesTable.invoiceNumber,
    }).from(fibraProviderFeeReceivablesTable)
      .innerJoin(organizationsTable, eq(fibraProviderFeeReceivablesTable.providerOrganizationId, organizationsTable.id))
      .innerJoin(invoicesTable, eq(fibraProviderFeeReceivablesTable.invoiceId, invoicesTable.id))
      .where(receivableFilters.length ? and(...receivableFilters) : undefined)
      .orderBy(desc(fibraProviderFeeReceivablesTable.createdAt)),
    db.select({ claim: fibraProviderFeePaymentClaimsTable })
      .from(fibraProviderFeePaymentClaimsTable)
      .innerJoin(
        fibraProviderFeeReceivablesTable,
        eq(fibraProviderFeePaymentClaimsTable.receivableId, fibraProviderFeeReceivablesTable.id),
      )
      .where(paymentFilters.length ? and(...paymentFilters) : undefined)
      .orderBy(desc(fibraProviderFeePaymentClaimsTable.submittedAt)),
  ]);

  res.json(GetProviderFeeExportsResponse.parse({
    providerFeeReceivables: receivableRows.map(({ receivable, providerName, invoiceNumber }) => ({
      ...receivable,
      providerName,
      invoiceNumber,
    })),
    providerFeePayments: paymentRows.map(({ claim }) => claim),
  }));
});

router.get("/provider-fee-export-presets", async (_req, res): Promise<void> => {
  const presets = await db.select().from(providerFeeExportPresetsTable)
    .orderBy(asc(providerFeeExportPresetsTable.name));
  res.json(ListProviderFeeExportPresetsResponse.parse(presets));
});

router.post("/provider-fee-export-presets", async (req, res): Promise<void> => {
  const parsed = CreateProviderFeeExportPresetBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const name = parsed.data.name.trim();
  if (!name) {
    res.status(400).json({ error: "Enter a name for this preset." });
    return;
  }

  const providerOrganizationId = parsed.data.providerOrganizationId;
  if (providerOrganizationId) {
    const [provider] = await db.select({ id: organizationsTable.id })
      .from(organizationsTable)
      .where(and(
        eq(organizationsTable.id, providerOrganizationId),
        eq(organizationsTable.kind, "provider"),
      ))
      .limit(1);
    if (!provider) {
      res.status(400).json({ error: "Choose an existing provider organization." });
      return;
    }
  }

  const filterResult = createProviderFeeExportFilterPlan({
    providerOrganizationId: providerOrganizationId ?? undefined,
    fromDate: parsed.data.fromDate ?? undefined,
    toDate: parsed.data.toDate ?? undefined,
  });
  if (!filterResult.ok) {
    const error = filterResult.error === "invalid_date"
      ? "Dates must be valid calendar dates."
      : "The start date must be on or before the end date.";
    res.status(400).json({ error });
    return;
  }

  try {
    const [preset] = await db.insert(providerFeeExportPresetsTable).values({
      name,
      providerOrganizationId,
      fromDate: parsed.data.fromDate,
      toDate: parsed.data.toDate,
      createdBy: actorId(res),
    }).returning();
    res.status(201).json(CreateProviderFeeExportPresetResponse.parse(preset));
  } catch (error) {
    if (isDatabaseConstraintError(error) && error.code === "23505") {
      res.status(409).json({ error: "A saved preset already uses that name." });
      return;
    }
    throw error;
  }
});

router.patch("/provider-fee-export-presets/:id", async (req, res): Promise<void> => {
  const params = UpdateProviderFeeExportPresetParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateProviderFeeExportPresetBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const name = parsed.data.name.trim();
  if (!name) {
    res.status(400).json({ error: "Enter a name for this preset." });
    return;
  }

  try {
    const [preset] = await db.update(providerFeeExportPresetsTable)
      .set({ name, updatedAt: new Date() })
      .where(eq(providerFeeExportPresetsTable.id, params.data.id))
      .returning();
    if (!preset) {
      res.status(404).json({ error: "Saved provider fee export filter not found." });
      return;
    }
    res.json(UpdateProviderFeeExportPresetResponse.parse(preset));
  } catch (error) {
    if (isDatabaseConstraintError(error) && error.code === "23505") {
      res.status(409).json({ error: "A saved preset already uses that name." });
      return;
    }
    throw error;
  }
});

router.delete("/provider-fee-export-presets/:id", async (req, res): Promise<void> => {
  const params = DeleteProviderFeeExportPresetParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [preset] = await db.delete(providerFeeExportPresetsTable)
    .where(eq(providerFeeExportPresetsTable.id, params.data.id))
    .returning({ id: providerFeeExportPresetsTable.id });
  if (!preset) {
    res.status(404).json({ error: "Saved provider fee export filter not found." });
    return;
  }
  res.sendStatus(204);
});

router.get("/kyb", async (_req, res): Promise<void> => {
  const rows = await db.select({
    profile: fibraBusinessProfilesTable,
    organizationName: organizationsTable.name,
    organizationKind: organizationsTable.kind,
  }).from(fibraBusinessProfilesTable)
    .innerJoin(organizationsTable, eq(fibraBusinessProfilesTable.organizationId, organizationsTable.id))
    .orderBy(desc(fibraBusinessProfilesTable.submittedAt));
  res.json(rows.map((row) => ({ ...row.profile, organizationName: row.organizationName, organizationKind: row.organizationKind })));
});

router.patch("/kyb/:id", async (req, res): Promise<void> => {
  try {
    const id = getId(req);
    if (!isObject(req.body) || !["approved", "rejected"].includes(String(req.body.status))) {
      throw new AdminRequestError(400, "Choose approved or rejected for the verification status.");
    }
    const reviewNote = req.body.note;
    if (reviewNote !== undefined && reviewNote !== null && (typeof reviewNote !== "string" || reviewNote.length > 1000)) {
      throw new AdminRequestError(400, "The review note must be no more than 1,000 characters.");
    }
    const status = req.body.status as "approved" | "rejected";
    const updated = await db.transaction(async (tx) => {
      const [profile] = await tx.update(fibraBusinessProfilesTable).set({
        kybStatus: status,
        reviewedAt: new Date(),
        reviewedBy: actorId(res),
        reviewNote: reviewNote ?? null,
        updatedAt: new Date(),
      }).where(eq(fibraBusinessProfilesTable.organizationId, id)).returning();
      if (!profile) throw new AdminRequestError(404, "Business profile not found.");
      await audit(tx, actorId(res), "update", "businessProfile", id, { kybStatus: status, reviewNote: reviewNote ?? null });
      return profile;
    });
    res.json(updated);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.get("/settlements", async (_req, res): Promise<void> => {
  const rows = await db.select({
    settlement: fibraSettlementsTable,
    providerName: organizationsTable.name,
  }).from(fibraSettlementsTable)
    .innerJoin(organizationsTable, eq(fibraSettlementsTable.providerOrganizationId, organizationsTable.id))
    .orderBy(desc(fibraSettlementsTable.createdAt));
  res.json(rows.map((row) => ({ ...row.settlement, providerName: row.providerName })));
});

router.post("/provider-fee-payments/:id/review", async (req, res): Promise<void> => {
  const params = ReviewProviderFeePaymentParams.safeParse(req.params);
  const body = ReviewProviderFeePaymentBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const reviewedAt = new Date();
  const updated = await db.transaction(async (tx) => {
    const [claim] = await tx.select().from(fibraProviderFeePaymentClaimsTable)
      .where(eq(fibraProviderFeePaymentClaimsTable.id, params.data.id))
      .for("update").limit(1);
    if (!claim) return null;
    const [receivable] = await tx.select().from(fibraProviderFeeReceivablesTable)
      .where(eq(fibraProviderFeeReceivablesTable.id, claim.receivableId))
      .for("update").limit(1);
    if (!receivable) return null;
    const transition = providerFeePaymentReviewTransition(
      claim.status,
      receivable.status,
      body.data.decision,
    );
    if (!transition) return null;
    const [reviewedClaim] = await tx.update(fibraProviderFeePaymentClaimsTable).set({
      status: transition.claimStatus,
      reviewedByUserId: actorId(res),
      reviewedAt,
      reviewNote: body.data.note?.trim() || null,
    }).where(eq(fibraProviderFeePaymentClaimsTable.id, claim.id)).returning();
    await tx.update(fibraProviderFeeReceivablesTable).set({
      status: transition.receivableStatus,
      paidAt: transition.receivableStatus === "paid" ? reviewedAt : null,
    }).where(eq(fibraProviderFeeReceivablesTable.id, receivable.id));
    if (transition.receivableStatus === "paid") {
      await awardReferralOnFirstPayment(
        tx,
        receivable.providerOrganizationId,
        actorId(res),
        `Provider fee ${receivable.id} confirmed · ${claim.bankReference}`,
        reviewedAt,
      );
    }
    await audit(tx, actorId(res), "update", "providerFeePaymentClaim", claim.id, {
      status: body.data.decision,
      receivableId: receivable.id,
      bankReference: claim.bankReference,
    });
    return reviewedClaim ?? null;
  });
  if (!updated) {
    res.status(409).json({ error: "This fee payment has already been reviewed or its receivable changed." });
    return;
  }
  res.json(ReviewProviderFeePaymentResponse.parse(updated));
});

router.post("/provider-fee-disputes/:id/review", async (req, res): Promise<void> => {
  const params = ReviewProviderFeeDisputeParams.safeParse(req.params);
  const body = ReviewProviderFeeDisputeBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const resolvedAt = new Date();
  const result = await db.transaction(async (tx) => {
    const [dispute] = await tx.select().from(fibraProviderFeeDisputesTable)
      .where(eq(fibraProviderFeeDisputesTable.id, params.data.id))
      .for("update").limit(1);
    if (!dispute) return { error: "not_found" as const };
    const [receivable] = await tx.select().from(fibraProviderFeeReceivablesTable)
      .where(eq(fibraProviderFeeReceivablesTable.id, dispute.receivableId))
      .for("update").limit(1);
    if (!receivable) return { error: "not_found" as const };
    const transition = providerFeeDisputeResolution(
      dispute.status,
      receivable.status,
      body.data.decision,
    );
    if (!transition) return { error: "conflict" as const };
    const [resolved] = await tx.update(fibraProviderFeeDisputesTable).set({
      status: transition.disputeStatus,
      resolvedByUserId: actorId(res),
      resolution: body.data.decision,
      resolutionNote: body.data.note.trim(),
      resolvedAt,
    }).where(eq(fibraProviderFeeDisputesTable.id, dispute.id)).returning();
    await tx.update(fibraProviderFeeReceivablesTable)
      .set({ status: transition.receivableStatus })
      .where(eq(fibraProviderFeeReceivablesTable.id, receivable.id));
    await audit(tx, actorId(res), "update", "providerFeeDispute", dispute.id, {
      decision: body.data.decision,
      receivableId: receivable.id,
      resolutionNote: body.data.note.trim(),
      receivableStatus: transition.receivableStatus,
    });
    return { dispute: resolved ?? null };
  });
  if (result.error === "not_found") {
    res.status(404).json({ error: "Provider fee dispute not found." });
    return;
  }
  if (result.error === "conflict" || !result.dispute) {
    res.status(409).json({ error: "This dispute has already been resolved or its receivable changed." });
    return;
  }
  res.json(ReviewProviderFeeDisputeResponse.parse(result.dispute));
});

router.post("/settlements/:id/release", async (req, res): Promise<void> => {
  try {
    const id = getId(req);
    const bankReference = isObject(req.body) && typeof req.body.bankReference === "string"
      ? req.body.bankReference.trim()
      : "";
    if (!bankReference || bankReference.length > 180) throw new AdminRequestError(400, "Provide a bank transfer reference.");
    const updated = await db.transaction(async (tx) => {
      const [settlement] = await tx.select().from(fibraSettlementsTable)
        .where(eq(fibraSettlementsTable.id, id)).for("update").limit(1);
      if (!settlement) throw new AdminRequestError(404, "Settlement not found.");
      if (settlement.status !== "pending") throw new AdminRequestError(409, "Only a pending settlement can be released.");
      const [released] = await tx.update(fibraSettlementsTable)
        .set({ status: "released", bankReference, releasedAt: new Date() })
        .where(eq(fibraSettlementsTable.id, id)).returning();
      await audit(tx, actorId(res), "update", "settlement", id, { status: "released", bankReference });
      return released;
    });
    res.json(updated);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.get("/wallet-topups", async (_req, res): Promise<void> => {
  const rows = await db.select({
    topUp: fibraWalletTopupsTable,
    organizationName: organizationsTable.name,
    organizationKind: organizationsTable.kind,
  }).from(fibraWalletTopupsTable)
    .innerJoin(organizationsTable, eq(fibraWalletTopupsTable.organizationId, organizationsTable.id))
    .orderBy(desc(fibraWalletTopupsTable.submittedAt))
    .limit(500);
  res.json(ListAdminWalletTopupsResponse.parse(rows.map(({ topUp, organizationName, organizationKind }) => ({
    ...topUp,
    organizationName,
    organizationKind,
  }))));
});

router.get("/wallet-referral-exports", async (_req, res): Promise<void> => {
  const referrerOrganization = alias(organizationsTable, "referrer_organization");
  const referredOrganization = alias(organizationsTable, "referred_organization");
  const [topupRows, ledgerRows, referralRows] = await Promise.all([
    db.select({
      id: fibraWalletTopupsTable.id,
      organizationId: fibraWalletTopupsTable.organizationId,
      organizationName: organizationsTable.name,
      organizationKind: organizationsTable.kind,
      amount: fibraWalletTopupsTable.amount,
      currency: fibraWalletTopupsTable.currency,
      bankReference: fibraWalletTopupsTable.bankReference,
      status: fibraWalletTopupsTable.status,
      submittedByUserId: fibraWalletTopupsTable.submittedByUserId,
      reviewedByUserId: fibraWalletTopupsTable.reviewedByUserId,
      reviewNote: fibraWalletTopupsTable.reviewNote,
      ledgerTransactionId: fibraWalletTopupsTable.ledgerTransactionId,
      ledgerReference: fibraLedgerTransactionsTable.reference,
      submittedAt: fibraWalletTopupsTable.submittedAt,
      reviewedAt: fibraWalletTopupsTable.reviewedAt,
    }).from(fibraWalletTopupsTable)
      .innerJoin(organizationsTable, eq(fibraWalletTopupsTable.organizationId, organizationsTable.id))
      .leftJoin(fibraLedgerTransactionsTable, eq(fibraWalletTopupsTable.ledgerTransactionId, fibraLedgerTransactionsTable.id))
      .orderBy(desc(fibraWalletTopupsTable.submittedAt)),
    db.select({
      id: fibraLedgerTransactionsTable.id,
      organizationId: fibraLedgerTransactionsTable.organizationId,
      organizationName: organizationsTable.name,
      organizationKind: organizationsTable.kind,
      type: fibraLedgerTransactionsTable.type,
      amount: fibraLedgerTransactionsTable.amount,
      balanceAfter: fibraLedgerTransactionsTable.balanceAfter,
      heldBalanceAfter: fibraLedgerTransactionsTable.heldBalanceAfter,
      reference: fibraLedgerTransactionsTable.reference,
      actorUserId: fibraLedgerTransactionsTable.actorUserId,
      idempotencyKey: fibraLedgerTransactionsTable.idempotencyKey,
      orderId: fibraLedgerTransactionsTable.orderId,
      createdAt: fibraLedgerTransactionsTable.createdAt,
    }).from(fibraLedgerTransactionsTable)
      .innerJoin(organizationsTable, eq(fibraLedgerTransactionsTable.organizationId, organizationsTable.id))
      .orderBy(desc(fibraLedgerTransactionsTable.createdAt)),
    db.select({
      id: fibraReferralsTable.id,
      referrerOrganizationId: fibraReferralsTable.referrerOrganizationId,
      referrerWorkspaceName: referrerOrganization.name,
      referrerWorkspaceKind: referrerOrganization.kind,
      referredOrganizationId: fibraReferralsTable.referredOrganizationId,
      referredWorkspaceName: referredOrganization.name,
      referredWorkspaceKind: referredOrganization.kind,
      referralCode: fibraReferralsTable.referralCode,
      rewardAmount: fibraReferralsTable.rewardAmount,
      currency: fibraReferralsTable.currency,
      status: fibraReferralsTable.status,
      firstPaymentReference: fibraReferralsTable.firstPaymentReference,
      firstPaymentAt: fibraReferralsTable.firstPaymentAt,
      rewardLedgerTransactionId: fibraReferralsTable.rewardLedgerTransactionId,
      ledgerCreditReference: fibraLedgerTransactionsTable.reference,
      ledgerCreditAmount: fibraLedgerTransactionsTable.amount,
      ledgerCreditCreatedAt: fibraLedgerTransactionsTable.createdAt,
      createdAt: fibraReferralsTable.createdAt,
    }).from(fibraReferralsTable)
      .innerJoin(referrerOrganization, eq(fibraReferralsTable.referrerOrganizationId, referrerOrganization.id))
      .innerJoin(referredOrganization, eq(fibraReferralsTable.referredOrganizationId, referredOrganization.id))
      .leftJoin(fibraLedgerTransactionsTable, eq(fibraReferralsTable.rewardLedgerTransactionId, fibraLedgerTransactionsTable.id))
      .orderBy(desc(fibraReferralsTable.createdAt)),
  ]);
  res.json(GetAdminWalletReferralExportsResponse.parse({
    topups: topupRows,
    ledgerEntries: ledgerRows.map((entry) => ({ ...entry, currency: "IDR" })),
    referrals: referralRows.map((referral) => ({
      ...referral,
      firstPaymentStatus: referral.firstPaymentAt ? "confirmed" : "pending",
    })),
  }));
});

router.post("/wallet-topups/:id/review", async (req, res): Promise<void> => {
  const params = ReviewWalletTopupParams.safeParse(req.params);
  const body = ReviewWalletTopupBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success || !isObject(body.data)) {
    res.status(400).json({ error: body.success ? "Send a decision and optional review note." : body.error.message });
    return;
  }
  const decision = body.data.decision;
  const reviewNote = typeof body.data.note === "string" ? body.data.note.trim().slice(0, 500) : "";
  if (decision !== "confirmed" && decision !== "rejected") {
    res.status(400).json({ error: "Choose confirmed or rejected." });
    return;
  }
  const reviewedAt = new Date();
  try {
    const result = await db.transaction(async (tx) => {
      const [topUp] = await tx.select().from(fibraWalletTopupsTable)
        .where(eq(fibraWalletTopupsTable.id, params.data.id))
        .for("update")
        .limit(1);
      if (!topUp) throw new AdminRequestError(404, "Wallet top-up request not found.");
      if (topUp.status !== "pending") throw new AdminRequestError(409, "This top-up request has already been reviewed.");
      let ledgerTransactionId: string | null = null;
      if (decision === "confirmed") {
        await tx.insert(fibraWalletAccountsTable).values({ organizationId: topUp.organizationId }).onConflictDoNothing();
        const [wallet] = await tx.select().from(fibraWalletAccountsTable)
          .where(eq(fibraWalletAccountsTable.organizationId, topUp.organizationId))
          .for("update")
          .limit(1);
        if (!wallet) throw new AdminRequestError(409, "Wallet account could not be initialized.");
        const balance = wallet.balance + topUp.amount;
        await tx.update(fibraWalletAccountsTable).set({ balance, updatedAt: reviewedAt })
          .where(eq(fibraWalletAccountsTable.organizationId, topUp.organizationId));
        const [entry] = await tx.insert(fibraLedgerTransactionsTable).values({
          organizationId: topUp.organizationId,
          type: "WALLET_CREDIT",
          amount: topUp.amount,
          balanceAfter: balance,
          heldBalanceAfter: wallet.heldBalance,
          reference: topUp.bankReference,
          actorUserId: actorId(res),
          idempotencyKey: `wallet-topup:${topUp.id}`,
        }).returning({ id: fibraLedgerTransactionsTable.id });
        ledgerTransactionId = entry?.id ?? null;
        await awardReferralOnFirstPayment(
          tx,
          topUp.organizationId,
          actorId(res),
          `Wallet top-up ${topUp.bankReference}`,
          reviewedAt,
        );
      }
      const [updated] = await tx.update(fibraWalletTopupsTable).set({
        status: decision,
        reviewedByUserId: actorId(res),
        reviewNote: reviewNote || null,
        ledgerTransactionId,
        reviewedAt,
      }).where(eq(fibraWalletTopupsTable.id, topUp.id)).returning();
      await audit(tx, actorId(res), "update", "walletTopup", topUp.id, {
        decision,
        amount: topUp.amount,
        bankReference: topUp.bankReference,
      });
      return updated;
    });
    res.json(ReviewWalletTopupResponse.parse(result));
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (isDatabaseConstraintError(error)) {
      res.status(409).json({ error: "This transfer may already be credited. Check the wallet ledger." });
      return;
    }
    throw error;
  }
});

router.get("/referral-settings", async (_req, res): Promise<void> => {
  await db.insert(fibraReferralSettingsTable).values({ id: "global" }).onConflictDoNothing();
  const [settings] = await db.select().from(fibraReferralSettingsTable)
    .where(eq(fibraReferralSettingsTable.id, "global")).limit(1);
  res.json(GetAdminReferralSettingsResponse.parse(settings));
});

router.put("/referral-settings", async (req, res): Promise<void> => {
  const parsed = UpdateAdminReferralSettingsBody.safeParse(req.body);
  if (!parsed.success || !isObject(parsed.data)) {
    res.status(400).json({ error: parsed.success ? "Provide referral reward amounts." : parsed.error.message });
    return;
  }
  const ispRewardAmount = parsed.data.ispRewardAmount;
  const providerRewardAmount = parsed.data.providerRewardAmount;
  if (
    typeof ispRewardAmount !== "number" || !Number.isFinite(ispRewardAmount) || ispRewardAmount < 0 || ispRewardAmount > 1_000_000_000
    || typeof providerRewardAmount !== "number" || !Number.isFinite(providerRewardAmount) || providerRewardAmount < 0 || providerRewardAmount > 1_000_000_000
  ) {
    res.status(400).json({ error: "Referral rewards must be non-negative IDR amounts up to 1 billion." });
    return;
  }
  const updatedAt = new Date();
  const result = await db.transaction(async (tx) => {
    const [before] = await tx.select().from(fibraReferralSettingsTable)
      .where(eq(fibraReferralSettingsTable.id, "global")).limit(1);
    const [settings] = await tx.insert(fibraReferralSettingsTable).values({
      id: "global",
      ispRewardAmount: Math.round(ispRewardAmount * 100) / 100,
      providerRewardAmount: Math.round(providerRewardAmount * 100) / 100,
      updatedByUserId: actorId(res),
      updatedAt,
    }).onConflictDoUpdate({
      target: fibraReferralSettingsTable.id,
      set: {
        ispRewardAmount: Math.round(ispRewardAmount * 100) / 100,
        providerRewardAmount: Math.round(providerRewardAmount * 100) / 100,
        updatedByUserId: actorId(res),
        updatedAt,
      },
    }).returning();
    await audit(tx, actorId(res), "update", "referralSettings", "global", {
      before: before ?? null,
      after: settings,
    });
    return settings;
  });
  res.json(UpdateAdminReferralSettingsResponse.parse(result));
});

router.get("/referrals", async (_req, res): Promise<void> => {
  const referrals = await db.select().from(fibraReferralsTable).orderBy(desc(fibraReferralsTable.createdAt)).limit(1000);
  const organizationIds = [...new Set(referrals.flatMap((referral) => [
    referral.referrerOrganizationId,
    referral.referredOrganizationId,
  ]))];
  const organizations = organizationIds.length
    ? await db.select({
      id: organizationsTable.id,
      name: organizationsTable.name,
      kind: organizationsTable.kind,
    }).from(organizationsTable).where(inArray(organizationsTable.id, organizationIds))
    : [];
  const byId = new Map(organizations.map((organization) => [organization.id, organization]));
  res.json(ListAdminReferralsResponse.parse(referrals.map((referral) => ({
    ...referral,
    referrerWorkspace: byId.get(referral.referrerOrganizationId) ?? null,
    referredWorkspace: byId.get(referral.referredOrganizationId) ?? null,
  }))));
});

router.post("/wallets/:id/credit", async (req, res): Promise<void> => {
  try {
    const organizationId = getId(req);
    if (!isObject(req.body)) throw new AdminRequestError(400, "Send a transfer reference, amount, and idempotency key.");
    const amount = req.body.amount;
    const bankReference = typeof req.body.bankReference === "string" ? req.body.bankReference.trim() : "";
    const idempotencyKey = typeof req.body.idempotencyKey === "string" ? req.body.idempotencyKey.trim() : "";
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000) {
      throw new AdminRequestError(400, "The confirmed top-up must be a positive IDR amount.");
    }
    if (!bankReference || bankReference.length > 180 || !idempotencyKey || idempotencyKey.length > 120) {
      throw new AdminRequestError(400, "Provide a transfer reference and a unique idempotency key.");
    }
    const [organization] = await db.select().from(organizationsTable).where(eq(organizationsTable.id, organizationId)).limit(1);
    if (!organization || organization.kind !== "isp") throw new AdminRequestError(404, "ISP workspace not found.");
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(fibraLedgerTransactionsTable)
        .where(eq(fibraLedgerTransactionsTable.idempotencyKey, idempotencyKey)).limit(1);
      if (existing) return { duplicate: true, entry: existing };
      await tx.insert(fibraWalletAccountsTable).values({ organizationId }).onConflictDoNothing();
      const [account] = await tx.select().from(fibraWalletAccountsTable)
        .where(eq(fibraWalletAccountsTable.organizationId, organizationId)).for("update").limit(1);
      if (!account) throw new AdminRequestError(404, "ISP wallet not found.");
      const balance = account.balance + amount;
      await tx.update(fibraWalletAccountsTable).set({ balance, updatedAt: new Date() })
        .where(eq(fibraWalletAccountsTable.organizationId, organizationId));
      const [entry] = await tx.insert(fibraLedgerTransactionsTable).values({
        organizationId,
        type: "WALLET_CREDIT",
        amount,
        balanceAfter: balance,
        heldBalanceAfter: account.heldBalance,
        reference: bankReference,
        actorUserId: actorId(res),
        idempotencyKey,
      }).returning();
      await awardReferralOnFirstPayment(
        tx,
        organizationId,
        actorId(res),
        `Manual wallet top-up ${bankReference}`,
        new Date(),
      );
      await audit(tx, actorId(res), "update", "walletCredit", organizationId, { amount, bankReference, idempotencyKey });
      return { duplicate: false, entry };
    });
    res.json(result);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (isDatabaseConstraintError(error)) {
      res.status(409).json({ error: "This transfer may already have been credited. Check the wallet ledger." });
      return;
    }
    throw error;
  }
});

router.patch("/resources/:entity/:id", async (req, res): Promise<void> => {
  try {
    const entity = getEntity(req);
    const id = getId(req);
    const patch = sanitizePatch(entity, req.body);
    validatePatch(entity, patch);
    const userId = actorId(res);
    const updated = await db.transaction(async (tx) => {
      let row: unknown;
      switch (entity) {
        case "organization":
          [row] = await tx.update(organizationsTable).set(patch as Partial<typeof organizationsTable.$inferInsert>).where(eq(organizationsTable.id, id)).returning();
          break;
        case "membership":
          [row] = await tx.update(membershipsTable).set(patch as Partial<typeof membershipsTable.$inferInsert>).where(eq(membershipsTable.id, id)).returning();
          break;
        case "demarcation":
          [row] = await tx.update(demarcationsTable).set(patch as Partial<typeof demarcationsTable.$inferInsert>).where(eq(demarcationsTable.id, id)).returning();
          break;
        case "group": {
          const { demarcationIds, odpIds, ...fields } = patch;
          const [existingGroup] = await tx.select().from(odpGroupsTable).where(eq(odpGroupsTable.id, id)).limit(1);
          if (!existingGroup) break;
          let group = existingGroup;
          if (Object.keys(fields).length) {
            [group] = await tx.update(odpGroupsTable).set(fields as Partial<typeof odpGroupsTable.$inferInsert>).where(eq(odpGroupsTable.id, id)).returning();
          }
          if (!group) break;
          if (demarcationIds !== undefined) {
            await tx.delete(odpGroupDemarcationsTable).where(eq(odpGroupDemarcationsTable.groupId, id));
            const uniqueIds = [...new Set(demarcationIds as string[])];
            if (uniqueIds.length) {
              await tx.insert(odpGroupDemarcationsTable).values(uniqueIds.map((demarcationId) => ({ groupId: id, demarcationId })));
            }
          }
          if (odpIds !== undefined) {
            await tx.delete(odpGroupOdpsTable).where(eq(odpGroupOdpsTable.groupId, id));
            const uniqueIds = [...new Set(odpIds as string[])];
            if (uniqueIds.length) {
              await tx.insert(odpGroupOdpsTable).values(uniqueIds.map((odpId) => ({ groupId: id, odpId })));
            }
          }
          row = { ...group, ...(demarcationIds !== undefined ? { demarcationIds } : {}), ...(odpIds !== undefined ? { odpIds } : {}) };
          break;
        }
        case "odp":
          [row] = await tx.update(odpsTable).set(patch as Partial<typeof odpsTable.$inferInsert>).where(eq(odpsTable.id, id)).returning();
          break;
        case "port":
          [row] = await tx.update(portsTable).set(patch as Partial<typeof portsTable.$inferInsert>).where(eq(portsTable.id, id)).returning();
          break;
        case "priceRule":
          [row] = await tx.update(priceRulesTable).set(patch as Partial<typeof priceRulesTable.$inferInsert>).where(eq(priceRulesTable.id, id)).returning();
          break;
        case "subscription":
          [row] = await tx.update(subscriptionsTable).set(patch as Partial<typeof subscriptionsTable.$inferInsert>).where(eq(subscriptionsTable.id, id)).returning();
          break;
        case "invoice": {
          const [existingInvoice] = await tx.select().from(invoicesTable)
            .where(eq(invoicesTable.id, id)).for("update").limit(1);
          if (!existingInvoice) break;
          const immutableChanges = getPaidInvoiceImmutableChanges(
            existingInvoice.status,
            existingInvoice,
            patch,
          );
          if (immutableChanges.length) {
            throw new AdminRequestError(
              409,
              `A paid invoice cannot change payment-linked fields: ${immutableChanges.join(", ")}.`,
            );
          }
          if (
            typeof patch.status === "string"
            && !canManuallyChangeInvoiceStatus(existingInvoice.status, patch.status)
          ) {
            throw new AdminRequestError(409, "A paid invoice cannot be reopened without an explicit reversal.");
          }
          const nextPaymentMode = String(patch.paymentMode ?? existingInvoice.paymentMode);
          const nextStatus = String(patch.status ?? existingInvoice.status);
          const transitioningToPaidDirect = nextPaymentMode === "direct_to_provider"
            && nextStatus === "paid"
            && (existingInvoice.status !== "paid" || existingInvoice.paymentMode !== "direct_to_provider");
          if (transitioningToPaidDirect) {
            const [confirmedClaim] = await tx.select({ id: fibraInvoicePaymentClaimsTable.id })
              .from(fibraInvoicePaymentClaimsTable)
              .where(and(
                eq(fibraInvoicePaymentClaimsTable.invoiceId, id),
                eq(fibraInvoicePaymentClaimsTable.paymentMode, "direct_to_provider"),
                eq(fibraInvoicePaymentClaimsTable.status, "confirmed"),
              ))
              .limit(1);
            if (!confirmedClaim) {
              throw new AdminRequestError(409, "A direct-to-provider invoice can only be marked paid after the provider confirms its bank transfer.");
            }
          }
          [row] = await tx.update(invoicesTable).set(patch as Partial<typeof invoicesTable.$inferInsert>).where(eq(invoicesTable.id, id)).returning();
          break;
        }
        case "reminder":
          [row] = await tx.update(invoiceRemindersTable).set(patch as Partial<typeof invoiceRemindersTable.$inferInsert>).where(eq(invoiceRemindersTable.id, id)).returning();
          break;
        case "businessProfile":
          [row] = await tx.update(fibraBusinessProfilesTable).set({ ...patch, updatedAt: new Date() }).where(eq(fibraBusinessProfilesTable.organizationId, id)).returning();
          break;
        case "providerSettings":
          [row] = await tx.update(fibraProviderSettingsTable).set({ ...patch, updatedAt: new Date() }).where(eq(fibraProviderSettingsTable.organizationId, id)).returning();
          break;
        case "ticket":
          [row] = await tx.update(fibraTicketsTable).set({
            ...patch,
            updatedAt: new Date(),
            ...(patch.status === "resolved" || patch.status === "closed" ? { resolvedAt: new Date() } : {}),
            ...(patch.status === "open" || patch.status === "investigating" ? { resolvedAt: null } : {}),
          }).where(eq(fibraTicketsTable.id, id)).returning();
          break;
        case "ticketMessage":
          [row] = await tx.update(fibraTicketMessagesTable).set(patch as Partial<typeof fibraTicketMessagesTable.$inferInsert>).where(eq(fibraTicketMessagesTable.id, id)).returning();
          break;
      }
      if (!row) throw new AdminRequestError(404, "Record not found.");
      await audit(tx, userId, "update", entity, id, patch);
      return row;
    });
    res.json(updated);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (isDatabaseConstraintError(error)) {
      res.status(409).json({ error: "The update conflicts with another record or existing network data." });
      return;
    }
    throw error;
  }
});

router.delete("/resources/:entity/:id", async (req, res): Promise<void> => {
  try {
    const entity = getEntity(req);
    const id = getId(req);
    const userId = actorId(res);
    const evidenceKeysToRemove: string[] = [];
    await db.transaction(async (tx) => {
      let before: Record<string, unknown> | null = null;
      switch (entity) {
        case "organization": {
          const [organization] = await tx.select().from(organizationsTable).where(eq(organizationsTable.id, id)).limit(1);
          before = organization as unknown as Record<string, unknown> ?? null;
          if (!before) break;
          const organizationReservations = await tx.select({ id: fibraReservationsTable.id })
            .from(fibraReservationsTable)
            .where(or(
              eq(fibraReservationsTable.ispOrganizationId, id),
              eq(fibraReservationsTable.providerOrganizationId, id),
            ));
          const reservationIds = organizationReservations.map((reservation) => reservation.id);
          const organizationOrders = reservationIds.length
            ? await tx.select({ id: fibraOrdersTable.id }).from(fibraOrdersTable)
              .where(inArray(fibraOrdersTable.reservationId, reservationIds))
            : [];
          const orderIds = organizationOrders.map((order) => order.id);
          const workOrders = orderIds.length
            ? await tx.select({ id: fibraWorkOrdersTable.id }).from(fibraWorkOrdersTable)
              .where(inArray(fibraWorkOrdersTable.orderId, orderIds))
            : [];
          const workOrderIds = workOrders.map((workOrder) => workOrder.id);
          if (workOrderIds.length) {
            const proofs = await tx.select({ storageKey: fibraInstallationProofsTable.storageKey })
              .from(fibraInstallationProofsTable)
              .where(inArray(fibraInstallationProofsTable.workOrderId, workOrderIds));
            evidenceKeysToRemove.push(...proofs.map((proof) => proof.storageKey));
          }
          const ticketIds = await tx.select({ id: fibraTicketsTable.id }).from(fibraTicketsTable)
            .where(or(
              eq(fibraTicketsTable.openedByOrganizationId, id),
              eq(fibraTicketsTable.providerOrganizationId, id),
            ));
          if (ticketIds.length) {
            await tx.delete(fibraTicketMessagesTable).where(inArray(fibraTicketMessagesTable.ticketId, ticketIds.map((ticket) => ticket.id)));
            await tx.delete(fibraTicketsTable).where(inArray(fibraTicketsTable.id, ticketIds.map((ticket) => ticket.id)));
          }
          if (workOrderIds.length) {
            await tx.delete(fibraInstallationProofsTable).where(inArray(fibraInstallationProofsTable.workOrderId, workOrderIds));
            await tx.delete(fibraWorkOrdersTable).where(inArray(fibraWorkOrdersTable.id, workOrderIds));
          }
          if (orderIds.length) {
            await tx.delete(fibraOrderEventsTable).where(inArray(fibraOrderEventsTable.orderId, orderIds));
            await tx.delete(fibraOrdersTable).where(inArray(fibraOrdersTable.id, orderIds));
          }
          if (reservationIds.length) {
            await tx.delete(fibraReservationsTable).where(inArray(fibraReservationsTable.id, reservationIds));
          }
          await tx.delete(fibraLedgerTransactionsTable).where(eq(fibraLedgerTransactionsTable.organizationId, id));
          await tx.delete(fibraSettlementsTable).where(eq(fibraSettlementsTable.providerOrganizationId, id));
          await tx.delete(fibraWalletAccountsTable).where(eq(fibraWalletAccountsTable.organizationId, id));
          await tx.delete(fibraBusinessProfilesTable).where(eq(fibraBusinessProfilesTable.organizationId, id));
          await tx.delete(fibraProviderSettingsTable).where(eq(fibraProviderSettingsTable.organizationId, id));
          const subscriptions = await tx
            .select({ id: subscriptionsTable.id })
            .from(subscriptionsTable)
            .where(or(eq(subscriptionsTable.ispOrganizationId, id), eq(subscriptionsTable.providerOrganizationId, id)));
          const subscriptionIds = subscriptions.map((subscription) => subscription.id);
          await deleteInvoicesForSubscriptions(tx, subscriptionIds);
          if (subscriptionIds.length) await tx.delete(subscriptionsTable).where(inArray(subscriptionsTable.id, subscriptionIds));
          await tx.delete(invoicesTable).where(or(eq(invoicesTable.ispOrganizationId, id), eq(invoicesTable.providerOrganizationId, id)));
          await tx.delete(priceRulesTable).where(eq(priceRulesTable.providerOrganizationId, id));
          await tx.delete(membershipsTable).where(eq(membershipsTable.organizationId, id));
          await tx.delete(odpsTable).where(eq(odpsTable.providerOrganizationId, id));
          await tx.delete(odpGroupsTable).where(eq(odpGroupsTable.providerOrganizationId, id));
          await tx.delete(demarcationsTable).where(eq(demarcationsTable.providerOrganizationId, id));
          await tx.delete(organizationsTable).where(eq(organizationsTable.id, id));
          break;
        }
        case "membership": {
          const [row] = await tx.delete(membershipsTable).where(eq(membershipsTable.id, id)).returning();
          before = row as unknown as Record<string, unknown> ?? null;
          break;
        }
        case "demarcation": {
          const [row] = await tx.select().from(demarcationsTable).where(eq(demarcationsTable.id, id)).limit(1);
          before = row as unknown as Record<string, unknown> ?? null;
          if (!before) break;
          const linkedOdps = await tx.select({ id: odpsTable.id }).from(odpsTable).where(eq(odpsTable.demarcationId, id));
          for (const odp of linkedOdps) await deleteOdp(tx, odp.id);
          await tx.delete(demarcationsTable).where(eq(demarcationsTable.id, id));
          break;
        }
        case "group": {
          const [row] = await tx.select().from(odpGroupsTable).where(eq(odpGroupsTable.id, id)).limit(1);
          before = row as unknown as Record<string, unknown> ?? null;
          if (!before) break;
          await tx.delete(priceRulesTable).where(and(eq(priceRulesTable.scope, "group"), eq(priceRulesTable.targetId, id)));
          await tx.delete(odpGroupsTable).where(eq(odpGroupsTable.id, id));
          break;
        }
        case "odp":
          before = await deleteOdp(tx, id);
          break;
        case "port": {
          const [row] = await tx.select().from(portsTable).where(eq(portsTable.id, id)).limit(1);
          before = row as unknown as Record<string, unknown> ?? null;
          if (!before) break;
          await deleteSubscriptionsForPorts(tx, [id]);
          await tx.delete(priceRulesTable).where(and(eq(priceRulesTable.scope, "port"), eq(priceRulesTable.targetId, id)));
          await tx.delete(portsTable).where(eq(portsTable.id, id));
          break;
        }
        case "priceRule": {
          const [row] = await tx.delete(priceRulesTable).where(eq(priceRulesTable.id, id)).returning();
          before = row as unknown as Record<string, unknown> ?? null;
          break;
        }
        case "subscription": {
          const [row] = await tx.select().from(subscriptionsTable).where(eq(subscriptionsTable.id, id)).limit(1);
          before = row as unknown as Record<string, unknown> ?? null;
          if (!before) break;
          await deleteInvoicesForSubscriptions(tx, [id]);
          await tx.delete(subscriptionsTable).where(eq(subscriptionsTable.id, id));
          await tx.update(portsTable).set({ status: "available" }).where(and(eq(portsTable.id, (row as typeof subscriptionsTable.$inferSelect).portId), eq(portsTable.status, "subscribed")));
          break;
        }
        case "invoice": {
          const [row] = await tx.delete(invoicesTable).where(eq(invoicesTable.id, id)).returning();
          before = row as unknown as Record<string, unknown> ?? null;
          break;
        }
        case "reminder": {
          const [row] = await tx.delete(invoiceRemindersTable).where(eq(invoiceRemindersTable.id, id)).returning();
          before = row as unknown as Record<string, unknown> ?? null;
          break;
        }
        case "businessProfile": {
          const [row] = await tx.delete(fibraBusinessProfilesTable).where(eq(fibraBusinessProfilesTable.organizationId, id)).returning();
          before = row as unknown as Record<string, unknown> ?? null;
          break;
        }
        case "providerSettings": {
          const [row] = await tx.delete(fibraProviderSettingsTable).where(eq(fibraProviderSettingsTable.organizationId, id)).returning();
          before = row as unknown as Record<string, unknown> ?? null;
          break;
        }
        case "ticket": {
          const [row] = await tx.select().from(fibraTicketsTable).where(eq(fibraTicketsTable.id, id)).limit(1);
          before = row as unknown as Record<string, unknown> ?? null;
          if (!before) break;
          await tx.delete(fibraTicketMessagesTable).where(eq(fibraTicketMessagesTable.ticketId, id));
          await tx.delete(fibraTicketsTable).where(eq(fibraTicketsTable.id, id));
          break;
        }
        case "ticketMessage": {
          const [row] = await tx.delete(fibraTicketMessagesTable).where(eq(fibraTicketMessagesTable.id, id)).returning();
          before = row as unknown as Record<string, unknown> ?? null;
          break;
        }
      }
      if (!before) throw new AdminRequestError(404, "Record not found.");
      await audit(tx, userId, "delete", entity, id, before);
    });
    await Promise.all(evidenceKeysToRemove.filter((key) => /^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(key)).flatMap((key) => [
      unlink(join(uploadDirectory, key)).catch(() => undefined),
      unlink(join(uploadDirectory, `${key}.json`)).catch(() => undefined),
    ]));
    res.sendStatus(204);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (isDatabaseConstraintError(error)) {
      res.status(409).json({ error: "This record is still referenced by other network data." });
      return;
    }
    throw error;
  }
});

router.get("/payment-settings", async (_req, res): Promise<void> => {
  await db.insert(fibraPlatformPaymentSettingsTable).values({ id: "global" }).onConflictDoNothing();
  const [settings] = await db.select().from(fibraPlatformPaymentSettingsTable)
    .where(eq(fibraPlatformPaymentSettingsTable.id, "global")).limit(1);
  res.json(GetPlatformPaymentSettingsResponse.parse({
    bankName: settings?.bankName ?? null,
    accountName: settings?.bankAccountName ?? null,
    accountNumber: settings?.bankAccountNumber ?? null,
  }));
});

router.put("/payment-settings", async (req, res): Promise<void> => {
  const parsed = UpdatePlatformPaymentSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const bankName = parsed.data.bankName?.trim() || null;
  const accountName = parsed.data.accountName?.trim() || null;
  const accountNumber = parsed.data.accountNumber?.trim() || null;
  const hasAnyValue = Boolean(bankName || accountName || accountNumber);
  if (hasAnyValue && (!bankName || !accountName || !accountNumber)) {
    res.status(400).json({ error: "Enter the bank, account holder, and account number, or clear all three." });
    return;
  }
  const [settings] = await db.transaction(async (tx) => {
    const [before] = await tx.select().from(fibraPlatformPaymentSettingsTable)
      .where(eq(fibraPlatformPaymentSettingsTable.id, "global")).limit(1);
    const [updated] = await tx.insert(fibraPlatformPaymentSettingsTable).values({
      id: "global",
      bankName,
      bankAccountName: accountName,
      bankAccountNumber: accountNumber,
      updatedBy: actorId(res),
      updatedAt: new Date(),
    }).onConflictDoUpdate({
      target: fibraPlatformPaymentSettingsTable.id,
      set: {
        bankName,
        bankAccountName: accountName,
        bankAccountNumber: accountNumber,
        updatedBy: actorId(res),
        updatedAt: new Date(),
      },
    }).returning();
    await audit(tx, actorId(res), "update", "platformPaymentSettings", "global", {
      before: before ? {
        bankName: before.bankName,
        accountName: before.bankAccountName,
        accountNumber: before.bankAccountNumber,
      } : null,
      after: { bankName, accountName, accountNumber },
    });
    return [updated] as const;
  });
  res.json(UpdatePlatformPaymentSettingsResponse.parse({
    bankName: settings!.bankName,
    accountName: settings!.bankAccountName,
    accountNumber: settings!.bankAccountNumber,
  }));
});

function isDatabaseConstraintError(error: unknown): error is { code: string } {
  return isObject(error) && typeof error.code === "string" && ["23503", "23505", "23514"].includes(error.code);
}

export default router;
