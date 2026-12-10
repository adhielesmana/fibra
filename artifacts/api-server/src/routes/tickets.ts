import { randomUUID } from "node:crypto";
import { and, desc, eq, or } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import { db, fibraTicketsTable, ordersTable } from "@workspace/db";
import { sessionUser } from "../lib/auth";
import { getWorkspaceForUser } from "../lib/fibra-data";

const router: IRouter = Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

async function currentWorkspace(req: Request, res: Response) {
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
  return { user, workspace };
}

function stringValue(value: unknown, maxLength = 500): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

router.get("/tickets", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const rows = await db
    .select()
    .from(fibraTicketsTable)
    .where(
      or(
        eq(fibraTicketsTable.openedByOrganizationId, context.workspace.id),
        eq(fibraTicketsTable.providerOrganizationId, context.workspace.id),
      ),
    )
    .orderBy(desc(fibraTicketsTable.createdAt));
  res.json(rows);
});

router.post("/tickets", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const body = req.body as Record<string, unknown> | null;
  const orderId = stringValue(body?.orderId, 64);
  const title = stringValue(body?.title, 180);
  const description = stringValue(body?.description, 4000);
  const severity = stringValue(body?.severity, 2) ?? "P2";
  if (!orderId || !title || !description || !["P1", "P2", "P3"].includes(severity)) {
    fail(res, 400, "Provide a circuit, title, description, and P1/P2/P3 severity.");
    return;
  }
  if (!UUID_RE.test(orderId)) {
    fail(res, 400, "Provide a valid circuit id.");
    return;
  }
  const [order] = await db
    .select({ id: ordersTable.id, providerOrganizationId: ordersTable.providerOrganizationId })
    .from(ordersTable)
    .where(
      and(
        eq(ordersTable.id, orderId),
        or(
          eq(ordersTable.providerOrganizationId, context.workspace.id),
          eq(ordersTable.ispOrganizationId, context.workspace.id),
        ),
      ),
    )
    .limit(1);
  if (!order) {
    fail(res, 404, "Active circuit not found in this workspace.");
    return;
  }
  const hours = severity === "P1" ? 4 : severity === "P2" ? 12 : 48;
  const [ticket] = await db
    .insert(fibraTicketsTable)
    .values({
      ticketNumber: `FBR-T-${randomUUID().slice(0, 8).toUpperCase()}`,
      orderId,
      openedByOrganizationId: context.workspace.id,
      providerOrganizationId: order.providerOrganizationId,
      severity,
      title,
      description,
      slaDeadlineAt: new Date(Date.now() + hours * 60 * 60 * 1000),
    })
    .returning();
  res.status(201).json(ticket);
});

export default router;
