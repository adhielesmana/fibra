export type InvoicePaymentClaimStatus = "pending" | "confirmed" | "rejected";
export type InvoicePaymentNotificationStatus = "pending" | "sending" | "failed" | "sent";

export function canReviewInvoicePaymentClaim(status: string): boolean {
  return status === "pending";
}

export function canRetryInvoicePaymentNotification(
  claimStatus: string,
  notificationStatus: string,
): boolean {
  return claimStatus !== "pending" && notificationStatus === "failed";
}

export function invoicePaymentNotificationRetryReset() {
  return {
    status: "pending" as const,
    attemptCount: 0,
    lastAttemptAt: null,
    nextAttemptAt: null,
    sentAt: null,
  };
}

export function invoicePaymentNotificationSent(now: Date) {
  return {
    status: "sent" as const,
    deliveryErrorCode: null,
    sentAt: now,
    nextAttemptAt: null,
    retryLimitAlertOpen: false,
  };
}

export function invoicePaymentNotificationFailure(
  now: Date,
  attemptCount: number,
  error: unknown,
  retryLimitAlertOpen = false,
) {
  const knownErrors = [
    "no_verified_recipients",
    "review_not_found",
    "invoice_not_found",
    "Email delivery is not configured.",
  ];
  const errorCode = error instanceof Error && knownErrors.includes(error.message)
    ? error.message === "Email delivery is not configured."
      ? "email_not_configured"
      : error.message
    : "email_delivery_failed";
  const retryMinutes = Math.min(5 * 2 ** Math.max(0, attemptCount - 1), 360);

  return {
    status: "failed" as const,
    deliveryErrorCode: errorCode,
    nextAttemptAt: attemptCount < 5
      ? new Date(now.getTime() + retryMinutes * 60_000)
      : null,
    retryLimitAlertOpen: retryLimitAlertOpen || attemptCount >= 5,
  };
}
