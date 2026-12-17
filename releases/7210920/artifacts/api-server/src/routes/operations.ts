import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { getAuth } from "@clerk/express";
import { and, asc, desc, eq, gte, inArray, lte, or, sql } from "drizzle-orm";
import { raw, Router, type IRouter, type Request, type Response } from "express";
import {
  ListProviderSettlementsResponse,
  CreateWalletTopupBody,
  CreateWalletTopupResponse,
  PayProviderFeeWithWalletParams,
  PayProviderFeeWithWalletResponse,
  ReviewInvoicePaymentBody,
  ReviewInvoicePaymentParams,
  ReviewInvoicePaymentResponse,
  RecordInvoicePaymentRefundBody,
  RecordInvoicePaymentRefundParams,
  RecordInvoicePaymentRefundResponse,
  ListInvoicePaymentNotificationAttemptsParams,
  ListInvoicePaymentNotificationAttemptsResponse,
  RetryInvoicePaymentNotificationResponse,
  SubmitProviderFeeDisputeBody,
  SubmitProviderFeeDisputeParams,
  SubmitProviderFeeDisputeResponse,
  SubmitProviderFeePaymentBody,
  SubmitProviderFeePaymentParams,
  SubmitProviderFeePaymentResponse,
} from "@workspace/api-zod";
import {
  db,
  demarcationsTable,
  fibraBusinessProfilesTable,
  fibraInstallationProofsTable,
  fibraInvoicePaymentClaimsTable,
  fibraInvoicePaymentRefundsTable,
  fibraInvoicePaymentNotificationAttemptsTable,
  fibraInvoicePaymentNotificationsTable,
  fibraLedgerTransactionsTable,
  fibraOrderEventsTable,
  fibraOrdersTable,
  fibraProviderSettingsTable,
  fibraPlatformPaymentSettingsTable,
  fibraProviderFeePaymentClaimsTable,
  fibraProviderFeeDisputesTable,
  fibraProviderFeeReceivablesTable,
  fibraWalletTopupsTable,
  fibraReferralCodesTable,
  fibraReferralsTable,
  fibraReservationsTable,
  fibraSettlementsTable,
  fibraTicketsTable,
  fibraWalletAccountsTable,
  fibraWorkOrdersTable,
  invoicesTable,
  membershipsTable,
  odpsTable,
  organizationsTable,
  portsTable,
  subscriptionsTable,
} from "@workspace/db";
import {
  getProviderPriceContext,
  getWorkspaceForUser,
  isPlatformSuperadmin,
  priceFor,
  type WorkspaceContext,
} from "../lib/fibra-data";
import {
  canSubmitProviderFeePayment,
  canSubmitProviderFeeDispute,
  createProviderFeeReceivable,
  invoiceStatusAfterPaymentReview,
} from "../lib/provider-fees";
import {
  canReviewInvoicePaymentClaim,
  canRetryInvoicePaymentNotification,
  invoicePaymentNotificationRetryReset,
} from "../lib/invoice-payment-notifications";
import { groupProviderSettlementInvoices } from "../lib/provider-settlement-details";
import { awardReferralOnFirstPayment } from "../lib/referral-rewards";
import { availableWalletBalanceAfterCharge } from "../lib/referral-policy";

const router: IRouter = Router();
const uploadDirectory = process.env.FIBRA_UPLOAD_DIR ?? "./uploads";
const evidenceTypes = ["image/jpeg", "image/png", "image/webp"];

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as JsonRecord
    : null;
}

function stringValue(value: unknown, maxLength = 500): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim();
  return clean.length > 0 && clean.length <= maxLength ? clean : null;
}

function numberValue(value: unknown, min: number, max: number): number | null {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}

function fail(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

async function contextFor(req: Request, res: Response, required?: "provider" | "isp") {
  const userId = getAuth(req).userId;
  if (!userId) {
    fail(res, 401, "Sign in to continue.");
    return null;
  }
  const workspace = await getWorkspaceForUser(userId, req.header("x-fibra-workspace-id"));
  if (!workspace) {
    fail(res, 403, "Create a Fibra workspace before continuing.");
    return null;
  }
  if (required && workspace.kind !== required) {
    fail(res, 403, `This action requires a ${required} workspace.`);
    return null;
  }
  return { userId, workspace };
}

function requireWorkspaceRole(
  workspace: WorkspaceContext,
  res: Response,
  allowed: Array<"owner" | "admin" | "member">,
): boolean {
  if (allowed.includes(workspace.role as "owner" | "admin" | "member")) return true;
  fail(res, 403, "Your workspace role cannot perform this action.");
  return false;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radians = (degree: number) => degree * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

const COVERAGE_CELL = 0.05;
type CoverageListing = {
  odp: typeof odpsTable.$inferSelect;
  providerName: string;
  ports: Array<typeof portsTable.$inferSelect>;
  pricing: Awaited<ReturnType<typeof getProviderPriceContext>>;
};

function coverageCell(latitude: number, longitude: number): string {
  return `${Math.floor((latitude + 90) / COVERAGE_CELL)}:${Math.floor((longitude + 180) / COVERAGE_CELL)}`;
}

async function getCoverageListings(): Promise<CoverageListing[]> {
  const records = await db.select({
    odp: odpsTable,
    providerName: organizationsTable.name,
  }).from(odpsTable)
    .innerJoin(organizationsTable, eq(odpsTable.providerOrganizationId, organizationsTable.id))
    .innerJoin(fibraBusinessProfilesTable, eq(organizationsTable.id, fibraBusinessProfilesTable.organizationId))
    .where(and(eq(odpsTable.status, "active"), eq(fibraBusinessProfilesTable.kybStatus, "approved")))
    .limit(10_000);
  if (!records.length) return [];
  const odpIds = records.map((item) => item.odp.id);
  const availablePorts = await db.select().from(portsTable)
    .where(and(inArray(portsTable.odpId, odpIds), eq(portsTable.status, "available")));
  const portsByOdp = new Map<string, Array<typeof portsTable.$inferSelect>>();
  for (const port of availablePorts) {
    const current = portsByOdp.get(port.odpId) ?? [];
    current.push(port);
    portsByOdp.set(port.odpId, current);
  }
  const providers = [...new Set(records.map((item) => item.odp.providerOrganizationId))];
  const priceContexts = await Promise.all(providers.map(async (id) => [id, await getProviderPriceContext(id)] as const));
  const pricingByProvider = new Map(priceContexts);
  const providerSettings = await db.select().from(fibraProviderSettingsTable)
    .where(inArray(fibraProviderSettingsTable.organizationId, providers));
  const bufferByProvider = new Map(providerSettings.map((item) => [item.organizationId, item.capacityBuffer]));
  return records.flatMap(({ odp, providerName }) => {
    const allAvailablePorts = (portsByOdp.get(odp.id) ?? []).sort((a, b) => a.portNumber - b.portNumber);
    const buffer = bufferByProvider.get(odp.providerOrganizationId) ?? 0;
    const ports = allAvailablePorts.slice(0, Math.max(0, allAvailablePorts.length - buffer));
    const pricing = pricingByProvider.get(odp.providerOrganizationId);
    return ports.length && pricing ? [{ odp, providerName, ports, pricing }] : [];
  });
}

function findCoverage(
  listingIndex: Map<string, CoverageListing[]>,
  latitude: number,
  longitude: number,
  maxDropMeters: number,
): JsonRecord[] {
  const latitudeCells = Math.ceil(maxDropMeters / 111_000 / COVERAGE_CELL) + 1;
  const cosine = Math.max(0.05, Math.cos(latitude * Math.PI / 180));
  const longitudeCells = Math.ceil(maxDropMeters / (111_000 * cosine) / COVERAGE_CELL) + 1;
  const row = Math.floor((latitude + 90) / COVERAGE_CELL);
  const column = Math.floor((longitude + 180) / COVERAGE_CELL);
  const candidates = new Set<CoverageListing>();
  for (let latOffset = -latitudeCells; latOffset <= latitudeCells; latOffset += 1) {
    for (let lonOffset = -longitudeCells; lonOffset <= longitudeCells; lonOffset += 1) {
      for (const candidate of listingIndex.get(`${row + latOffset}:${column + lonOffset}`) ?? []) candidates.add(candidate);
    }
  }
  const output: JsonRecord[] = [];
  for (const { odp, providerName, ports, pricing } of candidates) {
    if (odp.latitude === null || odp.longitude === null) continue;
    const distanceMeters = haversineMeters(latitude, longitude, odp.latitude, odp.longitude);
    if (distanceMeters > maxDropMeters) continue;
    const prices = ports.map((port) => priceFor(port.id, odp.id, pricing))
      .filter((price): price is NonNullable<typeof price> => Boolean(price));
    if (!prices.length) continue;
    const best = prices.sort((a, b) => a.amount - b.amount)[0]!;
    output.push({
      id: odp.id,
      name: odp.name,
      code: `ODP-${odp.id.slice(0, 4).toUpperCase()}`,
      city: odp.city,
      latitude: Math.round(odp.latitude * 100) / 100,
      longitude: Math.round(odp.longitude * 100) / 100,
      availablePorts: ports.length,
      capacity: odp.capacity,
      distanceMeters,
      providerName,
      monthlyPrice: best.amount,
      currency: best.currency,
      priceScope: best.scope,
    });
  }
  return output.sort((a, b) => Number(a.distanceMeters) - Number(b.distanceMeters) || Number(a.monthlyPrice) - Number(b.monthlyPrice));
}

async function ensureKybApproved(organizationId: string): Promise<boolean> {
  const [profile] = await db.select({ kybStatus: fibraBusinessProfilesTable.kybStatus })
    .from(fibraBusinessProfilesTable)
    .where(eq(fibraBusinessProfilesTable.organizationId, organizationId))
    .limit(1);
  return profile?.kybStatus === "approved";
}

async function ensureWallet(organizationId: string) {
  await db.insert(fibraWalletAccountsTable).values({ organizationId }).onConflictDoNothing();
  const [account] = await db.select().from(fibraWalletAccountsTable)
    .where(eq(fibraWalletAccountsTable.organizationId, organizationId)).limit(1);
  return account;
}

function startOfNextMonth(date: Date): string {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
}

function proratedMonthAmount(monthlyPrice: number, start: Date): number {
  const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  const remainingDays = lastDay - start.getUTCDate() + 1;
  return Math.round((monthlyPrice * remainingDays / lastDay) * 100) / 100;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

async function appendOrderEvent(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  orderId: string,
  actorUserId: string,
  organizationId: string | null,
  fromState: string | null,
  toState: string,
  note?: string | null,
  metadata: Record<string, unknown> = {},
) {
  await tx.insert(fibraOrderEventsTable).values({
    orderId,
    actorUserId,
    actorOrganizationId: organizationId,
    fromState,
    toState,
    note: note ?? null,
    metadata,
  });
}

async function mapOrder(orderId: string, organizationId: string, role: "provider" | "isp") {
  const [row] = await db.select({
    order: fibraOrdersTable,
    reservation: fibraReservationsTable,
    port: portsTable,
    odp: odpsTable,
    demarcation: demarcationsTable,
  })
    .from(fibraOrdersTable)
    .innerJoin(fibraReservationsTable, eq(fibraOrdersTable.reservationId, fibraReservationsTable.id))
    .innerJoin(portsTable, eq(fibraReservationsTable.portId, portsTable.id))
    .innerJoin(odpsTable, eq(portsTable.odpId, odpsTable.id))
    .innerJoin(demarcationsTable, eq(odpsTable.demarcationId, demarcationsTable.id))
    .where(eq(fibraOrdersTable.id, orderId))
    .limit(1);
  if (!row) return null;
  const owns = role === "provider"
    ? row.order.reservationId === row.reservation.id && row.reservation.providerOrganizationId === organizationId
    : row.reservation.ispOrganizationId === organizationId;
  if (!owns) return null;
  const locationRevealed = !["PORT_RESERVED", "RESERVATION_EXPIRED"].includes(row.order.state);
  return {
    id: row.order.id,
    circuitId: row.order.circuitId,
    state: row.order.state,
    reservationId: row.reservation.id,
    odpName: row.odp.name,
    portNumber: row.port.portNumber,
    providerOrganizationId: row.reservation.providerOrganizationId,
    ispOrganizationId: row.reservation.ispOrganizationId,
    price: row.reservation.monthlyPrice,
    currency: row.reservation.currency,
    expiresAt: row.reservation.expiresAt,
    location: !locationRevealed ? null : {
      latitude: row.reservation.customerLatitude,
      longitude: row.reservation.customerLongitude,
      address: row.reservation.customerLabel ?? row.odp.address ?? row.demarcation.address,
    },
    ontSerial: row.order.ontSerial,
    accessMode: row.order.accessMode,
    handoverPop: row.order.handoverPop,
    svlan: row.order.svlan,
    cvlan: row.order.cvlan,
    createdAt: row.order.createdAt,
  };
}

router.get("/workspace/kyb", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  await db.insert(fibraBusinessProfilesTable).values({ organizationId: context.workspace.id }).onConflictDoNothing();
  const [profile] = await db.select().from(fibraBusinessProfilesTable)
    .where(eq(fibraBusinessProfilesTable.organizationId, context.workspace.id)).limit(1);
  res.json(profile);
});

router.put("/workspace/kyb", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
  const body = record(req.body);
  if (!body) return fail(res, 400, "Send a valid business profile.");
  const legalName = stringValue(body.legalName, 180);
  const registrationNumber = stringValue(body.registrationNumber, 100);
  const taxNumber = stringValue(body.taxNumber, 100);
  const telecomLicense = stringValue(body.telecomLicense, 120);
  const asn = stringValue(body.asn, 32);
  if (!legalName || !registrationNumber || !taxNumber || !telecomLicense) {
    return fail(res, 400, "Legal name, registration number, tax number, and telecom license are required.");
  }
  await db.insert(fibraBusinessProfilesTable).values({
    organizationId: context.workspace.id,
    legalName,
    registrationNumber,
    taxNumber,
    telecomLicense,
    asn,
    kybStatus: "draft",
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: fibraBusinessProfilesTable.organizationId,
    set: { legalName, registrationNumber, taxNumber, telecomLicense, asn, kybStatus: "draft", updatedAt: new Date() },
  });
  const [profile] = await db.select().from(fibraBusinessProfilesTable)
    .where(eq(fibraBusinessProfilesTable.organizationId, context.workspace.id)).limit(1);
  res.json(profile);
});

router.post("/workspace/kyb", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
  const [profile] = await db.select().from(fibraBusinessProfilesTable)
    .where(eq(fibraBusinessProfilesTable.organizationId, context.workspace.id)).limit(1);
  if (!profile?.legalName || !profile.registrationNumber || !profile.taxNumber || !profile.telecomLicense) {
    return fail(res, 400, "Complete and save the required business details before submitting.");
  }
  const [submitted] = await db.update(fibraBusinessProfilesTable)
    .set({ kybStatus: "submitted", submittedAt: new Date(), reviewNote: null, updatedAt: new Date() })
    .where(eq(fibraBusinessProfilesTable.organizationId, context.workspace.id)).returning();
  res.json(submitted);
});

router.post("/provider/inventory/import", async (req, res): Promise<void> => {
  const context = await contextFor(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
  const body = record(req.body);
  const records = body?.records;
  if (!Array.isArray(records) || records.length > 10_000) return fail(res, 400, "Send no more than 10,000 parsed ODP records.");
  const errors: Array<{ row: number; error: string }> = [];
  const accepted: Array<{ row: number; record: JsonRecord; demarcationId: string; name: string; code: string; city: string; capacity: number; latitude: number; longitude: number }> = [];
  const seen = new Set<string>();
  for (const [index, value] of records.entries()) {
    const item = record(value);
    if (!item) {
      errors.push({ row: index + 1, error: "Row is not an object." });
      continue;
    }
    const name = stringValue(item.name ?? item.odpName ?? item.odpname, 180);
    const code = stringValue(item.code ?? item.odpCode ?? item.odpcode, 100);
    const city = stringValue(item.city, 120);
    const demarcationId = stringValue(item.demarcationId ?? item.demarcation_id ?? item.demarcationid, 64);
    const capacity = numberValue(item.capacity ?? item.portCapacity ?? item.portcapacity, 1, 512);
    const latitude = numberValue(item.latitude, -90, 90);
    const longitude = numberValue(item.longitude, -180, 180);
    if (!name || !code || !city || !demarcationId || !capacity || !Number.isInteger(capacity) || latitude === null || longitude === null) {
      errors.push({ row: index + 1, error: "Provide name, code, city, owned demarcation, whole-number capacity, and valid coordinates." });
      continue;
    }
    if (seen.has(code.toLowerCase())) {
      errors.push({ row: index + 1, error: "Duplicate ODP code in this file." });
      continue;
    }
    seen.add(code.toLowerCase());
    accepted.push({ row: index + 1, record: item, demarcationId, name, code, city, capacity, latitude, longitude });
  }
  const ownedDemarcations = accepted.length
    ? await db.select({ id: demarcationsTable.id }).from(demarcationsTable)
      .where(and(
        eq(demarcationsTable.providerOrganizationId, context.workspace.id),
        inArray(demarcationsTable.id, [...new Set(accepted.map((item) => item.demarcationId))]),
      ))
    : [];
  const demarcationIds = new Set(ownedDemarcations.map((item) => item.id));
  const existingRows = await db.select({ code: odpsTable.code }).from(odpsTable)
    .where(eq(odpsTable.providerOrganizationId, context.workspace.id));
  const existingCodes = new Set(existingRows.map((item) => item.code.toLowerCase()));
  const valid = accepted.filter((item) => {
    if (!demarcationIds.has(item.demarcationId)) {
      errors.push({ row: item.row, error: "Demarcation is not owned by this provider." });
      return false;
    }
    if (existingCodes.has(item.code.toLowerCase())) {
      errors.push({ row: item.row, error: "An ODP with this code already exists." });
      return false;
    }
    existingCodes.add(item.code.toLowerCase());
    return true;
  });
  let imported = 0;
  await db.transaction(async (tx) => {
    const itemByCode = new Map(valid.map((item) => [item.code, item]));
    for (let offset = 0; offset < valid.length; offset += 250) {
      const batch = valid.slice(offset, offset + 250);
      const created = await tx.insert(odpsTable).values(batch.map((item) => ({
        providerOrganizationId: context.workspace.id,
        demarcationId: item.demarcationId,
        name: item.name,
        code: item.code,
        city: item.city,
        address: stringValue(item.record.address, 300),
        latitude: item.latitude,
        longitude: item.longitude,
        capacity: item.capacity,
      }))).returning({ id: odpsTable.id, code: odpsTable.code });
      const newPorts = created.flatMap((odp) => {
        const source = itemByCode.get(odp.code);
        return source ? Array.from({ length: source.capacity }, (_, index) => ({
          odpId: odp.id,
          portNumber: index + 1,
        })) : [];
      });
      for (let portOffset = 0; portOffset < newPorts.length; portOffset += 5_000) {
        await tx.insert(portsTable).values(newPorts.slice(portOffset, portOffset + 5_000));
      }
      imported += created.length;
    }
  });
  res.json({ imported, rejected: errors.length, errors });
});

router.get("/coverage", async (req, res): Promise<void> => {
  const context = await contextFor(req, res, "isp");
  if (!context) return;
  if (!await ensureKybApproved(context.workspace.id)) return fail(res, 403, "Business verification must be approved before accessing live coverage.");
  const latitude = numberValue(req.query.latitude, -90, 90);
  const longitude = numberValue(req.query.longitude, -180, 180);
  const maxDropMeters = numberValue(req.query.maxDropMeters, 1, 5000) ?? 250;
  if (latitude === null || longitude === null) return fail(res, 400, "Provide valid latitude and longitude coordinates.");
  const listings = await getCoverageListings();
  const index = new Map<string, CoverageListing[]>();
  for (const listing of listings) {
    if (listing.odp.latitude === null || listing.odp.longitude === null) continue;
    const cell = coverageCell(listing.odp.latitude, listing.odp.longitude);
    index.set(cell, [...(index.get(cell) ?? []), listing]);
  }
  res.json(findCoverage(index, latitude, longitude, maxDropMeters));
});

router.post("/coverage/bulk", async (req, res): Promise<void> => {
  const context = await contextFor(req, res, "isp");
  if (!context) return;
  if (!await ensureKybApproved(context.workspace.id)) return fail(res, 403, "Business verification must be approved before accessing live coverage.");
  const body = record(req.body);
  const leads = body?.leads;
  const maxDropMeters = numberValue(body?.maxDropMeters, 1, 5000) ?? 250;
  if (!Array.isArray(leads) || leads.length > 5000) return fail(res, 400, "Send no more than 5,000 lead locations.");
  const listings = await getCoverageListings();
  const index = new Map<string, CoverageListing[]>();
  for (const listing of listings) {
    if (listing.odp.latitude === null || listing.odp.longitude === null) continue;
    const cell = coverageCell(listing.odp.latitude, listing.odp.longitude);
    index.set(cell, [...(index.get(cell) ?? []), listing]);
  }
  const results = leads.map((value, rowIndex) => {
    const lead = record(value);
    const leadId = stringValue(lead?.id, 120) ?? String(rowIndex + 1);
    const latitude = numberValue(lead?.latitude, -90, 90);
    const longitude = numberValue(lead?.longitude, -180, 180);
    if (latitude === null || longitude === null) return { id: leadId, error: "Invalid latitude or longitude.", coverage: [] };
    return { id: leadId, coverage: findCoverage(index, latitude, longitude, maxDropMeters) };
  });
  res.json(results);
});

router.get("/reservations", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  const rows = await db.select({
    reservation: fibraReservationsTable,
    odpName: odpsTable.name,
    city: odpsTable.city,
    portNumber: portsTable.portNumber,
  })
    .from(fibraReservationsTable)
    .innerJoin(portsTable, eq(fibraReservationsTable.portId, portsTable.id))
    .innerJoin(odpsTable, eq(portsTable.odpId, odpsTable.id))
    .where(or(
      eq(fibraReservationsTable.ispOrganizationId, context.workspace.id),
      eq(fibraReservationsTable.providerOrganizationId, context.workspace.id),
    ))
    .orderBy(desc(fibraReservationsTable.createdAt));
  res.json(rows.map(({ reservation, odpName, city, portNumber }) => ({
    id: reservation.id,
    status: reservation.status,
    monthlyPrice: reservation.monthlyPrice,
    currency: reservation.currency,
    expiresAt: reservation.expiresAt,
    createdAt: reservation.createdAt,
    odpName,
    city,
    portNumber,
    exactLocation: reservation.status === "converted",
  })));
});

router.post("/reservations", async (req, res): Promise<void> => {
  const context = await contextFor(req, res, "isp");
  if (!context) return;
  if (!await ensureKybApproved(context.workspace.id)) return fail(res, 403, "Complete business verification before reserving infrastructure.");
  const body = record(req.body);
  const odpId = stringValue(body?.odpId, 64);
  const customerLatitude = numberValue(body?.latitude, -90, 90);
  const customerLongitude = numberValue(body?.longitude, -180, 180);
  const customerLabel = stringValue(body?.customerLabel, 180);
  if (!odpId || customerLatitude === null || customerLongitude === null) {
    return fail(res, 400, "Choose an ODP and provide the service address coordinates.");
  }
  const [odp] = await db.select().from(odpsTable).where(eq(odpsTable.id, odpId)).limit(1);
  if (!odp || odp.status !== "active") return fail(res, 404, "This coverage listing is not available.");
  const distanceMeters = haversineMeters(customerLatitude, customerLongitude, odp.latitude ?? customerLatitude, odp.longitude ?? customerLongitude);
  const [settings] = await db.select().from(fibraProviderSettingsTable)
    .where(eq(fibraProviderSettingsTable.organizationId, odp.providerOrganizationId)).limit(1);
  const maxDrop = settings?.maxDropMeters ?? 250;
  if (distanceMeters > maxDrop) return fail(res, 400, "The address is beyond this provider's maximum drop-cable distance.");
  const priceContext = await getProviderPriceContext(odp.providerOrganizationId);
  const now = new Date();
  const expiry = new Date(now.getTime() + (settings?.reservationTtlHours ?? 48) * 60 * 60 * 1000);
  try {
    const result = await db.transaction(async (tx) => {
      const availablePorts = await tx.select().from(portsTable)
        .where(and(eq(portsTable.odpId, odp.id), eq(portsTable.status, "available")))
        .orderBy(asc(portsTable.portNumber))
        .for("update", { skipLocked: true });
      const candidates = availablePorts.slice(0, Math.max(0, availablePorts.length - (settings?.capacityBuffer ?? 0)));
      const pricedPorts = candidates.map((port) => ({ port, price: priceFor(port.id, odp.id, priceContext) }))
        .filter((item): item is { port: typeof item.port; price: NonNullable<typeof item.price> } => Boolean(item.price))
        .sort((a, b) => a.price.amount - b.price.amount || a.port.portNumber - b.port.portNumber);
      const port = pricedPorts[0]?.port;
      const price = pricedPorts[0]?.price;
      if (!candidates.length) throw new Error("PORT_UNAVAILABLE");
      if (!price) throw new Error("PRICE_NOT_SET");
      if (!port) throw new Error("PORT_UNAVAILABLE");
      await tx.insert(fibraWalletAccountsTable).values({ organizationId: context.workspace.id }).onConflictDoNothing();
      const [wallet] = await tx.select().from(fibraWalletAccountsTable)
        .where(eq(fibraWalletAccountsTable.organizationId, context.workspace.id)).for("update").limit(1);
      if (!wallet || wallet.balance - wallet.heldBalance < price.amount) throw new Error("INSUFFICIENT_FUNDS");
      const [reservedPort] = await tx.update(portsTable).set({ status: "reserved" })
        .where(and(eq(portsTable.id, port.id), eq(portsTable.status, "available"))).returning();
      if (!reservedPort) throw new Error("PORT_UNAVAILABLE");
      const [reservation] = await tx.insert(fibraReservationsTable).values({
        portId: port.id,
        ispOrganizationId: context.workspace.id,
        providerOrganizationId: odp.providerOrganizationId,
        monthlyPrice: price.amount,
        currency: price.currency,
        customerLatitude,
        customerLongitude,
        customerLabel,
        dropDistanceMeters: distanceMeters,
        expiresAt: expiry,
      }).returning();
      const [order] = await tx.insert(fibraOrdersTable).values({
        circuitId: `FBR-${randomUUID().slice(0, 8).toUpperCase()}`,
        reservationId: reservation.id,
        state: "PORT_RESERVED",
        customerAddress: customerLabel,
      }).returning();
      const heldBalance = wallet.heldBalance + price.amount;
      await tx.update(fibraWalletAccountsTable).set({ heldBalance, updatedAt: now })
        .where(eq(fibraWalletAccountsTable.organizationId, context.workspace.id));
      await tx.insert(fibraLedgerTransactionsTable).values({
        organizationId: context.workspace.id,
        orderId: order.id,
        type: "ESCROW_HOLD",
        amount: price.amount,
        balanceAfter: wallet.balance,
        heldBalanceAfter: heldBalance,
        reference: reservation.id,
        actorUserId: context.userId,
      });
      await appendOrderEvent(tx, order.id, context.userId, context.workspace.id, null, "PORT_RESERVED", "Port held for 48 hours.");
      return { reservation, order, odp, port, price };
    });
    res.status(201).json({
      id: result.reservation.id,
      orderId: result.order.id,
      circuitId: result.order.circuitId,
      state: result.order.state,
      expiresAt: result.reservation.expiresAt,
      monthlyPrice: result.price.amount,
      currency: result.price.currency,
      odpName: result.odp.name,
      portNumber: result.port.portNumber,
      distanceMeters,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "PORT_UNAVAILABLE") return fail(res, 409, "That port was just reserved. Refresh coverage and choose another ODP.");
    if (error instanceof Error && error.message === "PRICE_NOT_SET") return fail(res, 400, "This ODP no longer has a published price.");
    if (error instanceof Error && error.message === "INSUFFICIENT_FUNDS") return fail(res, 402, "Your wallet does not have enough available funds for this escrow hold.");
    throw error;
  }
});

router.get("/orders", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  const key = context.workspace.kind === "provider"
    ? fibraReservationsTable.providerOrganizationId
    : fibraReservationsTable.ispOrganizationId;
  const orders = await db.select({ id: fibraOrdersTable.id })
    .from(fibraOrdersTable)
    .innerJoin(fibraReservationsTable, eq(fibraOrdersTable.reservationId, fibraReservationsTable.id))
    .where(eq(key, context.workspace.id))
    .orderBy(desc(fibraOrdersTable.updatedAt));
  const result = await Promise.all(orders.map((item) => mapOrder(item.id, context.workspace.id, context.workspace.kind)));
  const orderIds = orders.map((item) => item.id);
  const events = orderIds.length
    ? await db.select().from(fibraOrderEventsTable).where(inArray(fibraOrderEventsTable.orderId, orderIds)).orderBy(asc(fibraOrderEventsTable.createdAt))
    : [];
  res.json(result.filter(Boolean).map((item) => ({ ...item, events: events.filter((event) => event.orderId === item!.id) })));
});

router.post("/orders/:id/dispatch", async (req, res): Promise<void> => {
  const context = await contextFor(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
  const body = record(req.body);
  const technicianUserId = stringValue(body?.technicianUserId, 180);
  const [order] = await db.select({
    order: fibraOrdersTable,
    reservation: fibraReservationsTable,
  }).from(fibraOrdersTable)
    .innerJoin(fibraReservationsTable, eq(fibraOrdersTable.reservationId, fibraReservationsTable.id))
    .where(and(eq(fibraOrdersTable.id, req.params.id as string), eq(fibraReservationsTable.providerOrganizationId, context.workspace.id)))
    .limit(1);
  if (!order) return fail(res, 404, "Order not found in this provider workspace.");
  if (order.order.state !== "PORT_RESERVED") return fail(res, 409, "Only an active reservation can be dispatched.");
  if (technicianUserId) {
    const [member] = await db.select({ id: membershipsTable.id }).from(membershipsTable)
      .where(and(eq(membershipsTable.organizationId, context.workspace.id), eq(membershipsTable.userId, technicianUserId))).limit(1);
    if (!member) return fail(res, 400, "The technician must belong to this provider workspace.");
  }
  const now = new Date();
  const updated = await db.transaction(async (tx) => {
    const [workOrder] = await tx.insert(fibraWorkOrdersTable).values({
      orderId: order.order.id,
      technicianUserId,
      status: technicianUserId ? "assigned" : "unassigned",
      priority: "P2",
      assignedAt: technicianUserId ? now : null,
      slaDeadlineAt: addDays(now, 1),
    }).returning();
    await tx.update(fibraOrdersTable).set({ state: "TECH_DISPATCHED", updatedAt: now }).where(eq(fibraOrdersTable.id, order.order.id));
    await appendOrderEvent(tx, order.order.id, context.userId, context.workspace.id, order.order.state, "TECH_DISPATCHED", "Field work dispatched.");
    return workOrder;
  });
  res.json({ ...updated, locationUnlocked: true });
});

router.get("/field/work-orders", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  const rows = await db.select({
    workOrder: fibraWorkOrdersTable,
    order: fibraOrdersTable,
    reservation: fibraReservationsTable,
    port: portsTable,
    odp: odpsTable,
    demarcation: demarcationsTable,
  }).from(fibraWorkOrdersTable)
    .innerJoin(fibraOrdersTable, eq(fibraWorkOrdersTable.orderId, fibraOrdersTable.id))
    .innerJoin(fibraReservationsTable, eq(fibraOrdersTable.reservationId, fibraReservationsTable.id))
    .innerJoin(portsTable, eq(fibraReservationsTable.portId, portsTable.id))
    .innerJoin(odpsTable, eq(portsTable.odpId, odpsTable.id))
    .innerJoin(demarcationsTable, eq(odpsTable.demarcationId, demarcationsTable.id))
    .where(context.workspace.kind === "provider"
      ? or(
        eq(fibraWorkOrdersTable.technicianUserId, context.userId),
        eq(fibraReservationsTable.providerOrganizationId, context.workspace.id),
      )
      : eq(fibraWorkOrdersTable.technicianUserId, context.userId))
    .orderBy(asc(fibraWorkOrdersTable.slaDeadlineAt));
  const proofs = rows.length
    ? await db.select({
      id: fibraInstallationProofsTable.id,
      workOrderId: fibraInstallationProofsTable.workOrderId,
      photoType: fibraInstallationProofsTable.photoType,
      storageKey: fibraInstallationProofsTable.storageKey,
      capturedLatitude: fibraInstallationProofsTable.capturedLatitude,
      capturedLongitude: fibraInstallationProofsTable.capturedLongitude,
      opmDbmValue: fibraInstallationProofsTable.opmDbmValue,
      ontSerial: fibraInstallationProofsTable.ontSerial,
      capturedAt: fibraInstallationProofsTable.capturedAt,
    }).from(fibraInstallationProofsTable)
      .where(inArray(fibraInstallationProofsTable.workOrderId, rows.map((row) => row.workOrder.id)))
    : [];
  res.json(rows.map(({ workOrder, order, reservation, port, odp, demarcation }) => ({
    ...workOrder,
    circuitId: order.circuitId,
    orderId: order.id,
    state: order.state,
    customerAddress: reservation.customerLabel ?? order.customerAddress,
    odpName: odp.name,
    odpCode: odp.code,
    portNumber: port.portNumber,
    latitude: reservation.customerLatitude,
    longitude: reservation.customerLongitude,
    odpLocation: { latitude: odp.latitude, longitude: odp.longitude },
    demarcation: demarcation.name,
    serviceLocation: { latitude: reservation.customerLatitude, longitude: reservation.customerLongitude, label: reservation.customerLabel },
    proofs: proofs.filter((proof) => proof.workOrderId === workOrder.id),
  })));
});

router.post(
  "/field/work-orders/:id/uploads",
  raw({ type: evidenceTypes, limit: "10mb" }),
  async (req, res): Promise<void> => {
    const context = await contextFor(req, res);
    if (!context) return;
    const contentType = req.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() ?? "";
    if (!evidenceTypes.includes(contentType)) return fail(res, 415, "Use a JPEG, PNG, or WebP image.");
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) return fail(res, 400, "Upload a non-empty image.");
    const [workOrder] = await db.select().from(fibraWorkOrdersTable)
      .where(and(eq(fibraWorkOrdersTable.id, req.params.id as string), eq(fibraWorkOrdersTable.technicianUserId, context.userId)))
      .limit(1);
    if (!workOrder) return fail(res, 404, "Assigned work order not found.");
    if (workOrder.completedAt) return fail(res, 409, "This work order already has a complete evidence set.");
    const extension = contentType === "image/png" ? "png"
      : contentType === "image/webp" ? "webp" : "jpg";
    const storageKey = `${randomUUID()}.${extension}`;
    await mkdir(uploadDirectory, { recursive: true });
    await writeFile(join(uploadDirectory, storageKey), req.body, { flag: "wx" });
    await writeFile(join(uploadDirectory, `${storageKey}.json`), JSON.stringify({
      workOrderId: workOrder.id,
      technicianUserId: context.userId,
      createdAt: new Date().toISOString(),
    }), { flag: "wx" });
    res.status(201).json({ storageKey, contentType, size: req.body.length });
  },
);

router.get("/field/uploads/:key", async (req, res): Promise<void> => {
  const userId = getAuth(req).userId;
  if (!userId) return fail(res, 401, "Sign in to continue.");
  const [workspace, isSuperadmin] = await Promise.all([
    getWorkspaceForUser(userId),
    isPlatformSuperadmin(userId),
  ]);
  if (!workspace && !isSuperadmin) return fail(res, 403, "Create a Fibra workspace before continuing.");
  const storageKey = stringValue(req.params.key, 80);
  if (!storageKey || !/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(storageKey)) return fail(res, 400, "Invalid evidence reference.");
  const [proof] = await db.select({
    proof: fibraInstallationProofsTable,
    workOrder: fibraWorkOrdersTable,
    reservation: fibraReservationsTable,
  }).from(fibraInstallationProofsTable)
    .innerJoin(fibraWorkOrdersTable, eq(fibraInstallationProofsTable.workOrderId, fibraWorkOrdersTable.id))
    .innerJoin(fibraOrdersTable, eq(fibraWorkOrdersTable.orderId, fibraOrdersTable.id))
    .innerJoin(fibraReservationsTable, eq(fibraOrdersTable.reservationId, fibraReservationsTable.id))
    .where(eq(fibraInstallationProofsTable.storageKey, storageKey))
    .limit(1);
  if (!proof) return fail(res, 404, "Evidence not found.");
  const authorized = isSuperadmin
    || proof.workOrder.technicianUserId === userId
    || proof.reservation.ispOrganizationId === workspace?.id
    || proof.reservation.providerOrganizationId === workspace?.id;
  if (!authorized) return fail(res, 403, "You cannot access this installation evidence.");
  const contentType = storageKey.endsWith(".png") ? "image/png" : storageKey.endsWith(".webp") ? "image/webp" : "image/jpeg";
  try {
    const image = await readFile(join(uploadDirectory, storageKey));
    res.type(contentType).send(image);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fail(res, 404, "Evidence file is missing from storage.");
    throw error;
  }
});

router.post("/field/work-orders/:id/exceptions", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  const body = record(req.body);
  const action = stringValue(body?.action, 12);
  const code = stringValue(body?.code, 40);
  const note = stringValue(body?.note, 1000);
  if (!["pause", "resume"].includes(action ?? "")) return fail(res, 400, "Choose pause or resume for the field work order.");
  if (action === "pause" && (!code || !["customer_absent", "access_blocked", "safety_risk", "weather", "other"].includes(code) || !note)) {
    return fail(res, 400, "Paused work needs a supported exception code and explanation.");
  }
  const [workOrder] = await db.select().from(fibraWorkOrdersTable)
    .where(and(eq(fibraWorkOrdersTable.id, req.params.id as string), eq(fibraWorkOrdersTable.technicianUserId, context.userId)))
    .limit(1);
  if (!workOrder) return fail(res, 404, "Assigned work order not found.");
  const now = new Date();
  if (action === "pause") {
    if (workOrder.slaPausedAt) return fail(res, 409, "This work order is already paused.");
    const [updated] = await db.update(fibraWorkOrdersTable).set({
      status: "blocked",
      exceptionCode: code,
      exceptionNote: note,
      slaPausedAt: now,
    }).where(eq(fibraWorkOrdersTable.id, workOrder.id)).returning();
    res.json(updated);
    return;
  }
  if (!workOrder.slaPausedAt) return fail(res, 409, "This work order is not paused.");
  const pausedSeconds = Math.max(0, Math.floor((now.getTime() - workOrder.slaPausedAt.getTime()) / 1000));
  const deadline = workOrder.slaDeadlineAt ? new Date(workOrder.slaDeadlineAt.getTime() + pausedSeconds * 1000) : null;
  const [updated] = await db.update(fibraWorkOrdersTable).set({
    status: "assigned",
    slaDeadlineAt: deadline,
    slaPausedAt: null,
    slaPausedSeconds: workOrder.slaPausedSeconds + pausedSeconds,
  }).where(eq(fibraWorkOrdersTable.id, workOrder.id)).returning();
  res.json(updated);
});

router.post("/field/work-orders/:id/proofs", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  const body = record(req.body);
  const photoType = stringValue(body?.photoType, 32);
  const storageKey = stringValue(body?.storageKey, 255);
  const capturedAtInput = stringValue(body?.capturedAt, 50);
  const capturedAt = capturedAtInput ? new Date(capturedAtInput) : new Date();
  const opmDbmValue = body?.opmDbmValue == null ? null : numberValue(body.opmDbmValue, -60, 0);
  const allowedPhotoTypes = ["odp_patch", "opm_reading", "drop_cable", "ont"];
  if (!photoType || !allowedPhotoTypes.includes(photoType) || !storageKey || !/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(storageKey) || Number.isNaN(capturedAt.getTime()) || (body?.opmDbmValue != null && opmDbmValue === null) || (photoType === "opm_reading" && opmDbmValue === null)) {
    return fail(res, 400, "Provide a valid photo type, uploaded file key, and capture time.");
  }
  const stagingPath = join(uploadDirectory, `${storageKey}.json`);
  let stagedUpload: JsonRecord | null = null;
  try {
    stagedUpload = record(JSON.parse(await readFile(stagingPath, "utf8")));
  } catch {
    return fail(res, 404, "Upload this evidence from the assigned work order first.");
  }
  if (stagedUpload?.workOrderId !== req.params.id || stagedUpload.technicianUserId !== context.userId) {
    return fail(res, 403, "This uploaded image is not assigned to your work order.");
  }
  const [workOrder] = await db.select({
    workOrder: fibraWorkOrdersTable,
    reservation: fibraReservationsTable,
  }).from(fibraWorkOrdersTable)
    .innerJoin(fibraOrdersTable, eq(fibraWorkOrdersTable.orderId, fibraOrdersTable.id))
    .innerJoin(fibraReservationsTable, eq(fibraOrdersTable.reservationId, fibraReservationsTable.id))
    .where(and(eq(fibraWorkOrdersTable.id, req.params.id as string), eq(fibraWorkOrdersTable.technicianUserId, context.userId)))
    .limit(1);
  if (!workOrder) return fail(res, 404, "Assigned work order not found.");
  if (workOrder.workOrder.completedAt) return fail(res, 409, "This installation already has a complete evidence set.");
  const latitude = body?.latitude == null ? null : numberValue(body.latitude, -90, 90);
  const longitude = body?.longitude == null ? null : numberValue(body.longitude, -180, 180);
  if (latitude === null || longitude === null) return fail(res, 400, "Capture GPS coordinates with each installation evidence item.");
  if (
    workOrder.reservation.customerLatitude !== null
    && workOrder.reservation.customerLongitude !== null
    && haversineMeters(latitude, longitude, workOrder.reservation.customerLatitude, workOrder.reservation.customerLongitude) > 250
  ) return fail(res, 400, "The captured GPS location is more than 250 m from the service address.");
  if (photoType === "ont" && !stringValue(body?.ontSerial, 120)) return fail(res, 400, "Record the ONT serial for the ONT evidence.");
  const [proof, installationReady] = await db.transaction(async (tx) => {
    const result = await tx.insert(fibraInstallationProofsTable).values({
      workOrderId: workOrder.workOrder.id,
      technicianUserId: context.userId,
      photoType,
      storageKey,
      capturedLatitude: latitude,
      capturedLongitude: longitude,
      opmDbmValue,
      ontSerial: stringValue(body?.ontSerial, 120),
      capturedAt,
    }).returning();
    const proofs = await tx.select({ photoType: fibraInstallationProofsTable.photoType })
      .from(fibraInstallationProofsTable)
      .where(eq(fibraInstallationProofsTable.workOrderId, workOrder.workOrder.id));
    const requiredProofs = ["odp_patch", "opm_reading", "drop_cable", "ont"];
    const ready = requiredProofs.every((type) => proofs.some((item) => item.photoType === type));
    if (ready) {
      await tx.update(fibraOrdersTable).set({
        ontSerial: stringValue(body?.ontSerial, 120) ?? undefined,
        state: "INSTALLED_PENDING_QC",
        updatedAt: new Date(),
      }).where(eq(fibraOrdersTable.id, workOrder.workOrder.orderId));
      await tx.update(fibraWorkOrdersTable).set({ status: "completed", completedAt: new Date() }).where(eq(fibraWorkOrdersTable.id, workOrder.workOrder.id));
      await appendOrderEvent(tx, workOrder.workOrder.orderId, context.userId, null, "TECH_DISPATCHED", "INSTALLED_PENDING_QC", "Installation evidence submitted.");
    }
    return [result, ready] as const;
  });
  await unlink(stagingPath).catch(() => undefined);
  res.status(201).json({ ...proof, installationReady });
});

router.post("/orders/:id/handover", async (req, res): Promise<void> => {
  const context = await contextFor(req, res, "isp");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
  const body = record(req.body);
  const accepted = body?.accepted;
  const note = stringValue(body?.note, 500);
  if (typeof accepted !== "boolean") return fail(res, 400, "Choose whether to accept the installation evidence.");
  const [order] = await db.select({
    order: fibraOrdersTable,
    reservation: fibraReservationsTable,
  }).from(fibraOrdersTable)
    .innerJoin(fibraReservationsTable, eq(fibraOrdersTable.reservationId, fibraReservationsTable.id))
    .where(and(eq(fibraOrdersTable.id, req.params.id as string), eq(fibraReservationsTable.ispOrganizationId, context.workspace.id)))
    .limit(1);
  if (!order) return fail(res, 404, "Order not found in this ISP workspace.");
  if (order.order.state !== "INSTALLED_PENDING_QC") return fail(res, 409, "This order is not awaiting installation review.");
  if (!accepted) {
    await db.transaction(async (tx) => {
      await tx.update(fibraOrdersTable).set({ state: "TECH_DISPATCHED", updatedAt: new Date() }).where(eq(fibraOrdersTable.id, order.order.id));
      await tx.update(fibraWorkOrdersTable).set({ status: "rework", exceptionNote: note }).where(eq(fibraWorkOrdersTable.orderId, order.order.id));
      await appendOrderEvent(tx, order.order.id, context.userId, context.workspace.id, order.order.state, "TECH_DISPATCHED", note ?? "Rework requested.");
    });
    res.json({ id: order.order.id, state: "TECH_DISPATCHED", accepted: false });
    return;
  }
  const providerSettings = await db.select().from(fibraProviderSettingsTable)
    .where(eq(fibraProviderSettingsTable.organizationId, order.reservation.providerOrganizationId)).limit(1);
  const provisioningMode = providerSettings[0]?.provisioningMode ?? "MANUAL_NOC";
  const updated = await db.transaction(async (tx) => {
    await tx.update(fibraOrdersTable).set({ state: "PROVISIONING_VLAN", updatedAt: new Date() }).where(eq(fibraOrdersTable.id, order.order.id));
    await appendOrderEvent(tx, order.order.id, context.userId, context.workspace.id, order.order.state, "PROVISIONING_VLAN", note ?? "ISP approved installation evidence.");
    return { id: order.order.id, state: "PROVISIONING_VLAN", provisioningMode };
  });
  res.json(updated);
});

router.post("/orders/:id/provision", async (req, res): Promise<void> => {
  const context = await contextFor(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
  const body = record(req.body);
  const confirmed = body?.confirmed === true;
  const note = stringValue(body?.note, 500);
  const [order] = await db.select({ order: fibraOrdersTable, reservation: fibraReservationsTable })
    .from(fibraOrdersTable)
    .innerJoin(fibraReservationsTable, eq(fibraOrdersTable.reservationId, fibraReservationsTable.id))
    .where(and(eq(fibraOrdersTable.id, req.params.id as string), eq(fibraReservationsTable.providerOrganizationId, context.workspace.id)))
    .limit(1);
  if (!order) return fail(res, 404, "Order not found in this provider workspace.");
  if (order.order.state !== "PROVISIONING_VLAN") return fail(res, 409, "ISP approval is required before provisioning.");
  const [settings] = await db.select().from(fibraProviderSettingsTable)
    .where(eq(fibraProviderSettingsTable.organizationId, context.workspace.id)).limit(1);
  const mode = settings?.provisioningMode ?? "MANUAL_NOC";
  if (mode === "AUTO_API") return fail(res, 409, "No live OLT adapter is configured. Switch to manual NOC or configure a vendor driver first.");
  if (!confirmed) {
    res.json({ orderId: order.order.id, state: order.order.state, provisioningMode: "MANUAL_NOC", queued: true, message: "Manual NOC task queued. Confirm after the OLT change is complete." });
    return;
  }
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const billingStart = today;
  const billingEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  const dueDate = addDays(now, 7).toISOString().slice(0, 10);
  const paymentMode = settings?.paymentMode ?? "fibra_managed";
  const [platformAccount] = paymentMode === "fibra_managed"
    ? await db.select().from(fibraPlatformPaymentSettingsTable)
      .where(eq(fibraPlatformPaymentSettingsTable.id, "global")).limit(1)
    : [];
  if (paymentMode === "direct_to_provider" && (!settings?.bankName || !settings.bankAccountName || !settings.bankAccountNumber)) {
    return fail(res, 409, "Configure a complete provider bank account before activating direct-to-provider billing.");
  }
  const [port] = await db.select({ port: portsTable }).from(portsTable)
    .innerJoin(fibraReservationsTable, eq(portsTable.id, fibraReservationsTable.portId))
    .where(eq(fibraReservationsTable.id, order.reservation.id)).limit(1);
  if (!port) return fail(res, 404, "Reserved port is no longer available.");
  const result = await db.transaction(async (tx) => {
    const [wallet] = await tx.select().from(fibraWalletAccountsTable)
      .where(eq(fibraWalletAccountsTable.organizationId, order.reservation.ispOrganizationId)).for("update").limit(1);
    const firstMonth = proratedMonthAmount(order.reservation.monthlyPrice, now);
    if (!wallet || wallet.heldBalance < order.reservation.monthlyPrice || (paymentMode === "fibra_managed" && wallet.balance < firstMonth)) throw new Error("ESCROW_CHANGED");
    const [subscription] = await tx.insert(subscriptionsTable).values({
      ispOrganizationId: order.reservation.ispOrganizationId,
      providerOrganizationId: context.workspace.id,
      portId: order.reservation.portId,
      monthlyPrice: order.reservation.monthlyPrice,
      currency: order.reservation.currency,
      status: "active",
      startDate: billingStart,
      nextBillingDate: startOfNextMonth(now),
    }).returning();
    await tx.insert(invoicesTable).values({
      invoiceNumber: `FBR-${today.replaceAll("-", "")}-${randomUUID().slice(0, 6).toUpperCase()}`,
      subscriptionId: subscription.id,
      ispOrganizationId: order.reservation.ispOrganizationId,
      providerOrganizationId: context.workspace.id,
      serviceLabel: `Circuit ${order.order.circuitId}`,
      amount: firstMonth,
      currency: order.reservation.currency,
      billingStart,
      billingEnd,
      dueDate,
      status: paymentMode === "fibra_managed" ? "paid" : "unpaid",
      paymentMode,
      paymentBankName: paymentMode === "direct_to_provider" ? settings?.bankName : platformAccount?.bankName ?? null,
      paymentAccountName: paymentMode === "direct_to_provider" ? settings?.bankAccountName : platformAccount?.bankAccountName ?? null,
      paymentAccountNumber: paymentMode === "direct_to_provider" ? settings?.bankAccountNumber : platformAccount?.bankAccountNumber ?? null,
    });
    await tx.update(portsTable).set({ status: "subscribed" }).where(eq(portsTable.id, port.port.id));
    await tx.update(fibraReservationsTable).set({ status: "converted", convertedAt: now }).where(eq(fibraReservationsTable.id, order.reservation.id));
    await tx.update(fibraOrdersTable).set({ state: "HANDOVER_ACCEPTED", subscriptionId: subscription.id, activatedAt: now, updatedAt: now }).where(eq(fibraOrdersTable.id, order.order.id));
    const held = wallet.heldBalance - order.reservation.monthlyPrice;
    const balance = paymentMode === "fibra_managed" ? wallet.balance - firstMonth : wallet.balance;
    await tx.update(fibraWalletAccountsTable).set({ heldBalance: held, balance, updatedAt: now })
      .where(eq(fibraWalletAccountsTable.organizationId, wallet.organizationId));
    await tx.insert(fibraLedgerTransactionsTable).values({
      organizationId: wallet.organizationId,
      orderId: order.order.id,
      type: paymentMode === "fibra_managed" ? "ESCROW_CAPTURE" : "ESCROW_RELEASE",
      amount: paymentMode === "fibra_managed" ? -firstMonth : 0,
      balanceAfter: balance,
      heldBalanceAfter: held,
      reference: subscription.id,
      actorUserId: context.userId,
    });
    await appendOrderEvent(tx, order.order.id, context.userId, context.workspace.id, order.order.state, "HANDOVER_ACCEPTED", note ?? "Manual NOC provisioning confirmed.");
    return subscription;
  });
  res.json({ orderId: order.order.id, subscriptionId: result.id, state: "HANDOVER_ACCEPTED", activatedAt: now });
});

router.get("/tickets", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  const rows = await db.select().from(fibraTicketsTable)
    .where(or(
      eq(fibraTicketsTable.openedByOrganizationId, context.workspace.id),
      eq(fibraTicketsTable.providerOrganizationId, context.workspace.id),
    ))
    .orderBy(desc(fibraTicketsTable.createdAt));
  res.json(rows);
});

router.post("/tickets", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  const body = record(req.body);
  const orderId = stringValue(body?.orderId, 64);
  const title = stringValue(body?.title, 180);
  const description = stringValue(body?.description, 4000);
  const severity = stringValue(body?.severity, 2) ?? "P2";
  if (!orderId || !title || !description || !["P1", "P2", "P3"].includes(severity)) return fail(res, 400, "Provide a circuit, title, description, and P1/P2/P3 severity.");
  const key = context.workspace.kind === "provider" ? fibraReservationsTable.providerOrganizationId : fibraReservationsTable.ispOrganizationId;
  const [order] = await db.select({ orderId: fibraOrdersTable.id, providerId: fibraReservationsTable.providerOrganizationId, ispId: fibraReservationsTable.ispOrganizationId })
    .from(fibraOrdersTable)
    .innerJoin(fibraReservationsTable, eq(fibraOrdersTable.reservationId, fibraReservationsTable.id))
    .where(and(eq(fibraOrdersTable.id, orderId), eq(key, context.workspace.id)))
    .limit(1);
  if (!order) return fail(res, 404, "Active circuit not found in this workspace.");
  const hours = severity === "P1" ? 4 : severity === "P2" ? 12 : 48;
  const [ticket] = await db.insert(fibraTicketsTable).values({
    ticketNumber: `FBR-T-${randomUUID().slice(0, 8).toUpperCase()}`,
    orderId,
    openedByOrganizationId: context.workspace.id,
    providerOrganizationId: order.providerId,
    severity,
    title,
    description,
    slaDeadlineAt: new Date(Date.now() + hours * 60 * 60 * 1000),
  }).returning();
  res.status(201).json(ticket);
});

router.get("/wallet", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  const account = await ensureWallet(context.workspace.id);
  const [entries, topUps, platformAccount] = await Promise.all([
    db.select().from(fibraLedgerTransactionsTable)
      .where(eq(fibraLedgerTransactionsTable.organizationId, context.workspace.id))
      .orderBy(desc(fibraLedgerTransactionsTable.createdAt)).limit(100),
    db.select().from(fibraWalletTopupsTable)
      .where(eq(fibraWalletTopupsTable.organizationId, context.workspace.id))
      .orderBy(desc(fibraWalletTopupsTable.submittedAt)).limit(100),
    db.select().from(fibraPlatformPaymentSettingsTable)
      .where(eq(fibraPlatformPaymentSettingsTable.id, "global")).limit(1),
  ]);
  const instructions = platformAccount[0]?.bankName && platformAccount[0]?.bankAccountName && platformAccount[0]?.bankAccountNumber
    ? { bankName: platformAccount[0].bankName, accountName: platformAccount[0].bankAccountName, accountNumber: platformAccount[0].bankAccountNumber }
    : null;
  res.json({
    ...account,
    availableBalance: account.balance - account.heldBalance,
    entries,
    topUps,
    paymentInstructions: instructions,
  });
});

router.post("/wallet/topups", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
  const body = CreateWalletTopupBody.safeParse(req.body);
  if (!body.success) return fail(res, 400, body.error.message);
  const values = record(body.data);
  const amount = numberValue(values?.amount, 1, 1_000_000_000);
  const bankReference = stringValue(values?.bankReference, 180);
  if (amount === null || !bankReference || bankReference.length < 3) {
    return fail(res, 400, "Enter a positive IDR amount and a bank reference of at least 3 characters.");
  }
  const [existing] = await db.select({ id: fibraWalletTopupsTable.id }).from(fibraWalletTopupsTable)
    .where(and(
      eq(fibraWalletTopupsTable.organizationId, context.workspace.id),
      eq(fibraWalletTopupsTable.bankReference, bankReference),
    )).limit(1);
  if (existing) return fail(res, 409, "This bank reference was already submitted for this workspace.");
  await ensureWallet(context.workspace.id);
  const [topUp] = await db.insert(fibraWalletTopupsTable).values({
    organizationId: context.workspace.id,
    amount,
    bankReference,
    submittedByUserId: context.userId,
  }).returning();
  res.status(201).json(CreateWalletTopupResponse.parse(topUp));
});

router.get("/workspace/referrals", async (req, res): Promise<void> => {
  const context = await contextFor(req, res);
  if (!context) return;
  await db.insert(fibraReferralCodesTable).values({
    organizationId: context.workspace.id,
    code: randomUUID().replaceAll("-", "").slice(0, 14).toUpperCase(),
  }).onConflictDoNothing();
  const [code] = await db.select().from(fibraReferralCodesTable)
    .where(eq(fibraReferralCodesTable.organizationId, context.workspace.id)).limit(1);
  const referrals = await db.select({
    referral: fibraReferralsTable,
    referredWorkspaceName: organizationsTable.name,
    referredWorkspaceKind: organizationsTable.kind,
  }).from(fibraReferralsTable)
    .innerJoin(organizationsTable, eq(fibraReferralsTable.referredOrganizationId, organizationsTable.id))
    .where(eq(fibraReferralsTable.referrerOrganizationId, context.workspace.id))
    .orderBy(desc(fibraReferralsTable.createdAt));
  res.json({
    code: code?.code ?? null,
    referrals: referrals.map(({ referral, referredWorkspaceName, referredWorkspaceKind }) => ({
      ...referral,
      referredWorkspaceName,
      referredWorkspaceKind,
    })),
  });
});

router.get("/provider/settings", async (req, res): Promise<void> => {
  const context = await contextFor(req, res, "provider");
  if (!context) return;
  await db.insert(fibraProviderSettingsTable).values({ organizationId: context.workspace.id }).onConflictDoNothing();
  const [settings] = await db.select().from(fibraProviderSettingsTable)
    .where(eq(fibraProviderSettingsTable.organizationId, context.workspace.id)).limit(1);
  res.json(settings);
});

router.put("/provider/settings", async (req, res): Promise<void> => {
  const context = await contextFor(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
  const body = record(req.body);
  const maxDropMeters = numberValue(body?.maxDropMeters, 1, 5000);
  const reservationTtlHours = numberValue(body?.reservationTtlHours, 1, 168);
  const capacityBuffer = numberValue(body?.capacityBuffer, 0, 32);
  const platformCommissionBps = numberValue(body?.platformCommissionBps, 0, 5000);
  const provisioningMode = stringValue(body?.provisioningMode, 20);
  const oltVendor = body?.oltVendor == null ? null : stringValue(body.oltVendor, 32);
  const [currentSettings] = await db.select().from(fibraProviderSettingsTable)
    .where(eq(fibraProviderSettingsTable.organizationId, context.workspace.id)).limit(1);
  const paymentMode = stringValue(body?.paymentMode, 30) ?? currentSettings?.paymentMode ?? "fibra_managed";
  const bankName = body?.bankName == null ? null : stringValue(body.bankName, 120);
  const bankAccountName = body?.bankAccountName == null ? null : stringValue(body.bankAccountName, 120);
  const bankAccountNumber = body?.bankAccountNumber == null ? null : stringValue(body.bankAccountNumber, 80);
  if (maxDropMeters === null || reservationTtlHours === null || capacityBuffer === null || platformCommissionBps === null || !["MANUAL_NOC", "AUTO_API"].includes(provisioningMode ?? "")) {
    return fail(res, 400, "Check the provider distance, reservation, capacity, commission, and provisioning values.");
  }
  if (!["fibra_managed", "direct_to_provider"].includes(paymentMode)) {
    return fail(res, 400, "Choose Fibra-managed or direct-to-provider bank transfers.");
  }
  const anyBankDetail = Boolean(bankName || bankAccountName || bankAccountNumber);
  if (anyBankDetail && (!bankName || !bankAccountName || !bankAccountNumber)) {
    return fail(res, 400, "Enter all provider bank details or clear them all.");
  }
  if (paymentMode === "direct_to_provider" && (!bankName || !bankAccountName || !bankAccountNumber)) {
    return fail(res, 400, "Add a provider bank account before enabling direct payment.");
  }
  const validProvisioningMode = provisioningMode as "MANUAL_NOC" | "AUTO_API";
  if (oltVendor !== null && !["HUAWEI", "ZTE", "FIBERHOME", "NOKIA"].includes(oltVendor)) return fail(res, 400, "Choose a supported OLT vendor.");
  const [settings] = await db.insert(fibraProviderSettingsTable).values({
    organizationId: context.workspace.id,
    maxDropMeters,
    reservationTtlHours,
    capacityBuffer,
    platformCommissionBps,
    paymentMode,
    bankName,
    bankAccountName,
    bankAccountNumber,
    provisioningMode: validProvisioningMode,
    oltVendor,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: fibraProviderSettingsTable.organizationId,
    set: { maxDropMeters, reservationTtlHours, capacityBuffer, platformCommissionBps, paymentMode, bankName, bankAccountName, bankAccountNumber, provisioningMode: validProvisioningMode, oltVendor, updatedAt: new Date() },
  }).returning();
  res.json(settings);
});

router.get("/provider/settlements", async (req, res): Promise<void> => {
  const context = await contextFor(req, res, "provider");
  if (!context) return;
  const settlements = await db.select().from(fibraSettlementsTable)
    .where(eq(fibraSettlementsTable.providerOrganizationId, context.workspace.id))
    .orderBy(desc(fibraSettlementsTable.createdAt));
  if (!settlements.length) {
    res.json([]);
    return;
  }
  const periodStart = settlements.reduce(
    (start, settlement) => settlement.periodStart < start ? settlement.periodStart : start,
    settlements[0]!.periodStart,
  );
  const periodEnd = settlements.reduce(
    (end, settlement) => settlement.periodEnd > end ? settlement.periodEnd : end,
    settlements[0]!.periodEnd,
  );
  const paidInvoices = await db.select({
    id: invoicesTable.id,
    providerOrganizationId: invoicesTable.providerOrganizationId,
    invoiceNumber: invoicesTable.invoiceNumber,
    ispName: organizationsTable.name,
    serviceLabel: invoicesTable.serviceLabel,
    amount: invoicesTable.amount,
    currency: invoicesTable.currency,
    billingStart: invoicesTable.billingStart,
    billingEnd: invoicesTable.billingEnd,
    dueDate: invoicesTable.dueDate,
    status: invoicesTable.status,
    paymentMode: invoicesTable.paymentMode,
  }).from(invoicesTable)
    .innerJoin(organizationsTable, eq(invoicesTable.ispOrganizationId, organizationsTable.id))
    .where(and(
      eq(invoicesTable.providerOrganizationId, context.workspace.id),
      eq(invoicesTable.status, "paid"),
      eq(invoicesTable.paymentMode, "fibra_managed"),
      gte(invoicesTable.billingStart, periodStart),
      lte(invoicesTable.billingStart, periodEnd),
    ));
  const invoicesBySettlement = groupProviderSettlementInvoices(settlements, paidInvoices);
  const invoiceIds = paidInvoices.map((invoice) => invoice.id);
  const refundRows = invoiceIds.length
    ? await db.select({
      invoiceId: fibraInvoicePaymentClaimsTable.invoiceId,
      amount: fibraInvoicePaymentRefundsTable.amount,
    }).from(fibraInvoicePaymentRefundsTable)
      .innerJoin(
        fibraInvoicePaymentClaimsTable,
        eq(fibraInvoicePaymentRefundsTable.claimId, fibraInvoicePaymentClaimsTable.id),
      )
      .where(and(
        inArray(fibraInvoicePaymentClaimsTable.invoiceId, invoiceIds),
        eq(fibraInvoicePaymentClaimsTable.status, "confirmed"),
        eq(fibraInvoicePaymentClaimsTable.paymentMode, "fibra_managed"),
      ))
    : [];
  const refundsByInvoice = new Map<string, number>();
  for (const refund of refundRows) {
    refundsByInvoice.set(refund.invoiceId, (refundsByInvoice.get(refund.invoiceId) ?? 0) + refund.amount);
  }
  const response = settlements.map((settlement) => ({
    ...settlement,
    invoices: (invoicesBySettlement.get(settlement.id) ?? []).map(({
      id,
      invoiceNumber,
      ispName,
      serviceLabel,
      amount,
      currency,
      billingStart,
      billingEnd,
      dueDate,
      status,
    }) => {
      const refundAmount = refundsByInvoice.get(id) ?? 0;
      return ({
      id,
      invoiceNumber,
      ispName,
      serviceLabel,
      amount: Math.max(0, amount - refundAmount),
      originalAmount: amount,
      refundAmount,
      currency,
      billingStart,
      billingEnd,
      dueDate,
      status,
      });
    }),
  }));
  ListProviderSettlementsResponse.parse(response);
  res.json(response);
});

router.get("/provider/fee-receivables", async (req, res): Promise<void> => {
  const context = await contextFor(req, res, "provider");
  if (!context) return;
  const receivables = await db.select({
    receivable: fibraProviderFeeReceivablesTable,
    invoiceNumber: invoicesTable.invoiceNumber,
  }).from(fibraProviderFeeReceivablesTable)
    .innerJoin(invoicesTable, eq(fibraProviderFeeReceivablesTable.invoiceId, invoicesTable.id))
    .where(eq(fibraProviderFeeReceivablesTable.providerOrganizationId, context.workspace.id))
    .orderBy(desc(fibraProviderFeeReceivablesTable.createdAt));
  const receivableIds = receivables.map(({ receivable }) => receivable.id);
  const claims = receivableIds.length
    ? await db.select().from(fibraProviderFeePaymentClaimsTable)
      .where(inArray(fibraProviderFeePaymentClaimsTable.receivableId, receivableIds))
      .orderBy(desc(fibraProviderFeePaymentClaimsTable.submittedAt))
    : [];
  const disputes = receivableIds.length
    ? await db.select().from(fibraProviderFeeDisputesTable)
      .where(inArray(fibraProviderFeeDisputesTable.receivableId, receivableIds))
      .orderBy(desc(fibraProviderFeeDisputesTable.submittedAt))
    : [];
  const [platformAccount] = await db.select().from(fibraPlatformPaymentSettingsTable)
    .where(eq(fibraPlatformPaymentSettingsTable.id, "global")).limit(1);
  const paymentInstructions = platformAccount?.bankName && platformAccount.bankAccountName && platformAccount.bankAccountNumber
    ? {
      bankName: platformAccount.bankName,
      accountName: platformAccount.bankAccountName,
      accountNumber: platformAccount.bankAccountNumber,
    }
    : null;
  res.json(receivables.map(({ receivable, invoiceNumber }) => ({
    ...receivable,
    invoiceNumber,
    paymentInstructions,
    payments: claims.filter((claim) => claim.receivableId === receivable.id),
    disputes: disputes.filter((dispute) => dispute.receivableId === receivable.id),
  })));
});

router.post("/provider/fee-receivables/:id/disputes", async (req, res): Promise<void> => {
  const params = SubmitProviderFeeDisputeParams.safeParse(req.params);
  const body = SubmitProviderFeeDisputeBody.safeParse(req.body);
  if (!params.success) return fail(res, 400, params.error.message);
  if (!body.success) return fail(res, 400, body.error.message);
  const context = await contextFor(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;

  const result = await db.transaction(async (tx) => {
    const [receivable] = await tx.select().from(fibraProviderFeeReceivablesTable)
      .where(eq(fibraProviderFeeReceivablesTable.id, params.data.id))
      .for("update").limit(1);
    if (!receivable || receivable.providerOrganizationId !== context.workspace.id) {
      return { error: "not_found" as const };
    }
    if (!canSubmitProviderFeeDispute(receivable.status)) return { error: "conflict" as const };
    const [dispute] = await tx.insert(fibraProviderFeeDisputesTable).values({
      receivableId: receivable.id,
      reason: body.data.reason.trim(),
      submittedByUserId: context.userId,
    }).returning();
    if (!dispute) return { error: "conflict" as const };
    await tx.update(fibraProviderFeeReceivablesTable)
      .set({ status: "disputed" })
      .where(eq(fibraProviderFeeReceivablesTable.id, receivable.id));
    return { dispute };
  });
  if ("error" in result) {
    if (result.error === "not_found") return fail(res, 404, "Provider fee receivable not found.");
    return fail(res, 409, "This fee is no longer available for a dispute.");
  }
  res.status(201).json(SubmitProviderFeeDisputeResponse.parse(result.dispute));
});

router.post("/provider/fee-receivables/:id/payments", async (req, res): Promise<void> => {
  const params = SubmitProviderFeePaymentParams.safeParse(req.params);
  const body = SubmitProviderFeePaymentBody.safeParse(req.body);
  if (!params.success) return fail(res, 400, params.error.message);
  if (!body.success) return fail(res, 400, body.error.message);
  const context = await contextFor(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;

  const result = await db.transaction(async (tx) => {
    const [receivable] = await tx.select().from(fibraProviderFeeReceivablesTable)
      .where(eq(fibraProviderFeeReceivablesTable.id, params.data.id))
      .for("update").limit(1);
    if (!receivable || receivable.providerOrganizationId !== context.workspace.id) {
      return { error: "not_found" as const };
    }
    if (!canSubmitProviderFeePayment(receivable.status)) return { error: "conflict" as const };
    const [claim] = await tx.insert(fibraProviderFeePaymentClaimsTable).values({
      receivableId: receivable.id,
      amount: receivable.feeAmount,
      currency: receivable.currency,
      bankReference: body.data.bankReference.trim(),
      submittedByUserId: context.userId,
    }).returning();
    if (!claim) return { error: "conflict" as const };
    await tx.update(fibraProviderFeeReceivablesTable)
      .set({ status: "payment_pending" })
      .where(eq(fibraProviderFeeReceivablesTable.id, receivable.id));
    return { claim };
  });
  if ("error" in result) {
    if (result.error === "not_found") return fail(res, 404, "Provider fee receivable not found.");
    return fail(res, 409, "This fee is no longer awaiting a payment reference.");
  }
  res.status(201).json(SubmitProviderFeePaymentResponse.parse(result.claim));
});

router.post("/provider/fee-receivables/:id/wallet-payment", async (req, res): Promise<void> => {
  const params = PayProviderFeeWithWalletParams.safeParse(req.params);
  if (!params.success) return fail(res, 400, params.error.message);
  const context = await contextFor(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
  const paidAt = new Date();
  const result = await db.transaction(async (tx) => {
    const [receivable] = await tx.select().from(fibraProviderFeeReceivablesTable)
      .where(eq(fibraProviderFeeReceivablesTable.id, params.data.id))
      .for("update").limit(1);
    if (!receivable || receivable.providerOrganizationId !== context.workspace.id) return { error: "not_found" as const };
    if (receivable.status !== "outstanding") return { error: "conflict" as const };
    await tx.insert(fibraWalletAccountsTable).values({ organizationId: context.workspace.id }).onConflictDoNothing();
    const [wallet] = await tx.select().from(fibraWalletAccountsTable)
      .where(eq(fibraWalletAccountsTable.organizationId, context.workspace.id))
      .for("update").limit(1);
    const balance = wallet
      ? availableWalletBalanceAfterCharge(wallet.balance, wallet.heldBalance, receivable.feeAmount)
      : null;
    if (balance === null) return { error: "insufficient_funds" as const };
    const [updated] = await tx.update(fibraProviderFeeReceivablesTable)
      .set({ status: "paid", paidAt })
      .where(and(
        eq(fibraProviderFeeReceivablesTable.id, receivable.id),
        eq(fibraProviderFeeReceivablesTable.status, "outstanding"),
      )).returning();
    if (!updated) return { error: "conflict" as const };
    await tx.update(fibraWalletAccountsTable).set({ balance, updatedAt: paidAt })
      .where(eq(fibraWalletAccountsTable.organizationId, context.workspace.id));
    const [entry] = await tx.insert(fibraLedgerTransactionsTable).values({
      organizationId: context.workspace.id,
      type: "PROVIDER_FEE_WALLET_DEBIT",
      amount: -receivable.feeAmount,
      balanceAfter: balance,
      heldBalanceAfter: wallet.heldBalance,
      reference: `Fibra provider fee · ${receivable.id}`,
      actorUserId: context.userId,
      idempotencyKey: `provider-fee-wallet-payment:${receivable.id}`,
    }).returning();
    await awardReferralOnFirstPayment(
      tx,
      context.workspace.id,
      context.userId,
      `Provider fee ${receivable.id} paid using wallet credit`,
      paidAt,
    );
    return { receivable: updated, ledgerEntry: entry };
  });
  if ("error" in result) {
    if (result.error === "not_found") return fail(res, 404, "Provider fee receivable not found.");
    if (result.error === "insufficient_funds") return fail(res, 409, "Available wallet credit is too low to pay this Fibra fee.");
    return fail(res, 409, "This provider fee is no longer outstanding.");
  }
  res.json(PayProviderFeeWithWalletResponse.parse(result));
});

router.post("/invoice-payments/:id/review", async (req, res): Promise<void> => {
  const userId = getAuth(req).userId;
  if (!userId) return fail(res, 401, "Sign in to continue.");
  const params = ReviewInvoicePaymentParams.safeParse(req.params);
  const body = ReviewInvoicePaymentBody.safeParse(req.body);
  if (!params.success) return fail(res, 400, params.error.message);
  if (!body.success) return fail(res, 400, body.error.message);

  const [initialClaim] = await db.select().from(fibraInvoicePaymentClaimsTable)
    .where(eq(fibraInvoicePaymentClaimsTable.id, params.data.id)).limit(1);
  if (!initialClaim) return fail(res, 404, "Bank transfer claim not found.");
  const [initialInvoice] = await db.select().from(invoicesTable)
    .where(eq(invoicesTable.id, initialClaim.invoiceId)).limit(1);
  if (!initialInvoice) return fail(res, 404, "Invoice not found.");

  if (initialClaim.paymentMode === "fibra_managed") {
    if (!await isPlatformSuperadmin(userId)) return fail(res, 403, "Fibra platform superadmin access is required to review this transfer.");
  } else {
    const context = await contextFor(req, res, "provider");
    if (!context) return;
    if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
    if (context.workspace.id !== initialInvoice.providerOrganizationId) {
      return fail(res, 403, "Only the receiving provider workspace can review this transfer.");
    }
  }

  const reviewedAt = new Date();
  const reviewResult = await db.transaction(async (tx) => {
    const [claim] = await tx.select().from(fibraInvoicePaymentClaimsTable)
      .where(eq(fibraInvoicePaymentClaimsTable.id, params.data.id))
      .for("update").limit(1);
    if (!claim || !canReviewInvoicePaymentClaim(claim.status)) {
      return { conflict: true, claim: null };
    }
    const [invoice] = await tx.select().from(invoicesTable)
      .where(eq(invoicesTable.id, claim.invoiceId))
      .for("update").limit(1);
    const nextInvoiceStatus = invoice
      ? invoiceStatusAfterPaymentReview(
        invoice.status,
        invoice.paymentMode,
        claim.paymentMode,
        body.data.decision,
      )
      : null;
    if (!invoice || nextInvoiceStatus === null) {
      return { conflict: true, claim: null };
    }
    const [updated] = await tx.update(fibraInvoicePaymentClaimsTable).set({
      status: body.data.decision,
      reviewedByUserId: userId,
      reviewedAt,
      reviewNote: body.data.note?.trim() || null,
    }).where(eq(fibraInvoicePaymentClaimsTable.id, claim.id)).returning();
    if (!updated) return { conflict: true, claim: null, notification: null };
    const [insertedNotification] = await tx.insert(fibraInvoicePaymentNotificationsTable).values({
      claimId: claim.id,
    }).onConflictDoNothing().returning();
    const [notification] = insertedNotification
      ? [insertedNotification]
      : await tx.select().from(fibraInvoicePaymentNotificationsTable)
        .where(eq(fibraInvoicePaymentNotificationsTable.claimId, claim.id))
        .limit(1);
    if (!notification) throw new Error("Transfer review email could not be queued.");
    if (nextInvoiceStatus !== invoice.status) {
      await tx.update(invoicesTable).set({ status: nextInvoiceStatus }).where(eq(invoicesTable.id, invoice.id));
      if (nextInvoiceStatus === "paid") {
        await awardReferralOnFirstPayment(
          tx,
          claim.payerOrganizationId,
          userId,
          `Invoice ${invoice.invoiceNumber} paid · ${claim.bankReference}`,
          reviewedAt,
        );
      }
      if (nextInvoiceStatus === "paid" && invoice.paymentMode === "direct_to_provider") {
        const [settings] = await tx.select({ platformCommissionBps: fibraProviderSettingsTable.platformCommissionBps })
          .from(fibraProviderSettingsTable)
          .where(eq(fibraProviderSettingsTable.organizationId, invoice.providerOrganizationId))
          .limit(1);
        const commissionBps = settings?.platformCommissionBps ?? 0;
        const receivable = createProviderFeeReceivable(invoice, commissionBps);
        if (receivable) {
          await tx.insert(fibraProviderFeeReceivablesTable).values(receivable).onConflictDoNothing();
        }
      }
    }
    return { conflict: false, claim: updated, notification };
  });
  if (reviewResult.conflict || !reviewResult.claim) {
    return fail(res, 409, "This transfer has already been reviewed or its invoice changed.");
  }
  res.json(ReviewInvoicePaymentResponse.parse({
    ...reviewResult.claim,
    notification: reviewResult.notification,
  }));
});

router.post("/invoice-payments/:id/refunds", async (req, res): Promise<void> => {
  const userId = getAuth(req).userId;
  if (!userId) return fail(res, 401, "Sign in to continue.");
  if (!await isPlatformSuperadmin(userId)) {
    return fail(res, 403, "Fibra platform superadmin access is required to record invoice refunds.");
  }
  const params = RecordInvoicePaymentRefundParams.safeParse(req.params);
  const body = RecordInvoicePaymentRefundBody.safeParse(req.body);
  if (!params.success) return fail(res, 400, params.error.message);
  if (!body.success) return fail(res, 400, body.error.message);

  const amount = Math.round(body.data.amount * 100) / 100;
  const bankReference = body.data.bankReference.trim();
  const note = body.data.note.trim();
  if (bankReference.length < 3 || bankReference.length > 180 || note.length < 3 || note.length > 1000) {
    return fail(res, 400, "Enter a bank reference and note with at least 3 non-space characters.");
  }
  const result = await db.transaction(async (tx) => {
    const [claim] = await tx.select().from(fibraInvoicePaymentClaimsTable)
      .where(eq(fibraInvoicePaymentClaimsTable.id, params.data.id))
      .for("update").limit(1);
    if (!claim) return { error: "not_found" as const };
    const [invoice] = await tx.select().from(invoicesTable)
      .where(eq(invoicesTable.id, claim.invoiceId))
      .for("update").limit(1);
    if (!invoice) return { error: "not_found" as const };
    if (claim.status !== "confirmed" || invoice.status !== "paid" || claim.paymentMode !== "fibra_managed") {
      return { error: "not_refundable" as const };
    }
    const priorRefunds = await tx.select({
      amount: sql<number>`coalesce(sum(${fibraInvoicePaymentRefundsTable.amount}), 0)::numeric`,
    }).from(fibraInvoicePaymentRefundsTable)
      .where(eq(fibraInvoicePaymentRefundsTable.claimId, claim.id));
    const refundedAmount = Number(priorRefunds[0]?.amount ?? 0);
    if (amount > Math.round((claim.amount - refundedAmount) * 100) / 100) {
      return { error: "amount_exceeds_remaining" as const };
    }
    const [refund] = await tx.insert(fibraInvoicePaymentRefundsTable).values({
      claimId: claim.id,
      amount,
      currency: claim.currency,
      bankReference,
      note,
      recordedByUserId: userId,
    }).returning();
    if (!refund) throw new Error("Verified invoice refund could not be recorded.");

    const [settlement] = await tx.select().from(fibraSettlementsTable)
      .where(and(
        eq(fibraSettlementsTable.providerOrganizationId, invoice.providerOrganizationId),
        lte(fibraSettlementsTable.periodStart, invoice.billingStart),
        gte(fibraSettlementsTable.periodEnd, invoice.billingStart),
      ))
      .for("update").limit(1);
    if (settlement) {
      const priorGross = Number(settlement.grossAmount);
      const nextGross = Math.round(Math.max(0, priorGross - amount) * 100) / 100;
      const feeRate = priorGross > 0
        ? Number(settlement.platformFee) / priorGross
        : 0;
      const nextPlatformFee = Math.round(nextGross * feeRate * 100) / 100;
      await tx.update(fibraSettlementsTable).set({
        grossAmount: nextGross,
        platformFee: nextPlatformFee,
        netAmount: Math.max(0, nextGross - nextPlatformFee - settlement.slaPenalty),
      }).where(eq(fibraSettlementsTable.id, settlement.id));
    }
    return { refund };
  });

  if ("error" in result) {
    if (result.error === "not_found") return fail(res, 404, "Bank transfer claim or invoice not found.");
    if (result.error === "not_refundable") return fail(res, 409, "Only confirmed Fibra-managed payments for paid invoices can be refunded.");
    return fail(res, 409, "The refund amount exceeds the unrefunded payment balance.");
  }
  res.status(201).json(RecordInvoicePaymentRefundResponse.parse(result.refund));
});

router.post("/invoice-payments/:id/notification/retry", async (req, res): Promise<void> => {
  const userId = getAuth(req).userId;
  if (!userId) return fail(res, 401, "Sign in to continue.");
  const params = ReviewInvoicePaymentParams.safeParse(req.params);
  if (!params.success) return fail(res, 400, params.error.message);

  const [claim] = await db.select().from(fibraInvoicePaymentClaimsTable)
    .where(eq(fibraInvoicePaymentClaimsTable.id, params.data.id)).limit(1);
  if (!claim) return fail(res, 404, "Bank transfer claim not found.");
  const [invoice] = await db.select().from(invoicesTable)
    .where(eq(invoicesTable.id, claim.invoiceId)).limit(1);
  if (!invoice) return fail(res, 404, "Invoice not found.");
  if (claim.paymentMode === "fibra_managed") {
    if (!await isPlatformSuperadmin(userId)) return fail(res, 403, "Fibra platform superadmin access is required to retry this email.");
  } else {
    const context = await contextFor(req, res, "provider");
    if (!context) return;
    if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
    if (context.workspace.id !== invoice.providerOrganizationId) {
      return fail(res, 403, "Only the receiving provider workspace can retry this email.");
    }
  }
  if (claim.status === "pending") return fail(res, 409, "Review this transfer before retrying its email.");

  const [failedNotification] = await db.select().from(fibraInvoicePaymentNotificationsTable)
    .where(and(
      eq(fibraInvoicePaymentNotificationsTable.claimId, claim.id),
      eq(fibraInvoicePaymentNotificationsTable.status, "failed"),
    ))
    .limit(1);
  if (!failedNotification
    || !canRetryInvoicePaymentNotification(claim.status, failedNotification.status)) {
    return fail(res, 409, "Only a failed email can be retried.");
  }

  const [notification] = await db.update(fibraInvoicePaymentNotificationsTable).set({
    ...invoicePaymentNotificationRetryReset(),
    retryLimitAlertOpen: failedNotification.retryLimitAlertOpen
      || (failedNotification.attemptCount >= 5 && failedNotification.nextAttemptAt === null),
  }).where(and(
    eq(fibraInvoicePaymentNotificationsTable.id, failedNotification.id),
    eq(fibraInvoicePaymentNotificationsTable.status, "failed"),
  )).returning();
  if (!notification) return fail(res, 409, "Only a failed email can be retried.");
  res.json(RetryInvoicePaymentNotificationResponse.parse(notification));
});

router.get("/invoice-payments/:id/notification/attempts", async (req, res): Promise<void> => {
  const userId = getAuth(req).userId;
  if (!userId) return fail(res, 401, "Sign in to continue.");
  const params = ListInvoicePaymentNotificationAttemptsParams.safeParse(req.params);
  if (!params.success) return fail(res, 400, params.error.message);

  const [claim] = await db.select().from(fibraInvoicePaymentClaimsTable)
    .where(eq(fibraInvoicePaymentClaimsTable.id, params.data.id)).limit(1);
  if (!claim) return fail(res, 404, "Bank transfer claim not found.");
  const [invoice] = await db.select().from(invoicesTable)
    .where(eq(invoicesTable.id, claim.invoiceId)).limit(1);
  if (!invoice) return fail(res, 404, "Invoice not found.");

  const platformAdmin = await isPlatformSuperadmin(userId);
  if (claim.paymentMode === "fibra_managed") {
    if (!platformAdmin) return fail(res, 403, "Fibra platform superadmin access is required to inspect this email.");
  } else if (!platformAdmin) {
    const context = await contextFor(req, res, "provider");
    if (!context) return;
    if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin"])) return;
    if (context.workspace.id !== invoice.providerOrganizationId) {
      return fail(res, 403, "Only the receiving provider workspace can inspect this email.");
    }
  }

  const attempts = await db.select({
    id: fibraInvoicePaymentNotificationAttemptsTable.id,
    attemptNumber: fibraInvoicePaymentNotificationAttemptsTable.attemptNumber,
    outcome: fibraInvoicePaymentNotificationAttemptsTable.outcome,
    attemptedAt: fibraInvoicePaymentNotificationAttemptsTable.attemptedAt,
    completedAt: fibraInvoicePaymentNotificationAttemptsTable.completedAt,
    errorCode: fibraInvoicePaymentNotificationAttemptsTable.errorCode,
  }).from(fibraInvoicePaymentNotificationAttemptsTable)
    .innerJoin(
      fibraInvoicePaymentNotificationsTable,
      eq(fibraInvoicePaymentNotificationAttemptsTable.notificationId, fibraInvoicePaymentNotificationsTable.id),
    )
    .where(eq(fibraInvoicePaymentNotificationsTable.claimId, claim.id))
    .orderBy(fibraInvoicePaymentNotificationAttemptsTable.attemptNumber);
  res.json(ListInvoicePaymentNotificationAttemptsResponse.parse(attempts));
});

export default router;
