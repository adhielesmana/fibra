import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Router, type IRouter, type RequestHandler } from "express";
import {
  db,
  demarcationsTable,
  fibraBusinessProfilesTable,
  fibraInvoicePaymentClaimsTable,
  fibraInvoiceRefundsTable,
  fibraProviderFeeDisputesTable,
  fibraProviderFeeExportPresetsTable,
  fibraProviderFeeReceivablesTable,
  fibraReferralsTable,
  fibraWalletTopupsTable,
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
  portsTable,
  priceRulesTable,
  subscriptionsTable,
  walletTransactionsTable,
  ordersTable,
} from "@workspace/db";
import { sessionUser } from "../lib/auth";
import { releaseEscrowIfHeld } from "../lib/orders";

const router: IRouter = Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const requireSuperadmin: RequestHandler = async (_req, res, next) => {
  const user = sessionUser(res);
  if (!user) {
    res.status(401).json({ error: "Sign in to continue." });
    return;
  }
  try {
    const [admin] = await db
      .select({ userId: platformAdminsTable.userId })
      .from(platformAdminsTable)
      .where(eq(platformAdminsTable.userId, user.id))
      .limit(1);
    if (!admin) {
      res.status(403).json({ error: "Platform superadmin access is required." });
      return;
    }
    res.locals.platformAdminUserId = user.id;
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
  invoice: ["invoiceNumber", "subscriptionId", "ispOrganizationId", "providerOrganizationId", "serviceLabel", "amount", "currency", "billingStart", "billingEnd", "dueDate", "status"],
  reminder: ["invoiceId", "channel", "note", "sentAt"],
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
    requireEnum(patch, "status", ["IDLE", "RESERVED", "ACTIVE", "FAULTY", "MAINTENANCE"]);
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
    for (const key of ["billingStart", "billingEnd", "dueDate"]) {
      if (key in patch && (typeof patch[key] !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(patch[key] as string))) {
        throw new AdminRequestError(400, `${key} must use YYYY-MM-DD format.`);
      }
    }
  } else if (entity === "reminder") {
    requireUuid(patch, "invoiceId");
    requireEnum(patch, "channel", ["manual"]);
    if ("note" in patch && patch.note !== null && typeof patch.note !== "string") {
      throw new AdminRequestError(400, "note must be text or null.");
    }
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

async function releaseEscrowForDeletedOrders(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  orders: Array<typeof ordersTable.$inferSelect>,
): Promise<void> {
  for (const order of orders) {
    if (order.status === "PORT_RESERVED" || order.status === "TECH_DISPATCHED") {
      await releaseEscrowIfHeld(
        tx,
        order.ispOrganizationId,
        order.id,
        order.monthlyPrice,
        "admin-delete",
        "Admin deletion; escrow released",
      );
    }
  }
}

async function deleteInvoicesForSubscriptions(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  subscriptionIds: string[],
): Promise<void> {  if (!subscriptionIds.length) return;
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
  const odpOrders = await tx.select().from(ordersTable).where(eq(ordersTable.odpId, odpId));
  await releaseEscrowForDeletedOrders(tx, odpOrders);
  if (odpOrders.length) {
    await tx.delete(ordersTable).where(inArray(ordersTable.id, odpOrders.map((order) => order.id)));
  }
  await deleteSubscriptionsForPorts(tx, portIds);
  const priceTargetIds = [odpId, ...portIds];
  await tx.delete(priceRulesTable).where(inArray(priceRulesTable.targetId, priceTargetIds));
  await tx.delete(odpsTable).where(eq(odpsTable.id, odpId));
  return odp as unknown as Record<string, unknown>;
}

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
    db.select().from(platformAdminAuditTable).orderBy(desc(platformAdminAuditTable.createdAt)).limit(200),
  ]);
  const groupsWithLinks = groups.map((group) => ({
    ...group,
    demarcationIds: groupDemarcations.filter((link) => link.groupId === group.id).map((link) => link.demarcationId),
    odpIds: groupOdps.filter((link) => link.groupId === group.id).map((link) => link.odpId),
  }));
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
    auditLogs,
  });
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
          const [existingInvoice] = await tx
            .select({ status: invoicesTable.status, amount: invoicesTable.amount, currency: invoicesTable.currency, ispOrganizationId: invoicesTable.ispOrganizationId, providerOrganizationId: invoicesTable.providerOrganizationId, subscriptionId: invoicesTable.subscriptionId })
            .from(invoicesTable)
            .where(eq(invoicesTable.id, id))
            .limit(1);
          if (!existingInvoice) break;
          const immutableAfterPayment = ["amount", "currency", "ispOrganizationId", "providerOrganizationId", "subscriptionId"];
          const blocked = immutableAfterPayment.filter((field) => field in patch);
          if (existingInvoice.status === "paid" && blocked.length) {
            throw new AdminRequestError(409, `These fields cannot be changed after payment: ${blocked.join(", ")}.`);
          }
          [row] = await tx.update(invoicesTable).set(patch as Partial<typeof invoicesTable.$inferInsert>).where(eq(invoicesTable.id, id)).returning();
          break;
        }
        case "reminder":
          [row] = await tx.update(invoiceRemindersTable).set(patch as Partial<typeof invoiceRemindersTable.$inferInsert>).where(eq(invoiceRemindersTable.id, id)).returning();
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
    await db.transaction(async (tx) => {
      let before: Record<string, unknown> | null = null;
      switch (entity) {
        case "organization": {
          const [organization] = await tx.select().from(organizationsTable).where(eq(organizationsTable.id, id)).limit(1);
          before = organization as unknown as Record<string, unknown> ?? null;
          if (!before) break;
          const orgOrders = await tx
            .select()
            .from(ordersTable)
            .where(
              or(
                eq(ordersTable.ispOrganizationId, id),
                eq(ordersTable.providerOrganizationId, id),
              ),
            );
          await releaseEscrowForDeletedOrders(tx, orgOrders);
          if (orgOrders.length) {
            await tx.delete(ordersTable).where(inArray(ordersTable.id, orgOrders.map((order) => order.id)));
          }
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
          const portOrders = await tx.select().from(ordersTable).where(eq(ordersTable.portId, id));
          await releaseEscrowForDeletedOrders(tx, portOrders);
          if (portOrders.length) {
            await tx.delete(ordersTable).where(inArray(ordersTable.id, portOrders.map((order) => order.id)));
          }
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
          await tx
            .update(ordersTable)
            .set({ status: "TERMINATED", updatedAt: new Date() })
            .where(
              and(
                eq(ordersTable.portId, row.portId),
                eq(ordersTable.ispOrganizationId, row.ispOrganizationId),
                eq(ordersTable.status, "ACTIVE"),
              ),
            );
          await deleteInvoicesForSubscriptions(tx, [id]);
          await tx.delete(subscriptionsTable).where(eq(subscriptionsTable.id, id));
          await tx.update(portsTable).set({ status: "IDLE" }).where(and(eq(portsTable.id, (row as typeof subscriptionsTable.$inferSelect).portId), eq(portsTable.status, "ACTIVE")));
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
      }
      if (!before) throw new AdminRequestError(404, "Record not found.");
      await audit(tx, userId, "delete", entity, id, before);
    });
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

router.post("/wallets/:organizationId/topup", async (req, res): Promise<void> => {
  try {
    const organizationId = req.params.organizationId;
    if (typeof organizationId !== "string" || !UUID_RE.test(organizationId)) {
      throw new AdminRequestError(400, "A valid organization ID is required.");
    }
    const body = isObject(req.body) ? req.body : {};
    const amount = typeof body.amount === "number" ? body.amount : Number.NaN;
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000) {
      throw new AdminRequestError(400, "amount must be a positive number.");
    }
    const note =
      typeof body.note === "string" && body.note.trim()
        ? body.note.trim()
        : "Manual wallet top-up";
    const userId = actorId(res);

    const balance = await db.transaction(async (tx) => {
      const [organization] = await tx
        .update(organizationsTable)
        .set({ walletBalance: sql`${organizationsTable.walletBalance} + ${amount}` })
        .where(eq(organizationsTable.id, organizationId))
        .returning({ balance: organizationsTable.walletBalance });

      if (!organization) throw new AdminRequestError(404, "Organization not found.");

      await tx.insert(walletTransactionsTable).values({
        organizationId,
        type: "TOPUP",
        amount,
        balanceAfter: organization.balance,
        note,
        actorUserId: userId,
      });
      await audit(tx, userId, "update", "wallet", organizationId, { amount, note });

      return organization.balance;
    });

    res.json({ balance });
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

function isDatabaseConstraintError(error: unknown): error is { code: string } {
  return isObject(error) && typeof error.code === "string" && ["23503", "23505", "23514"].includes(error.code);
}

router.get("/kyb", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      organizationId: fibraBusinessProfilesTable.organizationId,
      organizationName: organizationsTable.name,
      legalName: fibraBusinessProfilesTable.legalName,
      registrationNumber: fibraBusinessProfilesTable.registrationNumber,
      taxNumber: fibraBusinessProfilesTable.taxNumber,
      telecomLicense: fibraBusinessProfilesTable.telecomLicense,
      asn: fibraBusinessProfilesTable.asn,
      kybStatus: fibraBusinessProfilesTable.kybStatus,
      submittedAt: fibraBusinessProfilesTable.submittedAt,
      reviewedAt: fibraBusinessProfilesTable.reviewedAt,
      reviewNote: fibraBusinessProfilesTable.reviewNote,
    })
    .from(fibraBusinessProfilesTable)
    .innerJoin(organizationsTable, eq(fibraBusinessProfilesTable.organizationId, organizationsTable.id))
    .orderBy(desc(fibraBusinessProfilesTable.submittedAt));
  res.json(rows);
});

router.post("/kyb/:organizationId/review", async (req, res): Promise<void> => {
  try {
    const organizationId = req.params.organizationId;
    if (typeof organizationId !== "string" || !UUID_RE.test(organizationId)) {
      throw new AdminRequestError(400, "A valid organization ID is required.");
    }
    const body = isObject(req.body) ? req.body : {};
    const decision = body.decision;
    if (decision !== "approved" && decision !== "rejected") {
      throw new AdminRequestError(400, "decision must be approved or rejected.");
    }
    const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : null;
    const userId = actorId(res);
    const now = new Date();
    const profile = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(fibraBusinessProfilesTable)
        .set({ kybStatus: decision, reviewedAt: now, reviewedBy: userId, reviewNote: note, updatedAt: now })
        .where(eq(fibraBusinessProfilesTable.organizationId, organizationId))
        .returning();
      if (!updated) throw new AdminRequestError(404, "Business profile not found.");
      await audit(tx, userId, "update", "kyb", organizationId, { decision, note });
      return updated;
    });
    res.json(profile);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.get("/wallet-topups", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: fibraWalletTopupsTable.id,
      organizationId: fibraWalletTopupsTable.organizationId,
      organizationName: organizationsTable.name,
      amount: fibraWalletTopupsTable.amount,
      currency: fibraWalletTopupsTable.currency,
      bankReference: fibraWalletTopupsTable.bankReference,
      status: fibraWalletTopupsTable.status,
      submittedAt: fibraWalletTopupsTable.submittedAt,
      reviewedAt: fibraWalletTopupsTable.reviewedAt,
      reviewNote: fibraWalletTopupsTable.reviewNote,
    })
    .from(fibraWalletTopupsTable)
    .innerJoin(organizationsTable, eq(fibraWalletTopupsTable.organizationId, organizationsTable.id))
    .orderBy(desc(fibraWalletTopupsTable.submittedAt))
    .limit(200);
  res.json(rows);
});

router.post("/wallet-topups/:id/review", async (req, res): Promise<void> => {
  try {
    const id = req.params.id;
    if (!UUID_RE.test(id)) throw new AdminRequestError(400, "A valid top-up ID is required.");
    const body = isObject(req.body) ? req.body : {};
    const decision = body.decision;
    if (decision !== "approved" && decision !== "rejected") {
      throw new AdminRequestError(400, "decision must be approved or rejected.");
    }
    const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : null;
    const userId = actorId(res);
    const now = new Date();
    const result = await db.transaction(async (tx) => {
      if (decision === "rejected") {
        const [updated] = await tx
          .update(fibraWalletTopupsTable)
          .set({ status: "rejected", reviewedByUserId: userId, reviewedAt: now, reviewNote: note })
          .where(and(eq(fibraWalletTopupsTable.id, id), eq(fibraWalletTopupsTable.status, "pending")))
          .returning();
        if (!updated) throw new AdminRequestError(404, "Pending top-up not found.");
        await audit(tx, userId, "update", "wallet_topup", id, { decision, note });
        return updated;
      }
      const [topup] = await tx
        .update(fibraWalletTopupsTable)
        .set({ status: "approved", reviewedByUserId: userId, reviewedAt: now, reviewNote: note })
        .where(and(eq(fibraWalletTopupsTable.id, id), eq(fibraWalletTopupsTable.status, "pending")))
        .returning();
      if (!topup) throw new AdminRequestError(404, "Pending top-up not found.");
      const [organization] = await tx
        .update(organizationsTable)
        .set({ walletBalance: sql`${organizationsTable.walletBalance} + ${topup.amount}` })
        .where(eq(organizationsTable.id, topup.organizationId))
        .returning({ balance: organizationsTable.walletBalance });
      if (!organization) throw new AdminRequestError(404, "Organization not found.");
      await tx.insert(walletTransactionsTable).values({
        organizationId: topup.organizationId,
        type: "TOPUP",
        amount: topup.amount,
        balanceAfter: organization.balance,
        note: `Top-up ${topup.bankReference}`,
        actorUserId: userId,
      });
      await audit(tx, userId, "update", "wallet_topup", id, { decision, amount: topup.amount });
      return topup;
    });
    res.json(result);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.get("/invoice-payments", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: fibraInvoicePaymentClaimsTable.id,
      invoiceId: fibraInvoicePaymentClaimsTable.invoiceId,
      invoiceNumber: invoicesTable.invoiceNumber,
      payerOrganizationId: fibraInvoicePaymentClaimsTable.payerOrganizationId,
      amount: fibraInvoicePaymentClaimsTable.amount,
      currency: fibraInvoicePaymentClaimsTable.currency,
      bankReference: fibraInvoicePaymentClaimsTable.bankReference,
      status: fibraInvoicePaymentClaimsTable.status,
      submittedAt: fibraInvoicePaymentClaimsTable.submittedAt,
      reviewedAt: fibraInvoicePaymentClaimsTable.reviewedAt,
      reviewNote: fibraInvoicePaymentClaimsTable.reviewNote,
    })
    .from(fibraInvoicePaymentClaimsTable)
    .innerJoin(invoicesTable, eq(fibraInvoicePaymentClaimsTable.invoiceId, invoicesTable.id))
    .orderBy(desc(fibraInvoicePaymentClaimsTable.submittedAt))
    .limit(200);
  res.json(rows);
});

router.post("/invoice-payments/:id/review", async (req, res): Promise<void> => {
  try {
    const id = req.params.id;
    if (!UUID_RE.test(id)) throw new AdminRequestError(400, "A valid payment ID is required.");
    const body = isObject(req.body) ? req.body : {};
    const decision = body.decision;
    if (decision !== "approved" && decision !== "rejected") {
      throw new AdminRequestError(400, "decision must be approved or rejected.");
    }
    const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : null;
    const userId = actorId(res);
    const now = new Date();
    const result = await db.transaction(async (tx) => {
      const [claim] = await tx
        .update(fibraInvoicePaymentClaimsTable)
        .set({ status: decision, reviewedByUserId: userId, reviewedAt: now, reviewNote: note })
        .where(and(eq(fibraInvoicePaymentClaimsTable.id, id), eq(fibraInvoicePaymentClaimsTable.status, "pending")))
        .returning();
      if (!claim) throw new AdminRequestError(404, "Pending payment not found.");
      if (decision === "approved") {
        await tx.update(invoicesTable).set({ status: "paid" }).where(eq(invoicesTable.id, claim.invoiceId));
      }
      await audit(tx, userId, "update", "invoice_payment", id, { decision, invoiceId: claim.invoiceId, amount: claim.amount });
      return claim;
    });
    res.json(result);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.get("/wallet/export", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: fibraWalletTopupsTable.id,
      organizationId: fibraWalletTopupsTable.organizationId,
      organizationName: organizationsTable.name,
      amount: fibraWalletTopupsTable.amount,
      currency: fibraWalletTopupsTable.currency,
      bankReference: fibraWalletTopupsTable.bankReference,
      status: fibraWalletTopupsTable.status,
      submittedByUserId: fibraWalletTopupsTable.submittedByUserId,
      reviewedByUserId: fibraWalletTopupsTable.reviewedByUserId,
      reviewNote: fibraWalletTopupsTable.reviewNote,
      submittedAt: fibraWalletTopupsTable.submittedAt,
      reviewedAt: fibraWalletTopupsTable.reviewedAt,
    })
    .from(fibraWalletTopupsTable)
    .innerJoin(organizationsTable, eq(fibraWalletTopupsTable.organizationId, organizationsTable.id))
    .orderBy(desc(fibraWalletTopupsTable.submittedAt));

  const csvHeader =
    "Top-up ID,Workspace,Amount,Currency,Bank Reference,Status,Submitted By,Reviewed By,Review Note,Submitted At,Reviewed At\n";
  const csvRows = rows.map((row) =>
    [
      row.id,
      row.organizationName,
      row.amount,
      row.currency,
      row.bankReference,
      row.status,
      row.submittedByUserId,
      row.reviewedByUserId ?? "",
      row.reviewNote ?? "",
      row.submittedAt,
      row.reviewedAt ?? "",
    ]
      .map((v) => (v == null ? "" : String(v).includes(",") ? `"${String(v)}"` : String(v)))
      .join(","),
  );
  const csv = csvHeader + csvRows.join("\n");

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", 'attachment; filename="wallet-topups-export.csv"');
  res.send(csv);
});

router.get("/referrals/export", async (_req, res): Promise<void> => {
  const referredOrgs = alias(organizationsTable, "referred_organizations");
  const rows = await db
    .select({
      id: fibraReferralsTable.id,
      referrerOrganizationId: fibraReferralsTable.referrerOrganizationId,
      referrerName: organizationsTable.name,
      referredOrganizationId: fibraReferralsTable.referredOrganizationId,
      referredName: referredOrgs.name,
      referralCode: fibraReferralsTable.referralCode,
      rewardAmount: fibraReferralsTable.rewardAmount,
      currency: fibraReferralsTable.currency,
      status: fibraReferralsTable.status,
      firstPaymentReference: fibraReferralsTable.firstPaymentReference,
      rewardLedgerTransactionId: fibraReferralsTable.rewardLedgerTransactionId,
      createdAt: fibraReferralsTable.createdAt,
      firstPaymentAt: fibraReferralsTable.firstPaymentAt,
    })
    .from(fibraReferralsTable)
    .innerJoin(
      organizationsTable,
      eq(fibraReferralsTable.referrerOrganizationId, organizationsTable.id),
    )
    .innerJoin(
      referredOrgs,
      eq(fibraReferralsTable.referredOrganizationId, referredOrgs.id),
    )
    .orderBy(desc(fibraReferralsTable.createdAt));

  const csvHeader =
    "Referral ID,Referrer Workspace,Referred Workspace,Referral Code,Reward Amount,Currency,Status,First Payment Reference,Reward Ledger Transaction ID,Created At,First Payment At\n";
  const csvRows = rows.map((row) =>
    [
      row.id,
      row.referrerName,
      row.referredName,
      row.referralCode,
      row.rewardAmount,
      row.currency,
      row.status,
      row.firstPaymentReference ?? "",
      row.rewardLedgerTransactionId ?? "",
      row.createdAt,
      row.firstPaymentAt ?? "",
    ]
      .map((v) => (v == null ? "" : String(v).includes(",") ? `"${String(v)}"` : String(v)))
      .join(","),
  );
  const csv = csvHeader + csvRows.join("\n");

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", 'attachment; filename="referral-rewards-export.csv"');
  res.send(csv);
});

router.get("/provider-fees/export", async (_req, res): Promise<void> => {
  const providerId = typeof _req.query.provider === "string" ? _req.query.provider : undefined;
  const startDate = typeof _req.query.startDate === "string" ? _req.query.startDate : undefined;
  const endDate = typeof _req.query.endDate === "string" ? _req.query.endDate : undefined;

  if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    res.status(400).json({ error: "startDate must use YYYY-MM-DD format." });
    return;
  }
  if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    res.status(400).json({ error: "endDate must use YYYY-MM-DD format." });
    return;
  }
  if (startDate && endDate && startDate > endDate) {
    res.status(400).json({ error: "startDate must be before or equal to endDate." });
    return;
  }

  const conditions = [];
  if (providerId) {
    conditions.push(eq(fibraProviderFeeReceivablesTable.providerOrganizationId, providerId));
  }
  if (startDate) {
    conditions.push(
      sql`${fibraProviderFeeReceivablesTable.createdAt}::date >= ${startDate}::date`,
    );
  }
  if (endDate) {
    conditions.push(
      sql`${fibraProviderFeeReceivablesTable.createdAt}::date <= ${endDate}::date`,
    );
  }

  const rows = await db
    .select({
      id: fibraProviderFeeReceivablesTable.id,
      invoiceNumber: invoicesTable.invoiceNumber,
      providerOrganizationId: fibraProviderFeeReceivablesTable.providerOrganizationId,
      providerName: organizationsTable.name,
      invoiceAmount: fibraProviderFeeReceivablesTable.invoiceAmount,
      commissionBps: fibraProviderFeeReceivablesTable.commissionBps,
      feeAmount: fibraProviderFeeReceivablesTable.feeAmount,
      currency: fibraProviderFeeReceivablesTable.currency,
      status: fibraProviderFeeReceivablesTable.status,
      paidAt: fibraProviderFeeReceivablesTable.paidAt,
      createdAt: fibraProviderFeeReceivablesTable.createdAt,
    })
    .from(fibraProviderFeeReceivablesTable)
    .innerJoin(invoicesTable, eq(fibraProviderFeeReceivablesTable.invoiceId, invoicesTable.id))
    .innerJoin(
      organizationsTable,
      eq(fibraProviderFeeReceivablesTable.providerOrganizationId, organizationsTable.id),
    )
    .where(conditions.length ? sql`${sql.join(conditions, sql` AND `)}` : undefined)
    .orderBy(desc(fibraProviderFeeReceivablesTable.createdAt));

  const csvHeader =
    "Receivable ID,Invoice Number,Provider,Invoice Amount,Commission BPS,Fee Amount,Currency,Status,Paid At,Created At\n";
  const csvRows = rows.map((row) =>
    [
      row.id,
      row.invoiceNumber,
      row.providerName,
      row.invoiceAmount,
      row.commissionBps,
      row.feeAmount,
      row.currency,
      row.status,
      row.paidAt ?? "",
      row.createdAt,
    ]
      .map((v) => (v == null ? "" : String(v).includes(",") ? `"${String(v)}"` : String(v)))
      .join(","),
  );
  const csv = csvHeader + csvRows.join("\n");

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", 'attachment; filename="provider-fees-export.csv"');
  res.send(csv);
});

router.post("/invoice-payments/:id/refund", async (req, res): Promise<void> => {
  try {
    const id = req.params.id;
    if (!UUID_RE.test(id)) throw new AdminRequestError(400, "A valid payment ID is required.");
    const body = isObject(req.body) ? req.body : {};
    const amount = typeof body.amount === "number" ? body.amount : Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AdminRequestError(400, "amount must be a positive number.");
    }
    const bankReference = typeof body.bankReference === "string" ? body.bankReference.trim().slice(0, 180) : "";
    if (bankReference.length < 3) {
      throw new AdminRequestError(400, "Enter the bank transfer reference (at least 3 characters).");
    }
    const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : null;
    const userId = actorId(res);
    const result = await db.transaction(async (tx) => {
      const [claim] = await tx
        .select()
        .from(fibraInvoicePaymentClaimsTable)
        .where(eq(fibraInvoicePaymentClaimsTable.id, id))
        .limit(1);
      if (!claim) throw new AdminRequestError(404, "Payment claim not found.");
      if (claim.status !== "approved") {
        throw new AdminRequestError(409, "Only approved payments can be refunded.");
      }
      const [refund] = await tx
        .insert(fibraInvoiceRefundsTable)
        .values({
          invoicePaymentClaimId: claim.id,
          amount,
          currency: claim.currency,
          bankReference,
          note,
          refundedByUserId: userId,
        })
        .returning();
      await audit(tx, userId, "update", "invoice_refund", id, {
        claimId: claim.id,
        invoiceId: claim.invoiceId,
        amount,
        bankReference,
      });
      return refund;
    });
    res.json(result);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.get("/provider-fees/presets", async (_req, res): Promise<void> => {
  // Superadmin context already enforced by router.use(requireSuperadmin)
  const rows = await db
    .select({
      id: fibraProviderFeeExportPresetsTable.id,
      organizationId: fibraProviderFeeExportPresetsTable.organizationId,
      organizationName: organizationsTable.name,
      name: fibraProviderFeeExportPresetsTable.name,
      providerOrganizationId: fibraProviderFeeExportPresetsTable.providerOrganizationId,
      providerName: organizationsTable.name,
      startDate: fibraProviderFeeExportPresetsTable.startDate,
      endDate: fibraProviderFeeExportPresetsTable.endDate,
      createdAt: fibraProviderFeeExportPresetsTable.createdAt,
      updatedAt: fibraProviderFeeExportPresetsTable.updatedAt,
    })
    .from(fibraProviderFeeExportPresetsTable)
    .innerJoin(
      organizationsTable,
      eq(fibraProviderFeeExportPresetsTable.organizationId, organizationsTable.id),
    )
    .orderBy(desc(fibraProviderFeeExportPresetsTable.createdAt));
  res.json(rows);
});

router.post("/provider-fees/presets", async (req, res): Promise<void> => {
  try {
    const body = isObject(req.body) ? req.body : {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) throw new AdminRequestError(400, "Preset name is required.");
    const providerOrganizationId =
      typeof body.providerOrganizationId === "string" &&
      UUID_RE.test(body.providerOrganizationId)
        ? body.providerOrganizationId
        : null;
    const startDate =
      typeof body.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate)
        ? body.startDate
        : null;
    const endDate =
      typeof body.endDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.endDate)
        ? body.endDate
        : null;
    if (startDate && endDate && startDate > endDate) {
      throw new AdminRequestError(400, "startDate must be before or equal to endDate.");
    }
    const userId = actorId(res);
    const [preset] = await db
      .insert(fibraProviderFeeExportPresetsTable)
      .values({
        name,
        providerOrganizationId,
        startDate,
        endDate,
      })
      .returning();
    res.status(201).json(preset);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.patch("/provider-fees/presets/:id", async (req, res): Promise<void> => {
  try {
    const id = req.params.id;
    if (!UUID_RE.test(id)) throw new AdminRequestError(400, "A valid preset ID is required.");
    const body = isObject(req.body) ? req.body : {};
    const name = typeof body.name === "string" ? body.name.trim() : null;
    if (!name) throw new AdminRequestError(400, "Preset name is required.");
    const [updated] = await db
      .update(fibraProviderFeeExportPresetsTable)
      .set({ name, updatedAt: new Date() })
      .where(eq(fibraProviderFeeExportPresetsTable.id, id))
      .returning();
    if (!updated) throw new AdminRequestError(404, "Preset not found.");
    res.json(updated);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.delete("/provider-fees/presets/:id", async (req, res): Promise<void> => {
  try {
    const id = req.params.id;
    if (!UUID_RE.test(id)) throw new AdminRequestError(400, "A valid preset ID is required.");
    const [deleted] = await db
      .delete(fibraProviderFeeExportPresetsTable)
      .where(eq(fibraProviderFeeExportPresetsTable.id, id))
      .returning();
    if (!deleted) throw new AdminRequestError(404, "Preset not found.");
    res.sendStatus(204);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.post("/provider-fees/disputes/:id/resolve", async (req, res): Promise<void> => {
  try {
    const id = req.params.id;
    if (!UUID_RE.test(id)) throw new AdminRequestError(400, "A valid dispute ID is required.");
    const body = isObject(req.body) ? req.body : {};
    const resolution = body.resolution;
    if (resolution !== "upheld" && resolution !== "dismissed") {
      throw new AdminRequestError(400, "resolution must be upheld or dismissed.");
    }
    const resolutionNote = typeof body.note === "string" ? body.note.trim().slice(0, 500) : null;
    const userId = actorId(res);
    const now = new Date();
    const result = await db.transaction(async (tx) => {
      const [dispute] = await tx
        .select()
        .from(fibraProviderFeeDisputesTable)
        .where(eq(fibraProviderFeeDisputesTable.id, id))
        .limit(1);
      if (!dispute) throw new AdminRequestError(404, "Dispute not found.");
      if (dispute.status !== "pending") {
        throw new AdminRequestError(409, "Dispute is already resolved.");
      }
      const [receivable] = await tx
        .select()
        .from(fibraProviderFeeReceivablesTable)
        .where(eq(fibraProviderFeeReceivablesTable.id, dispute.receivableId))
        .limit(1);
      if (!receivable) throw new AdminRequestError(404, "Receivable not found.");
      const feePayable = resolution === "upheld" ? receivable.status === "outstanding" : false;
      const [updated] = await tx
        .update(fibraProviderFeeDisputesTable)
        .set({
          status: "resolved",
          resolution,
          resolutionNote,
          resolvedByUserId: userId,
          resolvedAt: now,
        })
        .where(eq(fibraProviderFeeDisputesTable.id, id))
        .returning();
      await tx.update(fibraProviderFeeReceivablesTable)
        .set({ status: feePayable ? "outstanding" : "disputed" })
        .where(eq(fibraProviderFeeReceivablesTable.id, dispute.receivableId));
      await audit(tx, userId, "update", "fee_dispute", id, {
        resolution,
        resolutionNote,
        receivableId: receivable.id,
        invoiceId: receivable.invoiceId,
      });
      return { ...updated, feePayable, receivable };
    });
    res.json(result);
  } catch (error) {
    if (error instanceof AdminRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

export default router;
