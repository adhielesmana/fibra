export type ReferredWorkspaceKind = "isp" | "provider";

export function referralRewardForWorkspaceKind(
  kind: ReferredWorkspaceKind,
  settings: { ispRewardAmount?: number | null; providerRewardAmount?: number | null } | undefined,
): number {
  return kind === "provider"
    ? settings?.providerRewardAmount ?? 0
    : settings?.ispRewardAmount ?? 0;
}

export function availableWalletBalanceAfterCharge(
  balance: number,
  heldBalance: number,
  charge: number,
): number | null {
  if (![balance, heldBalance, charge].every(Number.isFinite)) return null;
  if (charge <= 0 || heldBalance < 0 || balance - heldBalance < charge) return null;
  return balance - charge;
}

export function shouldRewardReferral(status: string, paymentConfirmed: boolean): boolean {
  return status === "pending" && paymentConfirmed;
}
