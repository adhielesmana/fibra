import { getAuth, sessionUser } from "../lib/auth";
import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  CreateDemarcationBody,
  CreateDemarcationResponse,
  CreateInvoiceReminderBody,
  CreateInvoiceReminderParams,
  CreateInvoiceReminderResponse,
  CreateOdpBody,
  CreateOdpGroupBody,
  CreateOdpGroupResponse,
  CreateOdpResponse,
  CreateWorkspaceBody,
  CreateWorkspaceResponse,
  GetDashboardResponse,
  GetProviderInventoryResponse,
  GetWorkspaceContextResponse,
  ListInvoicesResponse,
  ListSubscriptionsResponse,
  ReviewInvoicePaymentBody,
  ReviewInvoicePaymentParams,
  ReviewInvoicePaymentResponse,
  SetPriceRuleBody,
  SetPriceRuleResponse,
  SubmitInvoicePaymentBody,
  SubmitInvoicePaymentParams,
  SubmitInvoicePaymentResponse,
  UpdateOdpBody,
  UpdateOdpParams,
  UpdateOdpResponse,
  UpdateSubscriptionBody,
  UpdateSubscriptionParams,
  UpdateSubscriptionResponse,
} from "@workspace/api-zod";
import {
  db,
  demarcationsTable,
  fibraInvoicePaymentClaimsTable,
  fibraInvoicePaymentNotificationsTable,
  fibraPlatformPaymentSettingsTable,
  fibraProviderSettingsTable,
  invoiceRemindersTable,
  invoicesTable,
  membershipsTable,
  odpGroupDemarcationsTable,
  odpGroupOdpsTable,
  odpGroupsTable,
  odpsTable,
  organizationsTable,
  portsTable,
  priceRulesTable,
  subscriptionsTable,
  fibraReferralCodesTable,
  fibraReferralSettingsTable,
  fibraReferralsTable,
} from "@workspace/db";
import {
  getProviderOrganizationForTarget,
  getProviderPriceContext,
  getWorkspaceForUser,
  getWorkspacesForUser,
  isPlatformSuperadmin,
  priceFor,
  type WorkspaceContext,
} from "../lib/fibra-data";
import { referralRewardForWorkspaceKind } from "../lib/referral-policy";

const router: IRouter = Router();
const DEFAULT_CURRENCY = "IDR";

function currentUserId(req: Request, res: Response): string | null {
  const userId = getAuth(req).userId;
  if (!userId) {
    res.status(401).json({ error: "Sign in to continue." });
    return null;
  }
  return userId;
}

async function currentWorkspace(
  req: Request,
  res: Response,
  requiredKind?: "provider" | "isp",
) {
  const userId = currentUserId(req, res);
  if (!userId) return null;
  const workspace = await getWorkspaceForUser(userId, req.header("x-fibra-workspace-id"));
  if (!workspace) {
    res.status(403).json({ error: "Create a Fibra workspace before continuing." });
    return null;
  }
  if (requiredKind && workspace.kind !== requiredKind) {
    res.status(403).json({ error: `This action requires a ${requiredKind} workspace.` });
    return null;
  }
  return { userId, workspace };
}

function requireWorkspaceRole(
  workspace: WorkspaceContext,
  res: Response,
  allowed: Array<"owner" | "admin" | "member"> = ["owner", "admin"],
): boolean {
  if (allowed.includes(workspace.role as "owner" | "admin" | "member")) return true;
  res.status(403).json({ error: "Your workspace role cannot perform this action." });
  return false;
}

function dayString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

async function workspaceResponse(
  userId: string,
  email: string | null,
  requestedWorkspaceId?: string | null,
) {
  const [workspaces, isSuperadmin] = await Promise.all([
    getWorkspacesForUser(userId),
    isPlatformSuperadmin(userId),
  ]);
  const workspace = (requestedWorkspaceId
    ? workspaces.find((item) => item.id === requestedWorkspaceId)
    : undefined) ?? workspaces[0] ?? null;
  return GetWorkspaceContextResponse.parse({
    userId,
    email,
    workspace: workspace
      ? { id: workspace.id, name: workspace.name, kind: workspace.kind }
      : null,
    workspaces,
    role: workspace?.role ?? null,
    needsOnboarding: !workspace && !isSuperadmin,
    isSuperadmin,
  });
}

async function providerInventory(providerId: string) {
  const [demarcationRows, groupRows, odpRows, groupDemarcationRows, groupOdpRows, priceContext] =
    await Promise.all([
      db.select().from(demarcationsTable).where(eq(demarcationsTable.providerOrganizationId, providerId)),
      db.select().from(odpGroupsTable).where(eq(odpGroupsTable.providerOrganizationId, providerId)),
      db.select().from(odpsTable).where(eq(odpsTable.providerOrganizationId, providerId)).orderBy(asc(odpsTable.name)),
      db
        .select({ groupId: odpGroupDemarcationsTable.groupId, demarcationId: odpGroupDemarcationsTable.demarcationId })
        .from(odpGroupDemarcationsTable)
        .innerJoin(odpGroupsTable, eq(odpGroupDemarcationsTable.groupId, odpGroupsTable.id))
        .where(eq(odpGroupsTable.providerOrganizationId, providerId)),
      db
        .select({ groupId: odpGroupOdpsTable.groupId, odpId: odpGroupOdpsTable.odpId })
        .from(odpGroupOdpsTable)
        .innerJoin(odpGroupsTable, eq(odpGroupOdpsTable.groupId, odpGroupsTable.id))
        .where(eq(odpGroupsTable.providerOrganizationId, providerId)),
      getProviderPriceContext(providerId),
    ]);
  const odpIds = odpRows.map((odp) => odp.id);
  const portRows =
    odpIds.length > 0
      ? await db.select().from(portsTable).where(inArray(portsTable.odpId, odpIds)).orderBy(asc(portsTable.portNumber))
      : [];
  const groupPriceMap = new Map(
    priceContext.rules.filter((rule) => rule.scope === "group").map((rule) => [rule.targetId, rule]),
  );
  const groupsByOdp = new Map<string, string[]>();
  for (const link of groupOdpRows) {
    const groupIds = groupsByOdp.get(link.odpId) ?? [];
    groupIds.push(link.groupId);
    groupsByOdp.set(link.odpId, groupIds);
  }
  const demarcationIdsByGroup = new Map<string, string[]>();
  for (const link of groupDemarcationRows) {
    const ids = demarcationIdsByGroup.get(link.groupId) ?? [];
    ids.push(link.demarcationId);
    demarcationIdsByGroup.set(link.groupId, ids);
  }
  const odpsByGroup = new Map<string, string[]>();
  for (const link of groupOdpRows) {
    const ids = odpsByGroup.get(link.groupId) ?? [];
    ids.push(link.odpId);
    odpsByGroup.set(link.groupId, ids);
  }
  const portsByOdp = new Map<string, typeof portRows>();
  for (const port of portRows) {
    const rows = portsByOdp.get(port.odpId) ?? [];
    rows.push(port);
    portsByOdp.set(port.odpId, rows);
  }

  const normalizedOdps = odpRows.map((odp) => {
    const ports = (portsByOdp.get(odp.id) ?? []).map((port) => {
      const effective = priceFor(port.id, odp.id, priceContext);
      return {
        id: port.id,
        portNumber: port.portNumber,
        status: port.status === "offline" ? "offline" : port.status === "subscribed" ? "subscribed" : "available",
        effectivePrice: effective?.amount ?? null,
        effectivePriceScope: effective?.scope ?? null,
        currency: effective?.currency ?? null,
      };
    });
    return {
      id: odp.id,
      name: odp.name,
      code: odp.code,
      demarcationId: odp.demarcationId,
      city: odp.city,
      address: odp.address,
      latitude: odp.latitude,
      longitude: odp.longitude,
      capacity: odp.capacity,
      availablePorts: ports.filter((port) => port.status === "available").length,
      status: odp.status,
      groupNames: (groupsByOdp.get(odp.id) ?? [])
        .map((groupId) => groupRows.find((group) => group.id === groupId)?.name)
        .filter((name): name is string => Boolean(name)),
      ports,
    };
  });

  return GetProviderInventoryResponse.parse({
    demarcations: demarcationRows.map((point) => ({
      id: point.id,
      name: point.name,
      code: point.code,
      city: point.city,
      address: point.address,
      latitude: point.latitude,
      longitude: point.longitude,
    })),
    groups: groupRows.map((group) => ({
      id: group.id,
      name: group.name,
      description: group.description,
      demarcationIds: demarcationIdsByGroup.get(group.id) ?? [],
      odpIds: odpsByGroup.get(group.id) ?? [],
      monthlyPrice: groupPriceMap.get(group.id)?.monthlyPrice ?? null,
      currency: groupPriceMap.get(group.id)?.currency ?? null,
    })),
    odps: normalizedOdps,
  });
}

async function invoicePayloads(rows: Array<typeof invoicesTable.$inferSelect>) {
  if (!rows.length) return [];
  const ids = rows.map((invoice) => invoice.id);
  const providerIds = [...new Set(rows.map((invoice) => invoice.providerOrganizationId))];
  const [reminders, claims, providers, platformRows] = await Promise.all([
    db.select().from(invoiceRemindersTable)
      .where(inArray(invoiceRemindersTable.invoiceId, ids))
      .orderBy(desc(invoiceRemindersTable.createdAt)),
    db.select().from(fibraInvoicePaymentClaimsTable)
      .where(inArray(fibraInvoicePaymentClaimsTable.invoiceId, ids))
      .orderBy(desc(fibraInvoicePaymentClaimsTable.submittedAt)),
    db.select().from(fibraProviderSettingsTable)
      .where(inArray(fibraProviderSettingsTable.organizationId, providerIds)),
    db.select().from(fibraPlatformPaymentSettingsTable)
      .where(eq(fibraPlatformPaymentSettingsTable.id, "global")).limit(1),
  ]);
  const claimIds = claims.map((claim) => claim.id);
  const notifications = claimIds.length
    ? await db.select().from(fibraInvoicePaymentNotificationsTable)
      .where(inArray(fibraInvoicePaymentNotificationsTable.claimId, claimIds))
    : [];
  const remindersByInvoice = new Map<string, typeof reminders>();
  for (const reminder of reminders) {
    const list = remindersByInvoice.get(reminder.invoiceId) ?? [];
    list.push(reminder);
    remindersByInvoice.set(reminder.invoiceId, list);
  }
  const claimsByInvoice = new Map<string, typeof claims>();
  for (const claim of claims) {
    const list = claimsByInvoice.get(claim.invoiceId) ?? [];
    list.push(claim);
    claimsByInvoice.set(claim.invoiceId, list);
  }
  const notificationByClaim = new Map(notifications.map((notification) => [notification.claimId, notification]));
  const providerById = new Map(providers.map((settings) => [settings.organizationId, settings]));
  const platform = platformRows[0];
  const today = dayString(new Date());
  return rows.map((invoice) => {
    const invoiceClaims = claimsByInvoice.get(invoice.id) ?? [];
    const pendingClaim = invoiceClaims.some((claim) => claim.status === "pending");
    const providerSettings = providerById.get(invoice.providerOrganizationId);
    const account = invoice.paymentMode === "direct_to_provider"
      ? {
          bankName: invoice.paymentBankName ?? providerSettings?.bankName ?? null,
          accountName: invoice.paymentAccountName ?? providerSettings?.bankAccountName ?? null,
          accountNumber: invoice.paymentAccountNumber ?? providerSettings?.bankAccountNumber ?? null,
        }
      : {
          bankName: invoice.paymentBankName ?? platform?.bankName ?? null,
          accountName: invoice.paymentAccountName ?? platform?.bankAccountName ?? null,
          accountNumber: invoice.paymentAccountNumber ?? platform?.bankAccountNumber ?? null,
        };
    const paymentInstructions = account.accountName && account.accountNumber ? account : null;
    return {
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      subscriptionId: invoice.subscriptionId,
      serviceLabel: invoice.serviceLabel,
      amount: invoice.amount,
      currency: invoice.currency,
      billingStart: invoice.billingStart,
      billingEnd: invoice.billingEnd,
      dueDate: invoice.dueDate,
      status: pendingClaim
        ? "payment_pending"
        : invoice.status === "unpaid" && invoice.dueDate < today
          ? "overdue"
          : invoice.status,
      paymentMode: invoice.paymentMode,
      paymentInstructions,
      reminders: (remindersByInvoice.get(invoice.id) ?? []).map((reminder) => ({
        id: reminder.id,
        sentAt: reminder.sentAt,
        channel: reminder.channel,
        deliveryStatus: reminder.deliveryStatus,
        note: reminder.note,
      })),
      paymentClaims: invoiceClaims.map((claim) => ({
        id: claim.id,
        invoiceId: claim.invoiceId,
        payerOrganizationId: claim.payerOrganizationId,
        paymentMode: claim.paymentMode,
        amount: claim.amount,
        currency: claim.currency,
        bankReference: claim.bankReference,
        status: claim.status,
        submittedAt: claim.submittedAt,
        reviewedAt: claim.reviewedAt,
        reviewNote: claim.reviewNote,
        notification: notificationByClaim.get(claim.id) ?? null,
      })),
    };
  });
}

async function ensureSampleInventory(): Promise<void> {
  const [existing] = await db
    .select({ id: organizationsTable.id })
    .from(organizationsTable)
    .where(eq(organizationsTable.name, "Nusantara Fiber"))
    .limit(1);
  if (existing) return;

  await db.transaction(async (tx) => {
    const [provider] = await tx
      .insert(organizationsTable)
      .values({ name: "Nusantara Fiber", kind: "provider" })
      .returning();
    const [demarcation] = await tx
      .insert(demarcationsTable)
      .values({
        providerOrganizationId: provider.id,
        name: "Kemang Central POP",
        code: "POP-KMG-01",
        city: "Jakarta Selatan",
        address: "Kemang Raya, Jakarta",
        latitude: -6.2608,
        longitude: 106.8132,
      })
      .returning();
    const [groupA, groupB] = await tx
      .insert(odpGroupsTable)
      .values([
        { providerOrganizationId: provider.id, name: "South Metro — Core" },
        { providerOrganizationId: provider.id, name: "South Metro — Residential" },
      ])
      .returning();
    const [odpA, odpB] = await tx
      .insert(odpsTable)
      .values([
        {
          providerOrganizationId: provider.id,
          demarcationId: demarcation.id,
          name: "Kemang 08",
          code: "ODP-KMG-008",
          city: "Jakarta Selatan",
          address: "Jl. Kemang Timur No. 8",
          latitude: -6.2611,
          longitude: 106.8144,
          capacity: 16,
        },
        {
          providerOrganizationId: provider.id,
          demarcationId: demarcation.id,
          name: "Bangka 14",
          code: "ODP-BNG-014",
          city: "Jakarta Selatan",
          address: "Jl. Bangka Raya No. 14",
          latitude: -6.2559,
          longitude: 106.8171,
          capacity: 8,
        },
      ])
      .returning();
    await tx.insert(odpGroupDemarcationsTable).values([
      { groupId: groupA.id, demarcationId: demarcation.id },
      { groupId: groupB.id, demarcationId: demarcation.id },
    ]);
    await tx.insert(odpGroupOdpsTable).values([
      { groupId: groupA.id, odpId: odpA.id },
      { groupId: groupB.id, odpId: odpA.id },
      { groupId: groupB.id, odpId: odpB.id },
    ]);
    const ports = await tx
      .insert(portsTable)
      .values([
        ...Array.from({ length: 16 }, (_, index) => ({ odpId: odpA.id, portNumber: index + 1 })),
        ...Array.from({ length: 8 }, (_, index) => ({ odpId: odpB.id, portNumber: index + 1 })),
      ])
      .returning();
    await tx.insert(priceRulesTable).values([
      { providerOrganizationId: provider.id, scope: "group", targetId: groupA.id, monthlyPrice: 275000, currency: DEFAULT_CURRENCY },
      { providerOrganizationId: provider.id, scope: "group", targetId: groupB.id, monthlyPrice: 260000, currency: DEFAULT_CURRENCY },
      { providerOrganizationId: provider.id, scope: "odp", targetId: odpA.id, monthlyPrice: 330000, currency: DEFAULT_CURRENCY },
      { providerOrganizationId: provider.id, scope: "port", targetId: ports[0]!.id, monthlyPrice: 425000, currency: DEFAULT_CURRENCY },
    ]);
  });
}

router.get("/workspace/me", async (req, res): Promise<void> => {
  const userId = currentUserId(req, res);
  if (!userId) return;
  res.json(await workspaceResponse(userId, sessionUser(res)?.email ?? null, req.header("x-fibra-workspace-id")));
});

router.post("/workspace", async (req, res): Promise<void> => {
  const userId = currentUserId(req, res);
  if (!userId) return;
  const parsed = CreateWorkspaceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const existing = await getWorkspaceForUser(userId);
  if (existing) {
    res.status(409).json({ error: "This account already belongs to a workspace." });
    return;
  }
  const referralCode = parsed.data.referralCode?.trim().toUpperCase();
  let referral: { organizationId: string; code: string } | undefined;
  let referralRewardAmount = 0;
  if (referralCode) {
    [referral] = await db.select({
      organizationId: fibraReferralCodesTable.organizationId,
      code: fibraReferralCodesTable.code,
    }).from(fibraReferralCodesTable)
      .where(eq(fibraReferralCodesTable.code, referralCode))
      .limit(1);
    if (!referral) {
      res.status(400).json({ error: "This referral code is invalid." });
      return;
    }
    const [selfReferralMembership] = await db.select({ id: membershipsTable.id })
      .from(membershipsTable)
      .where(and(
        eq(membershipsTable.organizationId, referral.organizationId),
        eq(membershipsTable.userId, userId),
      ))
      .limit(1);
    if (selfReferralMembership) {
      res.status(400).json({ error: "You cannot use a referral code from a workspace you already belong to." });
      return;
    }
    const [settings] = await db.select().from(fibraReferralSettingsTable)
      .where(eq(fibraReferralSettingsTable.id, "global"))
      .limit(1);
    referralRewardAmount = referralRewardForWorkspaceKind(parsed.data.kind, settings);
  }
  await db.transaction(async (tx) => {
    const [organization] = await tx
      .insert(organizationsTable)
      .values({ name: parsed.data.name.trim(), kind: parsed.data.kind })
      .returning();
    await tx.insert(membershipsTable).values({
      organizationId: organization.id,
      userId,
      role: "owner",
    });
    if (referral) {
      await tx.insert(fibraReferralsTable).values({
        referrerOrganizationId: referral.organizationId,
        referredOrganizationId: organization.id,
        referralCode: referral.code,
        rewardAmount: referralRewardAmount,
      });
    }
  });
  res.status(201).json(CreateWorkspaceResponse.parse(await workspaceResponse(
    userId,
    sessionUser(res)?.email ?? null,
  )));
});

router.get("/marketplace", async (req, res): Promise<void> => {
  res.status(410).json({
    error: "This unmasked marketplace endpoint is retired. Complete business verification and use /coverage.",
  });
});

router.get("/provider/inventory", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  res.json(await providerInventory(context.workspace.id));
});

router.post("/provider/demarcations", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res)) return;
  const parsed = CreateDemarcationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [point] = await db
    .insert(demarcationsTable)
    .values({
      providerOrganizationId: context.workspace.id,
      name: parsed.data.name.trim(),
      code: parsed.data.code.trim(),
      city: parsed.data.city.trim(),
      address: parsed.data.address?.trim() || null,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
    })
    .returning();
  res.status(201).json(
    CreateDemarcationResponse.parse({
      id: point.id,
      name: point.name,
      code: point.code,
      city: point.city,
      address: point.address,
      latitude: point.latitude,
      longitude: point.longitude,
    }),
  );
});

router.post("/provider/odps", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res)) return;
  const parsed = CreateOdpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [demarcation] = await db
    .select()
    .from(demarcationsTable)
    .where(and(eq(demarcationsTable.id, parsed.data.demarcationId), eq(demarcationsTable.providerOrganizationId, context.workspace.id)))
    .limit(1);
  if (!demarcation) {
    res.status(400).json({ error: "Select a demarcation point owned by this provider." });
    return;
  }
  const odp = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(odpsTable)
      .values({
        providerOrganizationId: context.workspace.id,
        demarcationId: demarcation.id,
        name: parsed.data.name.trim(),
        code: parsed.data.code.trim(),
        city: parsed.data.city.trim(),
        address: parsed.data.address?.trim() || demarcation.address,
        latitude: parsed.data.latitude ?? demarcation.latitude,
        longitude: parsed.data.longitude ?? demarcation.longitude,
        capacity: parsed.data.capacity,
      })
      .returning();
    await tx.insert(portsTable).values(
      Array.from({ length: parsed.data.capacity }, (_, index) => ({
        odpId: created.id,
        portNumber: index + 1,
      })),
    );
    return created;
  });
  const inventory = await providerInventory(context.workspace.id);
  const result = inventory.odps.find((item) => item.id === odp.id);
  res.status(201).json(CreateOdpResponse.parse(result));
});

router.patch("/provider/odps/:id", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res)) return;
  const params = UpdateOdpParams.safeParse(req.params);
  const parsed = UpdateOdpBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [existing] = await db
    .select()
    .from(odpsTable)
    .where(and(eq(odpsTable.id, params.data.id), eq(odpsTable.providerOrganizationId, context.workspace.id)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "ODP not found in this provider workspace." });
    return;
  }
  if (parsed.data.capacity !== undefined && parsed.data.capacity !== existing.capacity) {
    const ports = await db.select().from(portsTable).where(eq(portsTable.odpId, existing.id));
    if (parsed.data.capacity < existing.capacity) {
      const beyondCapacity = ports.filter((port) => port.portNumber > parsed.data.capacity!);
      if (beyondCapacity.some((port) => port.status !== "available")) {
        res.status(409).json({ error: "Capacity cannot be reduced while higher-numbered ports are subscribed or offline." });
        return;
      }
      if (beyondCapacity.length > 0) {
        await db.delete(portsTable).where(inArray(portsTable.id, beyondCapacity.map((port) => port.id)));
      }
    } else {
      await db.insert(portsTable).values(
        Array.from({ length: parsed.data.capacity - existing.capacity }, (_, index) => ({
          odpId: existing.id,
          portNumber: existing.capacity + index + 1,
        })),
      );
    }
  }
  await db
    .update(odpsTable)
    .set({
      ...(parsed.data.name !== undefined ? { name: parsed.data.name.trim() } : {}),
      ...(parsed.data.city !== undefined ? { city: parsed.data.city.trim() } : {}),
      ...(parsed.data.address !== undefined ? { address: parsed.data.address.trim() || null } : {}),
      ...(parsed.data.latitude !== undefined ? { latitude: parsed.data.latitude } : {}),
      ...(parsed.data.longitude !== undefined ? { longitude: parsed.data.longitude } : {}),
      ...(parsed.data.capacity !== undefined ? { capacity: parsed.data.capacity } : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
    })
    .where(eq(odpsTable.id, existing.id));
  const inventory = await providerInventory(context.workspace.id);
  const result = inventory.odps.find((item) => item.id === existing.id);
  res.json(UpdateOdpResponse.parse(result));
});

router.post("/provider/groups", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res)) return;
  const parsed = CreateOdpGroupBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (!parsed.data.demarcationIds?.length && !parsed.data.odpIds?.length) {
    res.status(400).json({ error: "Add at least one demarcation point or ODP to the group." });
    return;
  }
  const demarcationIds = [...new Set(parsed.data.demarcationIds ?? [])];
  const odpIds = [...new Set(parsed.data.odpIds ?? [])];
  const [ownedDemarcations, ownedOdps] = await Promise.all([
    demarcationIds.length
      ? db.select({ id: demarcationsTable.id }).from(demarcationsTable).where(
          and(eq(demarcationsTable.providerOrganizationId, context.workspace.id), inArray(demarcationsTable.id, demarcationIds)),
        )
      : Promise.resolve([]),
    odpIds.length
      ? db.select({ id: odpsTable.id }).from(odpsTable).where(
          and(eq(odpsTable.providerOrganizationId, context.workspace.id), inArray(odpsTable.id, odpIds)),
        )
      : Promise.resolve([]),
  ]);
  if (ownedDemarcations.length !== demarcationIds.length || ownedOdps.length !== odpIds.length) {
    res.status(400).json({ error: "Groups can only include demarcations and ODPs owned by this provider." });
    return;
  }
  const group = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(odpGroupsTable)
      .values({
        providerOrganizationId: context.workspace.id,
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim() || null,
      })
      .returning();
    if (demarcationIds.length) {
      await tx.insert(odpGroupDemarcationsTable).values(demarcationIds.map((demarcationId) => ({ groupId: created.id, demarcationId })));
    }
    if (odpIds.length) {
      await tx.insert(odpGroupOdpsTable).values(odpIds.map((odpId) => ({ groupId: created.id, odpId })));
    }
    return created;
  });
  res.status(201).json(
    CreateOdpGroupResponse.parse({
      id: group.id,
      name: group.name,
      description: group.description,
      demarcationIds,
      odpIds,
      monthlyPrice: null,
      currency: null,
    }),
  );
});

router.post("/provider/prices", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res)) return;
  const parsed = SetPriceRuleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const targetProviderId = await getProviderOrganizationForTarget(parsed.data.scope, parsed.data.targetId);
  if (targetProviderId !== context.workspace.id) {
    res.status(400).json({ error: "Price rules can only target inventory owned by this provider." });
    return;
  }
  const [rule] = await db
    .insert(priceRulesTable)
    .values({
      providerOrganizationId: context.workspace.id,
      scope: parsed.data.scope,
      targetId: parsed.data.targetId,
      monthlyPrice: parsed.data.monthlyPrice,
      currency: parsed.data.currency.toUpperCase(),
    })
    .onConflictDoUpdate({
      target: [priceRulesTable.scope, priceRulesTable.targetId],
      set: {
        monthlyPrice: parsed.data.monthlyPrice,
        currency: parsed.data.currency.toUpperCase(),
      },
    })
    .returning();
  res.status(201).json(SetPriceRuleResponse.parse(rule));
});

router.get("/subscriptions", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const rows = await db
    .select({
      subscription: subscriptionsTable,
      portNumber: portsTable.portNumber,
      odpId: odpsTable.id,
      odpName: odpsTable.name,
      providerName: organizationsTable.name,
    })
    .from(subscriptionsTable)
    .innerJoin(portsTable, eq(subscriptionsTable.portId, portsTable.id))
    .innerJoin(odpsTable, eq(portsTable.odpId, odpsTable.id))
    .innerJoin(organizationsTable, eq(subscriptionsTable.providerOrganizationId, organizationsTable.id))
    .where(or(eq(subscriptionsTable.ispOrganizationId, context.workspace.id), eq(subscriptionsTable.providerOrganizationId, context.workspace.id)))
    .orderBy(desc(subscriptionsTable.createdAt));
  res.json(
    ListSubscriptionsResponse.parse(
      rows.map(({ subscription, portNumber, odpId, odpName, providerName }) => ({
        id: subscription.id,
        portId: subscription.portId,
        portNumber,
        odpId,
        odpName,
        providerName,
        monthlyPrice: subscription.monthlyPrice,
        currency: subscription.currency,
        status: subscription.status,
        startDate: subscription.startDate,
        nextBillingDate: subscription.nextBillingDate,
      })),
    ),
  );
});

router.post("/subscriptions", async (req, res): Promise<void> => {
  res.status(410).json({
    error: "Direct activation is retired. Use a verified coverage reservation, field installation, and provider handover.",
  });
});

router.patch("/subscriptions/:id", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res)) return;
  const params = UpdateSubscriptionParams.safeParse(req.params);
  const parsed = UpdateSubscriptionBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [existing] = await db
    .select()
    .from(subscriptionsTable)
    .where(and(eq(subscriptionsTable.id, params.data.id), eq(subscriptionsTable.ispOrganizationId, context.workspace.id)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "Subscription not found in this ISP workspace." });
    return;
  }
  if (context.workspace.kind !== "isp") {
    res.status(403).json({ error: "Only the ISP workspace can change subscription status." });
    return;
  }
  if (parsed.data.status === "cancelled") {
    await db.transaction(async (tx) => {
      await tx.update(subscriptionsTable).set({ status: "cancelled" }).where(eq(subscriptionsTable.id, existing.id));
      await tx.update(portsTable).set({ status: "available" }).where(and(eq(portsTable.id, existing.portId), eq(portsTable.status, "subscribed")));
    });
  } else {
    res.status(400).json({ error: "Cancelled subscriptions cannot be reactivated; create a new subscription instead." });
    return;
  }
  const [row] = await db
    .select({
      subscription: subscriptionsTable,
      portNumber: portsTable.portNumber,
      odpId: odpsTable.id,
      odpName: odpsTable.name,
      providerName: organizationsTable.name,
    })
    .from(subscriptionsTable)
    .innerJoin(portsTable, eq(subscriptionsTable.portId, portsTable.id))
    .innerJoin(odpsTable, eq(portsTable.odpId, odpsTable.id))
    .innerJoin(organizationsTable, eq(subscriptionsTable.providerOrganizationId, organizationsTable.id))
    .where(eq(subscriptionsTable.id, existing.id))
    .limit(1);
  res.json(
    UpdateSubscriptionResponse.parse({
      id: row!.subscription.id,
      portId: row!.subscription.portId,
      portNumber: row!.portNumber,
      odpId: row!.odpId,
      odpName: row!.odpName,
      providerName: row!.providerName,
      monthlyPrice: row!.subscription.monthlyPrice,
      currency: row!.subscription.currency,
      status: row!.subscription.status,
      startDate: row!.subscription.startDate,
      nextBillingDate: row!.subscription.nextBillingDate,
    }),
  );
});

router.get("/invoices", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const rows = await db
    .select()
    .from(invoicesTable)
    .where(or(eq(invoicesTable.ispOrganizationId, context.workspace.id), eq(invoicesTable.providerOrganizationId, context.workspace.id)))
    .orderBy(desc(invoicesTable.dueDate));
  res.json(ListInvoicesResponse.parse(await invoicePayloads(rows)));
});

router.post("/invoices/:id/reminders", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res)) return;
  const params = CreateInvoiceReminderParams.safeParse(req.params);
  const parsed = CreateInvoiceReminderBody.safeParse(req.body ?? {});
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [invoice] = await db
    .select()
    .from(invoicesTable)
    .where(
      and(
        eq(invoicesTable.id, params.data.id),
        or(eq(invoicesTable.ispOrganizationId, context.workspace.id), eq(invoicesTable.providerOrganizationId, context.workspace.id)),
      ),
    )
    .limit(1);
  if (!invoice) {
    res.status(404).json({ error: "Invoice not found in this workspace." });
    return;
  }
  if (invoice.status === "paid") {
    res.status(400).json({ error: "Paid invoices do not need reminders." });
    return;
  }
  await db.insert(invoiceRemindersTable).values({
    invoiceId: invoice.id,
    actorUserId: context.userId,
    channel: "manual",
    deliveryStatus: "recorded",
    note: parsed.data.note?.trim() || null,
  });
  res.status(201).json(
    CreateInvoiceReminderResponse.parse((await invoicePayloads([invoice]))[0]),
  );
});

router.post("/invoices/:id/payments", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "isp");
  if (!context) return;
  if (!requireWorkspaceRole(context.workspace, res, ["owner", "admin", "member"])) return;
  const params = SubmitInvoicePaymentParams.safeParse(req.params);
  const parsed = SubmitInvoicePaymentBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const bankReference = parsed.data.bankReference.trim();
  if (bankReference.length < 3) {
    res.status(400).json({ error: "Enter a bank transfer reference with at least three characters." });
    return;
  }
  const [invoice] = await db.select().from(invoicesTable)
    .where(and(
      eq(invoicesTable.id, params.data.id),
      eq(invoicesTable.ispOrganizationId, context.workspace.id),
    )).limit(1);
  if (!invoice) {
    res.status(404).json({ error: "Invoice not found in this ISP workspace." });
    return;
  }
  if (invoice.status === "paid") {
    res.status(409).json({ error: "This invoice has already been paid." });
    return;
  }
  const payload = (await invoicePayloads([invoice]))[0];
  if (!payload?.paymentInstructions) {
    res.status(409).json({ error: "The receiving bank account is not configured for this invoice." });
    return;
  }
  const [pendingClaim] = await db.select({ id: fibraInvoicePaymentClaimsTable.id })
    .from(fibraInvoicePaymentClaimsTable)
    .where(and(
      eq(fibraInvoicePaymentClaimsTable.invoiceId, invoice.id),
      eq(fibraInvoicePaymentClaimsTable.status, "pending"),
    )).limit(1);
  if (pendingClaim) {
    res.status(409).json({ error: "A bank transfer is already awaiting review." });
    return;
  }
  try {
    const [claim] = await db.insert(fibraInvoicePaymentClaimsTable).values({
      invoiceId: invoice.id,
      payerOrganizationId: context.workspace.id,
      paymentMode: invoice.paymentMode,
      amount: invoice.amount,
      currency: invoice.currency,
      bankReference,
      submittedByUserId: context.userId,
    }).returning();
    res.status(201).json(SubmitInvoicePaymentResponse.parse({
      ...claim,
      reviewNote: claim!.reviewNote,
    }));
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : null;
    if (code !== "23505") throw error;
    res.status(409).json({ error: "A bank transfer is already awaiting review." });
  }
});

router.patch("/invoices/:id", async (_req, res): Promise<void> => {
  res.status(410).json({ error: "Invoice status can only be changed after a bank-transfer claim is reviewed." });
});

router.get("/dashboard", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const orgId = context.workspace.id;
  const isProvider = context.workspace.kind === "provider";
  if (!isProvider) await ensureSampleInventory();
  const odpRows: Array<typeof odpsTable.$inferSelect> = isProvider
    ? await db.select().from(odpsTable).where(eq(odpsTable.providerOrganizationId, orgId))
    : await db.select().from(odpsTable).where(eq(odpsTable.status, "active"));
  const portRows: Array<{ port: typeof portsTable.$inferSelect }> = isProvider
    ? await db
        .select({ port: portsTable })
        .from(portsTable)
        .innerJoin(odpsTable, eq(portsTable.odpId, odpsTable.id))
        .where(eq(odpsTable.providerOrganizationId, orgId))
    : await db
        .select({ port: portsTable })
        .from(portsTable)
        .innerJoin(odpsTable, eq(portsTable.odpId, odpsTable.id))
        .where(eq(odpsTable.status, "active"));
  const [subRows, invoiceRows] = await Promise.all([
    db
      .select()
      .from(subscriptionsTable)
      .where(
        and(
          or(
            eq(subscriptionsTable.providerOrganizationId, orgId),
            eq(subscriptionsTable.ispOrganizationId, orgId),
          ),
          eq(subscriptionsTable.status, "active"),
        ),
      ),
    db
      .select()
      .from(invoicesTable)
      .where(or(eq(invoicesTable.providerOrganizationId, orgId), eq(invoicesTable.ispOrganizationId, orgId))),
  ]);
  const today = new Date();
  const todayValue = dayString(today);
  const weekValue = dayString(addDays(today, 7));
  const unpaidInvoices = invoiceRows.filter((invoice) => invoice.status !== "paid").length;
  const upcomingInvoices = invoiceRows.filter(
    (invoice) => invoice.status !== "paid" && invoice.dueDate >= todayValue && invoice.dueDate <= weekValue,
  ).length;
  const recentActivity = [
    ...subRows.map((subscription) => ({
      id: `subscription-${subscription.id}`,
      title: subscription.status === "active" ? "Port subscription active" : "Subscription updated",
      detail: `${subscription.currency} ${subscription.monthlyPrice.toLocaleString("id-ID")} / month`,
      createdAt: subscription.createdAt,
    })),
    ...invoiceRows.map((invoice) => ({
      id: `invoice-${invoice.id}`,
      title: `Invoice ${invoice.status === "paid" ? "paid" : "issued"}`,
      detail: `${invoice.invoiceNumber} · ${invoice.currency} ${invoice.amount.toLocaleString("id-ID")}`,
      createdAt: invoice.createdAt,
    })),
  ]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 5);
  res.json(
    GetDashboardResponse.parse({
      workspace: {
        id: context.workspace.id,
        name: context.workspace.name,
        kind: context.workspace.kind,
      },
      totalOdps: odpRows.length,
      totalPorts: portRows.length,
      availablePorts: portRows.filter(({ port }) => port.status === "available").length,
      activeSubscriptions: subRows.length,
      monthlyRevenue: subRows.reduce((sum, subscription) => sum + subscription.monthlyPrice, 0),
      unpaidInvoices,
      upcomingInvoices,
      recentActivity,
    }),
  );
});

export default router;
