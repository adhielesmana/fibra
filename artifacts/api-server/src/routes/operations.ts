import { eq } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  fibraBusinessProfilesTable,
  fibraProviderSettingsTable,
  membershipsTable,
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

export default router;
