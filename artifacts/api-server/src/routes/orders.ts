import { and, desc, eq, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  installationProofsTable,
  orderEventsTable,
  ordersTable,
  odpsTable,
  organizationsTable,
  portsTable,
} from "@workspace/db";
import { sessionUser } from "../lib/auth";
import { getProviderPriceContext, getWorkspaceForUser, priceFor } from "../lib/fibra-data";
import {
  activateOrder,
  cancelOrder,
  holdEscrow,
  InsufficientFundsError,
  newCircuitId,
  ORDER_STATUS,
  OrderStateError,
  PORT_STATUS,
  recordOrderEvent,
  releaseExpiredReservations,
  reservationExpiry,
  serializeOrder,
  terminateOrder,
  type OrderWithRelations,
} from "../lib/orders";
import { PortLockBusyError, withPortLock } from "../lib/redis";

const router: IRouter = Router();
const ispOrganizations = alias(organizationsTable, "isp_organizations");

async function currentWorkspace(req: Request, res: Response, requiredKind?: "provider" | "isp") {
  const user = sessionUser(res);
  if (!user) {
    res.status(401).json({ error: "Sign in to continue." });
    return null;
  }
  const workspace = await getWorkspaceForUser(user.id);
  if (!workspace) {
    res.status(403).json({ error: "Create a Fibra workspace before continuing." });
    return null;
  }
  if (requiredKind && workspace.kind !== requiredKind) {
    res.status(403).json({ error: `This action requires a ${requiredKind} workspace.` });
    return null;
  }
  return { user, workspace };
}

function orderSelect() {
  return db
    .select({
      order: ordersTable,
      portNumber: portsTable.portNumber,
      odpName: odpsTable.name,
      odpCode: odpsTable.code,
      providerName: organizationsTable.name,
      ispName: ispOrganizations.name,
    })
    .from(ordersTable)
    .innerJoin(portsTable, eq(ordersTable.portId, portsTable.id))
    .innerJoin(odpsTable, eq(ordersTable.odpId, odpsTable.id))
    .innerJoin(organizationsTable, eq(ordersTable.providerOrganizationId, organizationsTable.id))
    .innerJoin(ispOrganizations, eq(ordersTable.ispOrganizationId, ispOrganizations.id));
}

async function getOrderRow(orderId: string): Promise<OrderWithRelations | null> {
  const [row] = await orderSelect().where(eq(ordersTable.id, orderId)).limit(1);
  return row ?? null;
}

async function getOrderForWorkspace(
  orderId: string,
  organizationId: string,
  role: "isp" | "provider",
): Promise<OrderWithRelations | null> {
  const column =
    role === "isp" ? ordersTable.ispOrganizationId : ordersTable.providerOrganizationId;
  const [row] = await orderSelect()
    .where(and(eq(ordersTable.id, orderId), eq(column, organizationId)))
    .limit(1);
  return row ?? null;
}

router.get("/orders", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;

  await releaseExpiredReservations();

  const rows = await orderSelect()
    .where(
      or(
        eq(ordersTable.ispOrganizationId, context.workspace.id),
        eq(ordersTable.providerOrganizationId, context.workspace.id),
      ),
    )
    .orderBy(desc(ordersTable.createdAt));

  res.json(rows.map(serializeOrder));
});

router.get("/orders/:id", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const orderId = req.params.id;
  if (typeof orderId !== "string") {
    res.status(400).json({ error: "A valid order ID is required." });
    return;
  }

  const row = await getOrderRow(orderId);
  if (
    !row ||
    (row.order.ispOrganizationId !== context.workspace.id &&
      row.order.providerOrganizationId !== context.workspace.id)
  ) {
    res.status(404).json({ error: "Order not found in this workspace." });
    return;
  }

  const [events, proofs] = await Promise.all([
    db
      .select()
      .from(orderEventsTable)
      .where(eq(orderEventsTable.orderId, orderId))
      .orderBy(desc(orderEventsTable.createdAt)),
    db
      .select()
      .from(installationProofsTable)
      .where(eq(installationProofsTable.orderId, orderId))
      .orderBy(desc(installationProofsTable.createdAt)),
  ]);

  res.json({ ...serializeOrder(row), events, proofs });
});

router.post("/orders", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "isp");
  if (!context) return;

  const body = req.body as Record<string, unknown>;
  const portId = typeof body.portId === "string" ? body.portId : "";
  if (!portId) {
    res.status(400).json({ error: "A port is required." });
    return;
  }

  try {
    const created = await withPortLock(`order:port:${portId}`, 5_000, async () => {
      const [port] = await db
        .select({ port: portsTable, odp: odpsTable, provider: organizationsTable })
        .from(portsTable)
        .innerJoin(odpsTable, eq(portsTable.odpId, odpsTable.id))
        .innerJoin(organizationsTable, eq(odpsTable.providerOrganizationId, organizationsTable.id))
        .where(eq(portsTable.id, portId))
        .limit(1);

      if (!port || port.odp.status !== "active" || port.provider.kind !== "provider") {
        throw new OrderStateError("Available port not found.");
      }
      if (port.port.status !== PORT_STATUS.IDLE) {
        throw new OrderStateError("This port is no longer available.");
      }

      const [idle] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(portsTable)
        .where(and(eq(portsTable.odpId, port.odp.id), eq(portsTable.status, PORT_STATUS.IDLE)));
      if (Number(idle?.count ?? 0) - port.odp.safetyBuffer <= 0) {
        throw new OrderStateError("This ODP is holding its safety-buffer ports.");
      }

      const priceContext = await getProviderPriceContext(port.provider.id);
      const effective = priceFor(port.port.id, port.odp.id, priceContext);
      if (!effective) throw new OrderStateError("This port does not have a price configured yet.");

      const expiresAt = reservationExpiry();
      const order = await db.transaction(async (tx) => {
        const [reserved] = await tx
          .update(portsTable)
          .set({
            status: PORT_STATUS.RESERVED,
            reservedByIspId: context.workspace.id,
            reservationExpiresAt: expiresAt,
          })
          .where(and(eq(portsTable.id, portId), eq(portsTable.status, PORT_STATUS.IDLE)))
          .returning({ id: portsTable.id });

        if (!reserved) throw new OrderStateError("This port is no longer available.");

        const [row] = await tx
          .insert(ordersTable)
          .values({
            circuitId: newCircuitId(),
            ispOrganizationId: context.workspace.id,
            providerOrganizationId: port.provider.id,
            odpId: port.odp.id,
            portId,
            status: ORDER_STATUS.PORT_RESERVED,
            customerName: typeof body.customerName === "string" ? body.customerName.trim() : null,
            customerAddress:
              typeof body.customerAddress === "string" ? body.customerAddress.trim() : null,
            customerLatitude:
              typeof body.customerLatitude === "number" ? body.customerLatitude : null,
            customerLongitude:
              typeof body.customerLongitude === "number" ? body.customerLongitude : null,
            dropDistanceMeters:
              typeof body.dropDistanceMeters === "number" ? body.dropDistanceMeters : null,
            monthlyPrice: effective.amount,
            currency: effective.currency,
            reservationExpiresAt: expiresAt,
          })
          .returning();

        await holdEscrow(tx, context.workspace.id, row.id, effective.amount, context.user.id);
        await recordOrderEvent(
          tx,
          row.id,
          context.user.id,
          "reserve",
          null,
          ORDER_STATUS.PORT_RESERVED,
          "Port reserved with escrow hold",
        );
        return row;
      });

      return order;
    });

    const row = await getOrderRow(created.id);
    res.status(201).json(row ? serializeOrder(row) : { id: created.id });
  } catch (error) {
    if (error instanceof InsufficientFundsError) {
      res.status(402).json({ error: "Insufficient wallet balance. Top up before reserving." });
      return;
    }
    if (error instanceof PortLockBusyError) {
      res.status(409).json({ error: "This port is being reserved. Try again." });
      return;
    }
    if (error instanceof OrderStateError) {
      res.status(409).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.patch("/orders/:id", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "isp");
  if (!context) return;
  const orderId = req.params.id;
  if (typeof orderId !== "string") {
    res.status(400).json({ error: "A valid order ID is required." });
    return;
  }
  const row = await getOrderForWorkspace(orderId, context.workspace.id, "isp");
  if (!row) {
    res.status(404).json({ error: "Order not found in this workspace." });
    return;
  }
  if (
    row.order.status !== ORDER_STATUS.PORT_RESERVED &&
    row.order.status !== ORDER_STATUS.TECH_DISPATCHED
  ) {
    res.status(409).json({ error: "Technical details can only be changed before installation." });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  const stringFields = ["customerName", "customerAddress", "ontSn", "ontMac", "wanMode"] as const;
  for (const field of stringFields) {
    if (typeof body[field] === "string") patch[field] = (body[field] as string).trim() || null;
  }
  const numberFields = [
    "customerLatitude",
    "customerLongitude",
    "dropDistanceMeters",
    "svlan",
    "cvlan",
  ] as const;
  for (const field of numberFields) {
    if (typeof body[field] === "number") patch[field] = body[field] as number;
  }

  await db.transaction(async (tx) => {
    await tx
      .update(ordersTable)
      .set(patch as Partial<typeof ordersTable.$inferInsert>)
      .where(eq(ordersTable.id, orderId));
    await recordOrderEvent(
      tx,
      orderId,
      context.user.id,
      "update_details",
      row.order.status,
      row.order.status,
      "Order details updated",
    );
  });

  const updated = await getOrderRow(orderId);
  res.json(updated ? serializeOrder(updated) : { id: orderId });
});

router.post("/orders/:id/cancel", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "isp");
  if (!context) return;
  const orderId = req.params.id;
  if (typeof orderId !== "string") {
    res.status(400).json({ error: "A valid order ID is required." });
    return;
  }
  const row = await getOrderForWorkspace(orderId, context.workspace.id, "isp");
  if (!row) {
    res.status(404).json({ error: "Order not found in this workspace." });
    return;
  }

  try {
    await db.transaction((tx) =>
      cancelOrder(tx, row.order, context.user.id, "Cancelled by ISP"),
    );
    const updated = await getOrderRow(orderId);
    res.json(updated ? serializeOrder(updated) : { id: orderId });
  } catch (error) {
    if (error instanceof OrderStateError) {
      res.status(409).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.post("/orders/:id/dispatch", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  const orderId = req.params.id;
  if (typeof orderId !== "string") {
    res.status(400).json({ error: "A valid order ID is required." });
    return;
  }
  const row = await getOrderForWorkspace(orderId, context.workspace.id, "provider");
  if (!row) {
    res.status(404).json({ error: "Order not found in this workspace." });
    return;
  }
  if (row.order.status !== ORDER_STATUS.PORT_RESERVED) {
    res.status(409).json({ error: "Only reserved orders can be dispatched." });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const note = typeof body.note === "string" ? body.note.trim() : "Technician dispatched";

  await db.transaction(async (tx) => {
    await tx
      .update(ordersTable)
      .set({ status: ORDER_STATUS.TECH_DISPATCHED, updatedAt: new Date() })
      .where(eq(ordersTable.id, orderId));
    await recordOrderEvent(
      tx,
      orderId,
      context.user.id,
      "dispatch",
      ORDER_STATUS.PORT_RESERVED,
      ORDER_STATUS.TECH_DISPATCHED,
      note,
    );
  });

  const updated = await getOrderRow(orderId);
  res.json(updated ? serializeOrder(updated) : { id: orderId });
});

router.post("/orders/:id/installation", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "provider");
  if (!context) return;
  const orderId = req.params.id;
  if (typeof orderId !== "string") {
    res.status(400).json({ error: "A valid order ID is required." });
    return;
  }
  const row = await getOrderForWorkspace(orderId, context.workspace.id, "provider");
  if (!row) {
    res.status(404).json({ error: "Order not found in this workspace." });
    return;
  }
  if (row.order.status !== ORDER_STATUS.TECH_DISPATCHED) {
    res.status(409).json({ error: "Installation proof requires a dispatched order." });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const opmDbm = typeof body.opmDbm === "number" ? body.opmDbm : null;
  const photoUrl = typeof body.photoUrl === "string" ? body.photoUrl.trim() : null;
  const note = typeof body.note === "string" ? body.note.trim() : null;
  const capturedLatitude =
    typeof body.capturedLatitude === "number" ? body.capturedLatitude : null;
  const capturedLongitude =
    typeof body.capturedLongitude === "number" ? body.capturedLongitude : null;

  if (opmDbm !== null && (opmDbm < -40 || opmDbm > 0)) {
    res.status(400).json({ error: "OPM reading must be between -40 and 0 dBm." });
    return;
  }
  if (!photoUrl && opmDbm === null) {
    res.status(400).json({ error: "Provide an OPM reading or an installation photo URL." });
    return;
  }

  await db.transaction(async (tx) => {
    await tx.insert(installationProofsTable).values({
      orderId,
      proofType: "installation",
      photoUrl,
      opmDbm,
      capturedLatitude,
      capturedLongitude,
      note,
      createdByUserId: context.user.id,
    });
    await tx
      .update(ordersTable)
      .set({ status: ORDER_STATUS.INSTALLED_PENDING_QC, updatedAt: new Date() })
      .where(eq(ordersTable.id, orderId));
    await recordOrderEvent(
      tx,
      orderId,
      context.user.id,
      "submit_installation",
      ORDER_STATUS.TECH_DISPATCHED,
      ORDER_STATUS.INSTALLED_PENDING_QC,
      note ?? (opmDbm !== null ? `OPM ${opmDbm} dBm` : "Installation proof submitted"),
    );
  });

  const updated = await getOrderRow(orderId);
  res.json(updated ? serializeOrder(updated) : { id: orderId });
});

router.post("/orders/:id/accept", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "isp");
  if (!context) return;
  const orderId = req.params.id;
  if (typeof orderId !== "string") {
    res.status(400).json({ error: "A valid order ID is required." });
    return;
  }
  const row = await getOrderForWorkspace(orderId, context.workspace.id, "isp");
  if (!row) {
    res.status(404).json({ error: "Order not found in this workspace." });
    return;
  }

  try {
    await db.transaction((tx) => activateOrder(tx, row.order, context.user.id));
    const updated = await getOrderRow(orderId);
    res.json(updated ? serializeOrder(updated) : { id: orderId });
  } catch (error) {
    if (error instanceof OrderStateError) {
      res.status(409).json({ error: error.message });
      return;
    }
    throw error;
  }
});

router.post("/orders/:id/reject", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res, "isp");
  if (!context) return;
  const orderId = req.params.id;
  if (typeof orderId !== "string") {
    res.status(400).json({ error: "A valid order ID is required." });
    return;
  }
  const row = await getOrderForWorkspace(orderId, context.workspace.id, "isp");
  if (!row) {
    res.status(404).json({ error: "Order not found in this workspace." });
    return;
  }
  if (row.order.status !== ORDER_STATUS.INSTALLED_PENDING_QC) {
    res.status(409).json({ error: "Only submitted installations can be rejected." });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const note = typeof body.note === "string" ? body.note.trim() : "Rework requested";

  await db.transaction(async (tx) => {
    await tx
      .update(ordersTable)
      .set({ status: ORDER_STATUS.TECH_DISPATCHED, updatedAt: new Date() })
      .where(eq(ordersTable.id, orderId));
    await recordOrderEvent(
      tx,
      orderId,
      context.user.id,
      "reject_installation",
      ORDER_STATUS.INSTALLED_PENDING_QC,
      ORDER_STATUS.TECH_DISPATCHED,
      note,
    );
  });

  const updated = await getOrderRow(orderId);
  res.json(updated ? serializeOrder(updated) : { id: orderId });
});

router.post("/orders/:id/terminate", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const orderId = req.params.id;
  if (typeof orderId !== "string") {
    res.status(400).json({ error: "A valid order ID is required." });
    return;
  }
  const row = await getOrderRow(orderId);
  if (
    !row ||
    (row.order.ispOrganizationId !== context.workspace.id &&
      row.order.providerOrganizationId !== context.workspace.id)
  ) {
    res.status(404).json({ error: "Order not found in this workspace." });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const note = typeof body.note === "string" ? body.note.trim() : "Circuit terminated";

  try {
    await db.transaction((tx) => terminateOrder(tx, row.order, context.user.id, note));
    const updated = await getOrderRow(orderId);
    res.json(updated ? serializeOrder(updated) : { id: orderId });
  } catch (error) {
    if (error instanceof OrderStateError) {
      res.status(409).json({ error: error.message });
      return;
    }
    throw error;
  }
});

export default router;
