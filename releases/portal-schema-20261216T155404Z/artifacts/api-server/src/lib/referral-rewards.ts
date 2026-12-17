import type { NodePgTransaction } from "drizzle-orm/node-postgres";
import type { ExtractTablesWithRelations } from "drizzle-orm";
import { and, eq } from "drizzle-orm";
import * as schema from "@workspace/db/schema";
import {
  fibraLedgerTransactionsTable,
  fibraReferralsTable,
  fibraWalletAccountsTable,
} from "@workspace/db";
import { awardFirstPaymentReferral } from "./referral-reward-core";

type DbTransaction = NodePgTransaction<typeof schema, ExtractTablesWithRelations<typeof schema>>;

export async function awardReferralOnFirstPayment(
  tx: DbTransaction,
  referredOrganizationId: string,
  actorUserId: string,
  paymentReference: string,
  paidAt = new Date(),
): Promise<boolean> {
  return awardFirstPaymentReferral({
    async lockReferral(referredOrgId) {
      const [referral] = await tx.select().from(fibraReferralsTable)
        .where(eq(fibraReferralsTable.referredOrganizationId, referredOrgId))
        .for("update")
        .limit(1);
      return referral ?? null;
    },
    async lockWallet(referrerOrganizationId) {
      await tx.insert(fibraWalletAccountsTable)
        .values({ organizationId: referrerOrganizationId })
        .onConflictDoNothing();
      const [wallet] = await tx.select().from(fibraWalletAccountsTable)
        .where(eq(fibraWalletAccountsTable.organizationId, referrerOrganizationId))
        .for("update")
        .limit(1);
      return wallet ?? null;
    },
    async creditWallet(input) {
      await tx.update(fibraWalletAccountsTable)
        .set({ balance: input.balance, updatedAt: paidAt })
        .where(eq(fibraWalletAccountsTable.organizationId, input.organizationId));
      const [entry] = await tx.insert(fibraLedgerTransactionsTable).values({
        organizationId: input.organizationId,
        type: "REFERRAL_CREDIT",
        amount: input.amount,
        balanceAfter: input.balance,
        heldBalanceAfter: input.heldBalance,
        reference: input.reference,
        actorUserId: input.actorUserId,
        idempotencyKey: `referral:first-payment:${input.referralId}`,
      }).returning({ id: fibraLedgerTransactionsTable.id });
      return entry?.id ?? null;
    },
    async markRewarded(input) {
      await tx.update(fibraReferralsTable).set({
        status: "rewarded",
        firstPaymentAt: input.paidAt,
        firstPaymentReference: input.paymentReference,
        rewardLedgerTransactionId: input.ledgerTransactionId,
      }).where(eq(fibraReferralsTable.id, input.referralId));
    },
  }, referredOrganizationId, actorUserId, paymentReference, paidAt, true);
}
