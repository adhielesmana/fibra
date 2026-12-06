import { desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { db, organizationsTable, walletTransactionsTable } from "@workspace/db";
import { sessionUser } from "../lib/auth";
import { getWorkspaceForUser } from "../lib/fibra-data";

const router: IRouter = Router();

router.get("/wallet", async (req, res): Promise<void> => {
  const user = sessionUser(res);
  if (!user) {
    res.status(401).json({ error: "Sign in to continue." });
    return;
  }
  const workspace = await getWorkspaceForUser(user.id);
  if (!workspace) {
    res.status(403).json({ error: "Create a Fibra workspace before continuing." });
    return;
  }

  const [organization] = await db
    .select({ balance: organizationsTable.walletBalance })
    .from(organizationsTable)
    .where(eq(organizationsTable.id, workspace.id))
    .limit(1);

  const transactions = await db
    .select()
    .from(walletTransactionsTable)
    .where(eq(walletTransactionsTable.organizationId, workspace.id))
    .orderBy(desc(walletTransactionsTable.createdAt))
    .limit(100);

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
  });
});

export default router;
