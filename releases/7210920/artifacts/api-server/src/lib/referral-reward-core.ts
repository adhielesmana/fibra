import { shouldRewardReferral } from "./referral-policy";

export interface ReferralRewardRecord {
  id: string;
  referrerOrganizationId: string;
  status: string;
  rewardAmount: number;
}

export interface ReferralRewardWallet {
  balance: number;
  heldBalance: number;
}

export interface ReferralRewardTransaction {
  lockReferral(referredOrganizationId: string): Promise<ReferralRewardRecord | null>;
  lockWallet(referrerOrganizationId: string): Promise<ReferralRewardWallet | null>;
  creditWallet(input: {
    referralId: string;
    organizationId: string;
    amount: number;
    balance: number;
    heldBalance: number;
    actorUserId: string;
    reference: string;
  }): Promise<string | null>;
  markRewarded(input: {
    referralId: string;
    paidAt: Date;
    paymentReference: string;
    ledgerTransactionId: string | null;
  }): Promise<void>;
}

export async function awardFirstPaymentReferral(
  tx: ReferralRewardTransaction,
  referredOrganizationId: string,
  actorUserId: string,
  paymentReference: string,
  paidAt: Date,
  paymentConfirmed: boolean,
): Promise<boolean> {
  const referral = await tx.lockReferral(referredOrganizationId);
  if (!referral || !shouldRewardReferral(referral.status, paymentConfirmed)) return false;

  let ledgerTransactionId: string | null = null;
  if (referral.rewardAmount > 0) {
    const wallet = await tx.lockWallet(referral.referrerOrganizationId);
    if (!wallet) throw new Error("Referral wallet could not be initialized.");
    ledgerTransactionId = await tx.creditWallet({
      referralId: referral.id,
      organizationId: referral.referrerOrganizationId,
      amount: referral.rewardAmount,
      balance: wallet.balance + referral.rewardAmount,
      heldBalance: wallet.heldBalance,
      actorUserId,
      reference: `Referral reward · ${paymentReference}`,
    });
  }

  await tx.markRewarded({
    referralId: referral.id,
    paidAt,
    paymentReference: paymentReference.slice(0, 180),
    ledgerTransactionId,
  });
  return true;
}
