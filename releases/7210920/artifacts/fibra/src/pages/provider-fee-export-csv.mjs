export const feeReceivableCsvHeaders = Object.freeze([
  "receivable_id", "provider", "invoice_number", "invoice_id", "invoice_amount",
  "commission_fee_amount", "currency", "captured_commission_rate_bps",
  "captured_commission_rate_percent", "receivable_status", "transfer_references",
  "latest_payment_status", "latest_payment_submitted_at", "latest_payment_reviewed_at",
  "paid_at", "created_at",
]);

export const feePaymentReviewCsvHeaders = Object.freeze([
  "payment_claim_id", "provider", "invoice_number", "invoice_id", "invoice_amount",
  "commission_fee_amount", "claimed_transfer_amount", "currency",
  "captured_commission_rate_bps", "captured_commission_rate_percent",
  "receivable_status", "review_status", "transfer_reference", "submitted_at",
  "reviewed_at", "reviewed_by_user_id", "review_note",
]);

export function csvDate(value) {
  if (value === null || value === undefined || value === "") return "";
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

export function commissionRatePercent(basisPoints) {
  if (basisPoints === null || basisPoints === undefined || basisPoints === "") return "";
  const value = Number(basisPoints);
  return Number.isFinite(value) ? (value / 100).toFixed(2) : "";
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

function compareSubmittedAtDescending(left, right) {
  const leftTime = new Date(String(left?.submittedAt ?? "")).getTime();
  const rightTime = new Date(String(right?.submittedAt ?? "")).getTime();
  const safeLeftTime = Number.isNaN(leftTime) ? Number.NEGATIVE_INFINITY : leftTime;
  const safeRightTime = Number.isNaN(rightTime) ? Number.NEGATIVE_INFINITY : rightTime;
  return safeRightTime - safeLeftTime;
}

export function mapFeeReceivableRows(receivables, paymentClaims) {
  const claimsByReceivable = new Map();
  for (const claim of paymentClaims) {
    const key = String(claim.receivableId ?? "");
    const claims = claimsByReceivable.get(key) ?? [];
    claims.push(claim);
    claimsByReceivable.set(key, claims);
  }

  return receivables.map(fee => {
    const claims = (claimsByReceivable.get(String(fee.id)) ?? [])
      .slice()
      .sort(compareSubmittedAtDescending);
    const latest = claims[0];
    return [
      fee.id, fee.providerName, fee.invoiceNumber, fee.invoiceId, fee.invoiceAmount,
      fee.feeAmount, fee.currency, fee.commissionBps, commissionRatePercent(fee.commissionBps),
      fee.status, claims.map(claim => claim.bankReference).filter(Boolean).join(" | "),
      latest?.status, csvDate(latest?.submittedAt), csvDate(latest?.reviewedAt),
      csvDate(fee.paidAt), csvDate(fee.createdAt),
    ];
  });
}

export function mapFeePaymentReviewRows(paymentClaims, receivables) {
  const receivableById = new Map(receivables.map(fee => [String(fee.id), fee]));
  return paymentClaims.map(claim => {
    const fee = receivableById.get(String(claim.receivableId));
    return [
      claim.id, fee?.providerName, fee?.invoiceNumber, fee?.invoiceId, fee?.invoiceAmount,
      fee?.feeAmount, claim.amount, claim.currency ?? fee?.currency, fee?.commissionBps,
      commissionRatePercent(fee?.commissionBps), fee?.status, claim.status, claim.bankReference,
      csvDate(claim.submittedAt), csvDate(claim.reviewedAt), claim.reviewedByUserId ?? "",
      claim.reviewNote ?? "",
    ];
  });
}
