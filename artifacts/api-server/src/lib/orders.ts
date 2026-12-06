import { randomUUID } from "node:crypto";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import {
  db,
  installationProofsTable,
  invoicesTable,
  orderEventsTable,
  ordersTable,
  organizationsTable,
  portsTable,
  subscriptionsTable,
  walletTransactionsTable,
} from "@workspace/db";
import { logger } from "./logger";

export const ORDER_STATUS = {
  INQUIRY: "INQUIRY",
  PORT_RESERVED: "PORT_RESERVED",
  TECH_DISPATCHED: "TECH_DISPATCHED",
  INSTALLED_PENDING_QC: "INSTALLED_PENDING_QC",
  PROVISIONING_VLAN: "PROVISIONING_VLAN",
  ACTIVE: "ACTIVE",
  SUSPENDED: "SUSPENDED",
  TERMINATED: "TERMINATED",
  CANCELLED: "CANCELLED",
  EXPIRED: "EXPIRED",
} as const;

export const PORT_STATUS = {
  IDLE: "IDLE",
  RESERVED: "RESERVED",
  ACTIVE: "ACTIVE",
  FAULTY: "FAULTY",
  MAINTENANCE: "MAINTENANCE",
} as const;

export const RESERVATION_TTL_HOURS = Number(process.env.RESERVATION_TTL_HOURS ?? "72");
export const REQUIRE_WALLET = (process.env.REQUIRE_WALLET ?? "true") !== "false";

const RESERVATION_TTL_MS = RESERVATION_TTL_HOURS * 60 * 60 * 1000;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class PortUnavailableError extends Error {
  constructor() {
    super("PORT_UNAVAILABLE");
    this.name = "PortUnavailableError";
  }
}

export class InsufficientFundsError extends Error {
  constructor() {
    super("INSUFFICIENT_FUNDS");
    this.name = "InsufficientFundsError";
  }
}

export class OrderStateError extends Error {
  constructor(message = "ORDER_STATE_INVALID") {
    super(message);
    this.name = "OrderStateError";
  }
}

function dayString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

export function newCircuitId(): string {
  return `FBR-${dayString(new Date()).replaceAll("-", "")}-${randomUUID().slice(0, 6).toUpperCase()}`;
}

export function reservationExpiry(): Date {
  return new Date(Date.now() + RESERVATION_TTL_MS);
}

export async function recordOrderEvent(
  tx: Tx,
  orderId: string,
  actorUserId: string,
  action: string,
  fromStatus: string | null,
  toStatus: string | null,
  note?: string | null,
): Promise<void> {
  await tx.insert(orderEventsTable).values({
    orderId,
    actorUserId,
    action,
    fromStatus,
    toStatus,
    note: note ?? null,
  });
}

async function moveWallet(
  tx: Tx,
  organizationId: string,
  orderId: string | null,
  type: string,
  delta: number,
  actorUserId: string | null,
  note: string,
): Promise<number> {
  const balanceGuard =
    delta < 0 ? sql`${organizationsTable.walletBalance} >= ${-delta}` : undefined;

  const [organization] = await tx
    .update(organizationsTable)
    .set({ walletBalance: sql`${organizationsTable.walletBalance} + ${delta}` })
    .where(and(eq(organizationsTable.id, organizationId), balanceGuard))
    .returning({ balance: organizationsTable.walletBalance });

  if (!organization) throw new InsufficientFundsError();

  await tx.insert(walletTransactionsTable).values({
    organizationId,
    orderId,
    type,
    amount: delta,
    balanceAfter: organization.balance,
    note,
    actorUserId,
  });

  return organization.balance;
}

export async function holdEscrow(
  tx: Tx,
  organizationId: string,
  orderId: string,
  amount: number,
  actorUserId: string,
): Promise<number> {
  if (!REQUIRE_WALLET) return 0;
  return moveWallet(
    tx,
    organizationId,
    orderId,
    "ESCROW_HOLD",
    -Math.abs(amount),
    actorUserId,
    "Port reservation escrow hold",
  );
}

export async function releaseEscrowIfHeld(
  tx: Tx,
  organizationId: string,
  orderId: string,
  amount: number,
  actorUserId: string,
  note: string,
): Promise<void> {
  if (!REQUIRE_WALLET) return;

  const transactions = await tx
    .select({ type: walletTransactionsTable.type })
    .from(walletTransactionsTable)
    .where(eq(walletTransactionsTable.orderId, orderId));
  const held = transactions.some((transaction) => transaction.type === "ESCROW_HOLD");
  const released = transactions.some((transaction) => transaction.type === "ESCROW_RELEASE");
  if (!held || released) return;

  await moveWallet(
    tx,
    organizationId,
    orderId,
    "ESCROW_RELEASE",
    Math.abs(amount),
    actorUserId,
    note,
  );
}

export async function activateOrder(
  tx: Tx,
  order: typeof ordersTable.$inferSelect,
  actorUserId: string,
): Promise<void> {
  const now = new Date();
  const startDate = dayString(now);
  const billingEnd = dayString(addDays(now, 30));
  const dueDate = dayString(addDays(now, 7));

  const [updatedOrder] = await tx
    .update(ordersTable)
    .set({
      status: ORDER_STATUS.ACTIVE,
      activatedAt: now,
      reservationExpiresAt: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(ordersTable.id, order.id),
        eq(ordersTable.status, ORDER_STATUS.INSTALLED_PENDING_QC),
      ),
    )
    .returning();

  if (!updatedOrder) throw new OrderStateError("Order is not awaiting handover acceptance.");

  const [port] = await tx
    .update(portsTable)
    .set({ status: PORT_STATUS.ACTIVE, reservedByIspId: null, reservationExpiresAt: null })
    .where(and(eq(portsTable.id, order.portId), eq(portsTable.status, PORT_STATUS.RESERVED)))
    .returning({ portNumber: portsTable.portNumber });

  if (!port) throw new OrderStateError("Port is no longer reserved for this order.");

  const [subscription] = await tx
    .insert(subscriptionsTable)
    .values({
      ispOrganizationId: order.ispOrganizationId,
      providerOrganizationId: order.providerOrganizationId,
      portId: order.portId,
      monthlyPrice: order.monthlyPrice,
      currency: order.currency,
      status: "active",
      startDate,
      nextBillingDate: billingEnd,
    })
    .returning();

  await tx.insert(invoicesTable).values({
    invoiceNumber: `FBR-${startDate.replaceAll("-", "")}-${randomUUID().slice(0, 6).toUpperCase()}`,
    subscriptionId: subscription.id,
    ispOrganizationId: order.ispOrganizationId,
    providerOrganizationId: order.providerOrganizationId,
    serviceLabel: `${order.circuitId} • Port ${port.portNumber}`,
    amount: order.monthlyPrice,
    currency: order.currency,
    billingStart: startDate,
    billingEnd,
    dueDate,
    status: "unpaid",
  });

  await recordOrderEvent(
    tx,
    order.id,
    actorUserId,
    "accept_handover",
    ORDER_STATUS.INSTALLED_PENDING_QC,
    ORDER_STATUS.ACTIVE,
    "Handover accepted; billing started",
  );
}

export async function cancelOrder(
  tx: Tx,
  order: typeof ordersTable.$inferSelect,
  actorUserId: string,
  note?: string,
): Promise<void> {
  const [updated] = await tx
    .update(ordersTable)
    .set({ status: ORDER_STATUS.CANCELLED, updatedAt: new Date() })
    .where(
      and(
        eq(ordersTable.id, order.id),
        inArray(ordersTable.status, [
          ORDER_STATUS.PORT_RESERVED,
          ORDER_STATUS.TECH_DISPATCHED,
        ]),
      ),
    )
    .returning();

  if (!updated) throw new OrderStateError("Only reserved or dispatched orders can be cancelled.");

  await tx
    .update(portsTable)
    .set({ status: PORT_STATUS.IDLE, reservedByIspId: null, reservationExpiresAt: null })
    .where(and(eq(portsTable.id, order.portId), eq(portsTable.status, PORT_STATUS.RESERVED)));

  await releaseEscrowIfHeld(
    tx,
    order.ispOrganizationId,
    order.id,
    order.monthlyPrice,
    actorUserId,
    note ?? "Order cancelled; escrow released",
  );

  await recordOrderEvent(
    tx,
    order.id,
    actorUserId,
    "cancel",
    order.status,
    ORDER_STATUS.CANCELLED,
    note ?? null,
  );
}

export async function terminateOrder(
  tx: Tx,
  order: typeof ordersTable.$inferSelect,
  actorUserId: string,
  note?: string,
): Promise<void> {
  const [updated] = await tx
    .update(ordersTable)
    .set({ status: ORDER_STATUS.TERMINATED, updatedAt: new Date() })
    .where(and(eq(ordersTable.id, order.id), eq(ordersTable.status, ORDER_STATUS.ACTIVE)))
    .returning();

  if (!updated) throw new OrderStateError("Only active orders can be terminated.");

  await tx
    .update(portsTable)
    .set({ status: PORT_STATUS.IDLE, reservedByIspId: null, reservationExpiresAt: null })
    .where(eq(portsTable.id, order.portId));

  await tx
    .update(subscriptionsTable)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(subscriptionsTable.portId, order.portId),
        eq(subscriptionsTable.ispOrganizationId, order.ispOrganizationId),
        eq(subscriptionsTable.status, "active"),
      ),
    );

  await recordOrderEvent(
    tx,
    order.id,
    actorUserId,
    "terminate",
    ORDER_STATUS.ACTIVE,
    ORDER_STATUS.TERMINATED,
    note ?? null,
  );
}

export async function releaseExpiredReservations(): Promise<number> {
  const now = new Date();
  const expired = await db
    .select({
      id: ordersTable.id,
      portId: ordersTable.portId,
      ispOrganizationId: ordersTable.ispOrganizationId,
      monthlyPrice: ordersTable.monthlyPrice,
    })
    .from(ordersTable)
    .where(
      and(
        eq(ordersTable.status, ORDER_STATUS.PORT_RESERVED),
        lt(ordersTable.reservationExpiresAt, now),
      ),
    );

  for (const order of expired) {
    try {
      await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(ordersTable)
          .set({ status: ORDER_STATUS.EXPIRED, updatedAt: new Date() })
          .where(
            and(
              eq(ordersTable.id, order.id),
              eq(ordersTable.status, ORDER_STATUS.PORT_RESERVED),
            ),
          )
          .returning({ id: ordersTable.id });

        if (!updated) return;

        await tx
          .update(portsTable)
          .set({ status: PORT_STATUS.IDLE, reservedByIspId: null, reservationExpiresAt: null })
          .where(
            and(
              eq(portsTable.id, order.portId),
              eq(portsTable.status, PORT_STATUS.RESERVED),
              eq(portsTable.reservedByIspId, order.ispOrganizationId),
            ),
          );

        await releaseEscrowIfHeld(
          tx,
          order.ispOrganizationId,
          order.id,
          order.monthlyPrice,
          "system",
          "Reservation TTL expired; escrow released",
        );

        await recordOrderEvent(
          tx,
          order.id,
          "system",
          "expire",
          ORDER_STATUS.PORT_RESERVED,
          ORDER_STATUS.EXPIRED,
          `Reservation TTL of ${RESERVATION_TTL_HOURS}h expired`,
        );
      });
    } catch (error) {
      logger.error({ err: error, orderId: order.id }, "Failed to expire reservation");
    }
  }

  return expired.length;
}

export function startReservationExpiry(): void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const count = await releaseExpiredReservations();
      if (count > 0) logger.info({ count }, "Released expired reservations");
    } catch (error) {
      logger.error({ err: error }, "Reservation expiry sweep failed");
    } finally {
      running = false;
    }
  };

  void run();
  const timer = setInterval(run, 60_000);
  timer.unref();
}

export type OrderWithRelations = {
  order: typeof ordersTable.$inferSelect;
  portNumber: number;
  odpName: string;
  odpCode: string;
  providerName: string;
  ispName: string;
};

export function serializeOrder(row: OrderWithRelations) {
  const order = row.order;
  return {
    id: order.id,
    circuitId: order.circuitId,
    status: order.status,
    portId: order.portId,
    portNumber: row.portNumber,
    odpId: order.odpId,
    odpName: row.odpName,
    odpCode: row.odpCode,
    providerName: row.providerName,
    ispName: row.ispName,
    customerName: order.customerName,
    customerAddress: order.customerAddress,
    customerLatitude: order.customerLatitude,
    customerLongitude: order.customerLongitude,
    dropDistanceMeters: order.dropDistanceMeters,
    ontSn: order.ontSn,
    ontMac: order.ontMac,
    wanMode: order.wanMode,
    svlan: order.svlan,
    cvlan: order.cvlan,
    monthlyPrice: order.monthlyPrice,
    currency: order.currency,
    reservationExpiresAt: order.reservationExpiresAt,
    activatedAt: order.activatedAt,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

export type SerializedOrder = ReturnType<typeof serializeOrder>;
