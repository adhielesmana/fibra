import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  demarcationsTable,
  fibraBusinessProfilesTable,
  fibraInvoicePaymentClaimsTable,
  fibraNotificationsTable,
  fibraProviderSettingsTable,
  fibraSettlementsTable,
  membershipsTable,
  odpsTable,
  organizationsTable,
  portsTable,
  usersTable,
} from "@workspace/db";
import { sessionUser } from "../lib/auth";
import { getWorkspaceForUser } from "../lib/fibra-data";

const router: IRouter = Router();

function fail(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

async function currentWorkspace(req: Request, res: Response, requiredKind?: "provider" | "isp") {
  const user = sessionUser(res);
  if (!user) {
    fail(res, 401, "Sign in to continue.");
    return null;
  }
  const workspace = await getWorkspaceForUser(user.id);
  if (!workspace) {
    fail(res, 403, "Create a Fibra workspace before continuing.");
    return null;
  }
  if (requiredKind && workspace.kind !== requiredKind) {
    fail(res, 403, `This action requires a ${requiredKind} workspace.`);
    return null;
  }
  return { user, workspace };
}

function requireRole(role: string, res: Response, allowed: string[]): boolean {
  if (allowed.includes(role)) return true;
  fail(res, 403, "Only workspace owners or admins can change these settings.");
  return false;
}

function numberValue(value: unknown, min: number, max: number): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function stringValue(value: unknown, maxLength = 200): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function kybApproved(organizationId: string): Promise<boolean> {
  const [profile] = await db
    .select({ status: fibraBusinessProfilesTable.kybStatus })
    .from(fibraBusinessProfilesTable)
    .where(eq(fibraBusinessProfilesTable.organizationId, organizationId))
    .limit(1);
  return profile?.status === "approved";
}

function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

type CoverageListing = {
  odpId: string;
  name: string;
  code: string;
  city: string;
  providerName: string;
  latitude: number;
  longitude: number;
  availablePorts: number;
};

async function loadCoverageListings(): Promise<CoverageListing[]> {
  const odpRows = await db
    .select({
      odpId: odpsTable.id,
      name: odpsTable.name,
      code: odpsTable.code,
      city: odpsTable.city,
      latitude: odpsTable.latitude,
      longitude: odpsTable.longitude,
      providerName: organizationsTable.name,
    })
    .from(odpsTable)
    .innerJoin(organizationsTable, eq(odpsTable.providerOrganizationId, organizationsTable.id));
  const counts = await db
    .select({ odpId: portsTable.odpId, n: sql<number>`count(*)::int` })
    .from(portsTable)
    .where(eq(portsTable.status, "IDLE"))
    .groupBy(portsTable.odpId);
  const available = new Map(counts.map((c) => [c.odpId, Number(c.n)]));
  return odpRows
    .filter((r): r is typeof r & { latitude: number; longitude: number } => r.latitude != null && r.longitude != null)
    .map((r) => ({
      odpId: r.odpId,
      name: r.name,
      code: r.code,
      city: r.city,
      providerName: r.providerName,
      latitude: r.latitude,
      longitude: r.longitude,
      availablePorts: available.get(r.odpId) ?? 0,
    }));
}

function findCoverage(listings: CoverageListing[], lat: number, lng: number, maxDrop: number) {
  return listings
    .map((listing) => ({ listing, meters: distanceMeters(lat, lng, listing.latitude, listing.longitude) }))
    .filter((x) => x.meters <= maxDrop)
    .sort((a, b) => a.meters - b.meters)
    .slice(0, 5)
    .map((x) => ({
      odpId: x.listing.odpId,
      name: x.listing.name,
      code: x.listing.code,
      city: x.listing.city,
      providerName: x.listing.providerName,
      availablePorts: x.listing.availablePorts,
      distanceMeters: Math.round(x.meters),
    }));
}

router.get("/provider/settings", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  await db.insert(fibraProviderSettingsTable).values({ organizationId: context.workspace.id }).onConflictDoNothing();
  const [settings] = await db
    .select()
    .from(fibraProviderSettingsTable)
    .where(eq(fibraProviderSettingsTable.organizationId, context.workspace.id))
    .limit(1);
  res.json(settings);
});

router.put("/provider/settings", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  if (!requireRole(context.workspace.role, res, ["owner", "admin"])) return;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const maxDropMeters = numberValue(body.maxDropMeters, 1, 5000);
  const reservationTtlHours = numberValue(body.reservationTtlHours, 1, 168);
  const capacityBuffer = numberValue(body.capacityBuffer, 0, 32);
  const platformCommissionBps = numberValue(body.platformCommissionBps, 0, 5000);
  const provisioningMode = stringValue(body.provisioningMode, 20);
  const oltVendor = body.oltVendor == null ? null : stringValue(body.oltVendor, 32);
  const [current] = await db
    .select()
    .from(fibraProviderSettingsTable)
    .where(eq(fibraProviderSettingsTable.organizationId, context.workspace.id))
    .limit(1);
  const paymentMode = stringValue(body.paymentMode, 30) ?? current?.paymentMode ?? "fibra_managed";
  const bankName = body.bankName == null ? null : stringValue(body.bankName, 120);
  const bankAccountName = body.bankAccountName == null ? null : stringValue(body.bankAccountName, 120);
  const bankAccountNumber = body.bankAccountNumber == null ? null : stringValue(body.bankAccountNumber, 80);

  if (
    maxDropMeters === null ||
    reservationTtlHours === null ||
    capacityBuffer === null ||
    platformCommissionBps === null ||
    !["MANUAL_NOC", "AUTO_API"].includes(provisioningMode ?? "")
  ) {
    fail(res, 400, "Check the provider distance, reservation, capacity, commission, and provisioning values.");
    return;
  }
  if (!["fibra_managed", "direct_to_provider"].includes(paymentMode)) {
    fail(res, 400, "Choose Fibra-managed or direct-to-provider bank transfers.");
    return;
  }
  const anyBank = Boolean(bankName || bankAccountName || bankAccountNumber);
  if (anyBank && (!bankName || !bankAccountName || !bankAccountNumber)) {
    fail(res, 400, "Enter all provider bank details or clear them all.");
    return;
  }
  if (paymentMode === "direct_to_provider" && (!bankName || !bankAccountName || !bankAccountNumber)) {
    fail(res, 400, "Add a provider bank account before enabling direct payment.");
    return;
  }
  if (oltVendor !== null && !["HUAWEI", "ZTE", "FIBERHOME", "NOKIA"].includes(oltVendor)) {
    fail(res, 400, "Choose a supported OLT vendor.");
    return;
  }

  const values = {
    organizationId: context.workspace.id,
    maxDropMeters,
    reservationTtlHours,
    capacityBuffer,
    platformCommissionBps,
    paymentMode,
    bankName,
    bankAccountName,
    bankAccountNumber,
    provisioningMode: provisioningMode as "MANUAL_NOC" | "AUTO_API",
    oltVendor,
    updatedAt: new Date(),
  };
  const [settings] = await db
    .insert(fibraProviderSettingsTable)
    .values(values)
    .onConflictDoUpdate({
      target: fibraProviderSettingsTable.organizationId,
      set: {
        maxDropMeters: values.maxDropMeters,
        reservationTtlHours: values.reservationTtlHours,
        capacityBuffer: values.capacityBuffer,
        platformCommissionBps: values.platformCommissionBps,
        paymentMode: values.paymentMode,
        bankName: values.bankName,
        bankAccountName: values.bankAccountName,
        bankAccountNumber: values.bankAccountNumber,
        provisioningMode: values.provisioningMode,
        oltVendor: values.oltVendor,
        updatedAt: values.updatedAt,
      },
    })
    .returning();
  res.json(settings);
});

router.get("/workspace/members", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const rows = await db
    .select({
      userId: membershipsTable.userId,
      role: membershipsTable.role,
      createdAt: membershipsTable.createdAt,
      username: usersTable.username,
      email: usersTable.email,
    })
    .from(membershipsTable)
    .innerJoin(usersTable, eq(membershipsTable.userId, usersTable.id))
    .where(eq(membershipsTable.organizationId, context.workspace.id));
  res.json(rows);
});

router.get("/workspace/kyb", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  await db.insert(fibraBusinessProfilesTable).values({ organizationId: context.workspace.id }).onConflictDoNothing();
  const [profile] = await db
    .select()
    .from(fibraBusinessProfilesTable)
    .where(eq(fibraBusinessProfilesTable.organizationId, context.workspace.id))
    .limit(1);
  res.json(profile);
});

router.put("/workspace/kyb", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  if (!requireRole(context.workspace.role, res, ["owner", "admin"])) return;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const legalName = stringValue(body.legalName, 200);
  if (!legalName) {
    fail(res, 400, "Enter the registered legal name.");
    return;
  }
  const registrationNumber = body.registrationNumber == null ? null : stringValue(body.registrationNumber, 120);
  const taxNumber = body.taxNumber == null ? null : stringValue(body.taxNumber, 120);
  const telecomLicense = body.telecomLicense == null ? null : stringValue(body.telecomLicense, 120);
  const asn = body.asn == null ? null : stringValue(body.asn, 32);
  const now = new Date();
  const [profile] = await db
    .insert(fibraBusinessProfilesTable)
    .values({
      organizationId: context.workspace.id,
      legalName,
      registrationNumber,
      taxNumber,
      telecomLicense,
      asn,
      kybStatus: "submitted",
      submittedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: fibraBusinessProfilesTable.organizationId,
      set: {
        legalName,
        registrationNumber,
        taxNumber,
        telecomLicense,
        asn,
        kybStatus: "submitted",
        submittedAt: now,
        updatedAt: now,
      },
    })
    .returning();
  res.json(profile);
});

router.post("/provider/inventory/import", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  if (!requireRole(context.workspace.role, res, ["owner", "admin"])) return;
  const body = record(req.body);
  const records = body?.records;
  if (!Array.isArray(records) || records.length > 10000) {
    fail(res, 400, "Send no more than 10,000 parsed ODP records.");
    return;
  }
  interface Accepted {
    row: number;
    record: Record<string, unknown>;
    demarcationId: string;
    name: string;
    code: string;
    city: string;
    capacity: number;
    latitude: number;
    longitude: number;
  }
  const errors: Array<{ row: number; error: string }> = [];
  const accepted: Accepted[] = [];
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
    if (
      !name || !code || !city || !demarcationId ||
      capacity === null || !Number.isInteger(capacity) ||
      latitude === null || longitude === null
    ) {
      errors.push({ row: index + 1, error: "Provide name, code, city, owned demarcation, whole-number capacity, and valid coordinates." });
      continue;
    }
    if (!UUID_RE.test(demarcationId)) {
      errors.push({ row: index + 1, error: "Demarcation id is not valid." });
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
    ? await db
        .select({ id: demarcationsTable.id })
        .from(demarcationsTable)
        .where(
          and(
            eq(demarcationsTable.providerOrganizationId, context.workspace.id),
            inArray(demarcationsTable.id, [...new Set(accepted.map((i) => i.demarcationId))]),
          ),
        )
    : [];
  const demarcationIds = new Set(ownedDemarcations.map((i) => i.id));
  const existingRows = await db
    .select({ code: odpsTable.code })
    .from(odpsTable)
    .where(eq(odpsTable.providerOrganizationId, context.workspace.id));
  const existingCodes = new Set(existingRows.map((i) => i.code.toLowerCase()));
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
    const byCode = new Map(valid.map((i) => [i.code, i]));
    for (let offset = 0; offset < valid.length; offset += 250) {
      const batch = valid.slice(offset, offset + 250);
      const created = await tx
        .insert(odpsTable)
        .values(
          batch.map((item) => ({
            providerOrganizationId: context.workspace.id,
            demarcationId: item.demarcationId,
            name: item.name,
            code: item.code,
            city: item.city,
            address: stringValue(item.record.address, 300),
            latitude: item.latitude,
            longitude: item.longitude,
            capacity: item.capacity,
          })),
        )
        .returning({ id: odpsTable.id, code: odpsTable.code });
      const newPorts = created.flatMap((odp) => {
        const source = byCode.get(odp.code);
        return source
          ? Array.from({ length: source.capacity }, (_, i) => ({ odpId: odp.id, portNumber: i + 1 }))
          : [];
      });
      for (let po = 0; po < newPorts.length; po += 5000) {
        await tx.insert(portsTable).values(newPorts.slice(po, po + 5000));
      }
      imported += created.length;
    }
  });
  res.json({ imported, rejected: errors.length, errors });
});

router.get("/coverage", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "isp");
  if (!context) return;
  if (!(await kybApproved(context.workspace.id))) {
    fail(res, 403, "Business verification must be approved before accessing live coverage.");
    return;
  }
  const lat = numberValue(req.query.latitude, -90, 90);
  const lng = numberValue(req.query.longitude, -180, 180);
  const maxDrop = numberValue(req.query.maxDropMeters, 1, 5000) ?? 250;
  if (lat === null || lng === null) {
    fail(res, 400, "Provide valid latitude and longitude coordinates.");
    return;
  }
  const listings = await loadCoverageListings();
  res.json(findCoverage(listings, lat, lng, maxDrop));
});

router.post("/coverage/bulk", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "isp");
  if (!context) return;
  if (!(await kybApproved(context.workspace.id))) {
    fail(res, 403, "Business verification must be approved before accessing live coverage.");
    return;
  }
  const body = record(req.body);
  const leads = body?.leads;
  const maxDrop = numberValue(body?.maxDropMeters, 1, 5000) ?? 250;
  if (!Array.isArray(leads) || leads.length > 5000) {
    fail(res, 400, "Send no more than 5,000 lead locations.");
    return;
  }
  const listings = await loadCoverageListings();
  const results = leads.map((value, index) => {
    const lead = record(value);
    const id = stringValue(lead?.id, 120) ?? String(index + 1);
    const lat = numberValue(lead?.latitude, -90, 90);
    const lng = numberValue(lead?.longitude, -180, 180);
    if (lat === null || lng === null) {
      return { id, error: "Invalid latitude or longitude.", coverage: [] as ReturnType<typeof findCoverage> };
    }
    return { id, coverage: findCoverage(listings, lat, lng, maxDrop) };
  });
  res.json(results);
});

router.get("/settlements/:id/export", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  const settlementId = req.params.id;
  if (typeof settlementId !== "string") {
    fail(res, 400, "A valid settlement ID is required.");
    return;
  }
  const [settlement] = await db
    .select({
      id: fibraSettlementsTable.id,
      providerOrganizationId: fibraSettlementsTable.providerOrganizationId,
      periodStart: fibraSettlementsTable.periodStart,
      periodEnd: fibraSettlementsTable.periodEnd,
      grossAmount: fibraSettlementsTable.grossAmount,
      platformFee: fibraSettlementsTable.platformFee,
      slaPenalty: fibraSettlementsTable.slaPenalty,
      netAmount: fibraSettlementsTable.netAmount,
      currency: fibraSettlementsTable.currency,
      status: fibraSettlementsTable.status,
      bankReference: fibraSettlementsTable.bankReference,
      releasedAt: fibraSettlementsTable.releasedAt,
      createdAt: fibraSettlementsTable.createdAt,
    })
    .from(fibraSettlementsTable)
    .where(
      and(
        eq(fibraSettlementsTable.id, settlementId),
        eq(fibraSettlementsTable.providerOrganizationId, context.workspace.id),
      ),
    )
    .limit(1);
  if (!settlement) {
    fail(res, 404, "Settlement not found in this workspace.");
    return;
  }
  const [provider] = await db
    .select({ name: organizationsTable.name })
    .from(organizationsTable)
    .where(eq(organizationsTable.id, context.workspace.id))
    .limit(1);

  const csvHeader =
    "Settlement ID,Provider,Period Start,Period End,Gross Amount,Platform Fee,SLA Penalty,Net Amount,Currency,Status,Bank Reference,Released At,Created At\n";
  const csvRow = [
    settlement.id,
    provider?.name ?? "",
    settlement.periodStart,
    settlement.periodEnd,
    settlement.grossAmount,
    settlement.platformFee,
    settlement.slaPenalty,
    settlement.netAmount,
    settlement.currency,
    settlement.status,
    settlement.bankReference ?? "",
    settlement.releasedAt ?? "",
    settlement.createdAt,
  ]
    .map((v) => (v == null ? "" : String(v).includes(",") ? `"${String(v)}"` : String(v)))
    .join(",");
  const csv = csvHeader + csvRow;

  res.setHeader("Content-Type", "text/csv");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="settlement-${settlementId.slice(0, 8)}.csv"`,
  );
    res.send(csv);
});

router.get("/operations/notifications", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const rows = await db
    .select({
      id: fibraNotificationsTable.id,
      type: fibraNotificationsTable.type,
      title: fibraNotificationsTable.title,
      message: fibraNotificationsTable.message,
      referenceType: fibraNotificationsTable.referenceType,
      referenceId: fibraNotificationsTable.referenceId,
      isRead: fibraNotificationsTable.isRead,
      createdAt: fibraNotificationsTable.createdAt,
      readAt: fibraNotificationsTable.readAt,
    })
    .from(fibraNotificationsTable)
    .where(eq(fibraNotificationsTable.organizationId, context.workspace.id))
    .orderBy(desc(fibraNotificationsTable.createdAt))
    .limit(100);
  res.json(rows);
});

router.post("/operations/notifications/:id/read", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const id = req.params.id;
  if (typeof id !== "string") {
    fail(res, 400, "A valid notification ID is required.");
    return;
  }
  const [updated] = await db
    .update(fibraNotificationsTable)
    .set({ isRead: true, readAt: new Date() })
    .where(
      and(
        eq(fibraNotificationsTable.id, id),
        eq(fibraNotificationsTable.organizationId, context.workspace.id),
        eq(fibraNotificationsTable.isRead, false),
      ),
    )
    .returning({ id: fibraNotificationsTable.id });
  if (!updated) {
    fail(res, 404, "Notification not found or already read.");
    return;
  }
  res.sendStatus(204);
});

router.get("/admin/notifications", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: fibraNotificationsTable.id,
      organizationId: fibraNotificationsTable.organizationId,
      organizationName: organizationsTable.name,
      type: fibraNotificationsTable.type,
      title: fibraNotificationsTable.title,
      message: fibraNotificationsTable.message,
      referenceType: fibraNotificationsTable.referenceType,
      referenceId: fibraNotificationsTable.referenceId,
      isRead: fibraNotificationsTable.isRead,
      createdAt: fibraNotificationsTable.createdAt,
      readAt: fibraNotificationsTable.readAt,
    })
    .from(fibraNotificationsTable)
    .innerJoin(
      organizationsTable,
      eq(fibraNotificationsTable.organizationId, organizationsTable.id),
    )
    .orderBy(desc(fibraNotificationsTable.createdAt))
    .limit(100);
  res.json(rows);
});

export default router;
