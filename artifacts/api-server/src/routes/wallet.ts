import { desc, eq } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  fibraPlatformPaymentSettingsTable,
  fibraWalletTopupsTable,
  organizationsTable,
  walletTransactionsTable,
} from "@workspace/db";
import { sessionUser } from "../lib/auth";
import { getWorkspaceForUser } from "../lib/fibra-data";

const router: IRouter = Router();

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

router.get("/wallet", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;

  const [organization] = await db
    .select({ balance: organizationsTable.walletBalance })
    .from(organizationsTable)
    .where(eq(organizationsTable.id, context.workspace.id))
    .limit(1);

  const [transactions, topUps, platform] = await Promise.all([
    db
      .select()
      .from(walletTransactionsTable)
      .where(eq(walletTransactionsTable.organizationId, context.workspace.id))
      .orderBy(desc(walletTransactionsTable.createdAt))
      .limit(100),
    db
      .select()
      .from(fibraWalletTopupsTable)
      .where(eq(fibraWalletTopupsTable.organizationId, context.workspace.id))
      .orderBy(desc(fibraWalletTopupsTable.submittedAt))
      .limit(100),
    db
      .select()
      .from(fibraPlatformPaymentSettingsTable)
      .where(eq(fibraPlatformPaymentSettingsTable.id, "global"))
      .limit(1),
  ]);

  const instructions =
    platform[0]?.bankName && platform[0]?.bankAccountName && platform[0]?.bankAccountNumber
      ? {
          bankName: platform[0].bankName,
          accountName: platform[0].bankAccountName,
          accountNumber: platform[0].bankAccountNumber,
        }
      : null;

  res.json({
    balance: organization?.balance ?? 0,
    currency: "IDR",
    transactions: transactions.map((transaction) => ({
      id: transaction.id,
      orderId: transaction.orderId,
      type: transaction.type,
      amount: transaction.amount,
      balanceAfter: transaction.balanceAfter,
      note: transaction.note,
      createdAt: transaction.createdAt,
    })),
    topUps: topUps.map((t) => ({
      id: t.id,
      amount: t.amount,
      currency: t.currency,
      bankReference: t.bankReference,
      status: t.status,
      submittedAt: t.submittedAt,
      reviewedAt: t.reviewedAt,
      reviewNote: t.reviewNote,
    })),
    paymentInstructions: instructions,
  });
});

router.post("/wallet/topups", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  if (context.workspace.role !== "owner" && context.workspace.role !== "admin") {
    fail(res, 403, "Only workspace owners or admins can submit top-ups.");
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const amount = typeof body.amount === "number" ? body.amount : Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000) {
    fail(res, 400, "Enter a positive IDR amount.");
    return;
  }
  const bankReference = typeof body.bankReference === "string" ? body.bankReference.trim().slice(0, 180) : "";
  if (bankReference.length < 3) {
    fail(res, 400, "Enter the bank transfer reference (at least 3 characters).");
    return;
  }
  try {
    const [topup] = await db
      .insert(fibraWalletTopupsTable)
      .values({
        organizationId: context.workspace.id,
        amount,
        bankReference,
        submittedByUserId: context.user.id,
      })
      .returning();
    res.status(201).json(topup);
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      fail(res, 409, "A top-up with this bank reference already exists.");
      return;
    }
    throw error;
  }
});

export default router;
