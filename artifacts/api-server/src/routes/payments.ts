import { and, eq } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import { db, fibraInvoicePaymentClaimsTable, invoicesTable } from "@workspace/db";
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

router.post("/invoices/:id/payments", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  if (context.workspace.kind !== "isp") {
    fail(res, 403, "Only the billed ISP workspace can submit a payment.");
    return;
  }
  const invoiceId = req.params.id;
  if (!UUID_RE.test(invoiceId)) {
    fail(res, 400, "A valid invoice id is required.");
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const bankReference = typeof body.bankReference === "string" ? body.bankReference.trim().slice(0, 180) : "";
  if (bankReference.length < 3) {
    fail(res, 400, "Enter the bank transfer reference (at least 3 characters).");
    return;
  }
  const [invoice] = await db
    .select()
    .from(invoicesTable)
    .where(and(eq(invoicesTable.id, invoiceId), eq(invoicesTable.ispOrganizationId, context.workspace.id)))
    .limit(1);
  if (!invoice) {
    fail(res, 404, "Invoice not found in this workspace.");
    return;
  }
  if (invoice.status === "paid") {
    fail(res, 409, "This invoice is already paid.");
    return;
  }
  try {
    const [claim] = await db
      .insert(fibraInvoicePaymentClaimsTable)
      .values({
        invoiceId,
        payerOrganizationId: context.workspace.id,
        paymentMode: "bank_transfer",
        amount: invoice.amount,
        currency: invoice.currency,
        bankReference,
        submittedByUserId: context.user.id,
      })
      .returning();
    res.status(201).json(claim);
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      fail(res, 409, "A payment is already pending review for this invoice.");
      return;
    }
    throw error;
  }
});

export default router;
