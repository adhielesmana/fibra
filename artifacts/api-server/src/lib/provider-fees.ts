export type ProviderFeeReceivable = {
  invoiceId: string;
  providerOrganizationId: string;
  invoiceAmount: number;
  commissionBps: number;
  feeAmount: number;
  currency: string;
};

const paidInvoiceImmutableFields = [
  "invoiceNumber",
  "subscriptionId",
  "ispOrganizationId",
  "providerOrganizationId",
  "amount",
  "currency",
  "paymentMode",
  "paymentBankName",
  "paymentAccountName",
  "paymentAccountNumber",
] as const;

export function getPaidInvoiceImmutableChanges(
  currentStatus: string,
  currentInvoice: object,
  patch: Record<string, unknown>,
): string[] {
  if (currentStatus !== "paid" && patch.status !== "paid") return [];

  const invoice = currentInvoice as Record<string, unknown>;
  return paidInvoiceImmutableFields.filter(
    (field) => field in patch && patch[field] !== invoice[field],
  );
}

export function createProviderFeeReceivable(
  invoice: {
    id: string;
    providerOrganizationId: string;
    amount: number;
    currency: string;
    paymentMode: string;
  },
  commissionBps: number,
): ProviderFeeReceivable | null {
  if (!Number.isFinite(invoice.amount) || invoice.amount < 0) {
    throw new RangeError("Invoice amount must be a finite, non-negative number.");
  }
  if (!Number.isInteger(commissionBps) || commissionBps < 0) {
    throw new RangeError("Commission rate must be a non-negative whole number of basis points.");
  }
  if (invoice.paymentMode !== "direct_to_provider") return null;

  const feeAmount = Math.round(invoice.amount * commissionBps / 10_000 * 100) / 100;
  if (feeAmount <= 0) return null;

  return {
    invoiceId: invoice.id,
    providerOrganizationId: invoice.providerOrganizationId,
    invoiceAmount: invoice.amount,
    commissionBps,
    feeAmount,
    currency: invoice.currency,
  };
}

export function invoiceStatusAfterPaymentReview(
  currentStatus: string,
  invoicePaymentMode: string,
  claimPaymentMode: string,
  decision: "confirmed" | "rejected",
): string | null {
  if (currentStatus === "paid" || invoicePaymentMode !== claimPaymentMode) return null;
  return decision === "confirmed" ? "paid" : currentStatus;
}

export function canManuallyChangeInvoiceStatus(currentStatus: string, nextStatus: string): boolean {
  return currentStatus !== "paid" || nextStatus === "paid";
}

export function canSubmitProviderFeePayment(receivableStatus: string): boolean {
  return receivableStatus === "outstanding";
}

export function canSubmitProviderFeeDispute(receivableStatus: string): boolean {
  return receivableStatus === "outstanding";
}

export function providerFeeDisputeResolution(
  disputeStatus: string,
  receivableStatus: string,
  resolution: "upheld" | "dismissed",
): { disputeStatus: "resolved"; receivableStatus: "waived" | "outstanding" } | null {
  if (disputeStatus !== "pending" || receivableStatus !== "disputed") return null;
  return {
    disputeStatus: "resolved",
    receivableStatus: resolution === "upheld" ? "waived" : "outstanding",
  };
}

export function providerFeePaymentReviewTransition(
  claimStatus: string,
  receivableStatus: string,
  decision: "confirmed" | "rejected",
): { claimStatus: "confirmed" | "rejected"; receivableStatus: "paid" | "outstanding" } | null {
  if (claimStatus !== "pending" || receivableStatus !== "payment_pending") return null;
  return {
    claimStatus: decision,
    receivableStatus: decision === "confirmed" ? "paid" : "outstanding",
  };
}
