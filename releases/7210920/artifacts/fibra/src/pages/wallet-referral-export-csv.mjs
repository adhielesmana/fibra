export const walletTopupCsvHeaders = Object.freeze([
  "topup_id", "workspace_id", "workspace", "workspace_kind", "amount", "currency",
  "bank_reference", "review_status", "submitted_by_user_id", "submitted_at",
  "reviewed_by_user_id", "reviewed_at", "review_note", "ledger_transaction_id",
  "ledger_reference",
]);

export const walletLedgerCsvHeaders = Object.freeze([
  "ledger_entry_id", "workspace_id", "workspace", "workspace_kind", "transaction_type",
  "amount", "currency", "balance_after", "held_balance_after", "reference",
  "actor_user_id", "idempotency_key", "order_id", "created_at",
]);

export const referralRewardCsvHeaders = Object.freeze([
  "referral_id", "referrer_workspace_id", "referrer_workspace", "referrer_workspace_kind",
  "referred_workspace_id", "referred_workspace", "referred_workspace_kind", "referral_code",
  "reward_amount", "currency", "reward_status", "first_payment_status",
  "first_payment_reference", "first_payment_at", "ledger_transaction_id",
  "ledger_credit_reference", "ledger_credit_amount", "ledger_credit_created_at", "created_at",
]);

export function csvDate(value) {
  if (value === null || value === undefined || value === "") return "";
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

export function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (typeof value !== "number" && /^[\s\u0000-\u001f\ufeff]*[=+\-@]/u.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replaceAll('"', '""')}"`;
}

export function serializeCsv(headers, rows) {
  return [headers, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
}

export function mapWalletTopupRows(topups) {
  return topups.map(topup => [
    topup.id, topup.organizationId, topup.organizationName, topup.organizationKind,
    topup.amount, topup.currency, topup.bankReference, topup.status, topup.submittedByUserId,
    csvDate(topup.submittedAt), topup.reviewedByUserId, csvDate(topup.reviewedAt),
    topup.reviewNote, topup.ledgerTransactionId, topup.ledgerReference,
  ]);
}

export function mapWalletLedgerRows(entries) {
  return entries.map(entry => [
    entry.id, entry.organizationId, entry.organizationName, entry.organizationKind,
    entry.type, entry.amount, entry.currency, entry.balanceAfter, entry.heldBalanceAfter,
    entry.reference, entry.actorUserId, entry.idempotencyKey, entry.orderId, csvDate(entry.createdAt),
  ]);
}

export function mapReferralRewardRows(referrals) {
  return referrals.map(referral => [
    referral.id, referral.referrerOrganizationId, referral.referrerWorkspaceName,
    referral.referrerWorkspaceKind, referral.referredOrganizationId, referral.referredWorkspaceName,
    referral.referredWorkspaceKind, referral.referralCode, referral.rewardAmount, referral.currency,
    referral.status, referral.firstPaymentStatus, referral.firstPaymentReference,
    csvDate(referral.firstPaymentAt), referral.rewardLedgerTransactionId,
    referral.ledgerCreditReference, referral.ledgerCreditAmount,
    csvDate(referral.ledgerCreditCreatedAt), csvDate(referral.createdAt),
  ]);
}
