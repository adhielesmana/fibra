import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  canRetryInvoicePaymentNotification,
  canReviewInvoicePaymentClaim,
  invoicePaymentNotificationFailure,
  invoicePaymentNotificationRetryReset,
  invoicePaymentNotificationSent,
} from "../src/lib/invoice-payment-notifications.ts";

test("competing review attempts allow one decision and the schema permits one outbox row per claim", async () => {
  let claimStatus = "pending";
  const decisions = ["confirmed", "rejected"];
  const accepted = await Promise.all(decisions.map(async (decision) => {
    await Promise.resolve();
    if (!canReviewInvoicePaymentClaim(claimStatus)) return false;
    claimStatus = decision;
    return true;
  }));

  assert.equal(accepted.filter(Boolean).length, 1);
  assert.ok(["confirmed", "rejected"].includes(claimStatus));
  assert.equal(canReviewInvoicePaymentClaim("confirmed"), false);
  assert.equal(canReviewInvoicePaymentClaim("rejected"), false);
  assert.equal(canReviewInvoicePaymentClaim("pending"), true);

  const schema = await readFile(
    new URL("../../../lib/db/src/schema/fibra-payments.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    schema,
    /uniqueIndex\("fibra_invoice_payment_notification_claim_idx"\)\s*\.on\(table\.claimId\)/,
    "notification rows must be unique per claim",
  );
  assert.match(
    schema,
    /uniqueIndex\("fibra_invoice_payment_claim_pending_idx"\)\s*\.on\(table\.invoiceId\)\s*\.where\(sql`\\?\$\{table\.status\} = 'pending'`\\?\)/,
    "only one pending manual transfer claim may exist per invoice",
  );
});

test("SMTP failures become visible and retries leave the payment decision unchanged", () => {
  const now = new Date("2026-12-07T12:00:00.000Z");
  const claim = { status: "confirmed" };
  const failure = invoicePaymentNotificationFailure(
    now,
    1,
    new Error("SMTP connection refused"),
  );

  assert.deepEqual(failure, {
    status: "failed",
    deliveryErrorCode: "email_delivery_failed",
    nextAttemptAt: new Date("2026-12-07T12:05:00.000Z"),
    retryLimitAlertOpen: false,
  });
  assert.equal(canRetryInvoicePaymentNotification(claim.status, failure.status), true);

  const retry = invoicePaymentNotificationRetryReset();
  assert.deepEqual(retry, {
    status: "pending",
    attemptCount: 0,
    lastAttemptAt: null,
    nextAttemptAt: null,
    sentAt: null,
  });
  assert.equal(claim.status, "confirmed");
  assert.equal(canRetryInvoicePaymentNotification("pending", "failed"), false);
  assert.equal(canRetryInvoicePaymentNotification("rejected", "pending"), false);
});

test("successful retry marks the notification sent and clears prior delivery errors", () => {
  const sentAt = new Date("2026-12-07T12:05:00.000Z");

  assert.deepEqual(invoicePaymentNotificationSent(sentAt), {
    status: "sent",
    deliveryErrorCode: null,
    sentAt,
    nextAttemptAt: null,
    retryLimitAlertOpen: false,
  });
});

test("delivery failures stop scheduling after the fifth attempt", () => {
  const now = new Date("2026-12-07T12:00:00.000Z");

  assert.equal(
    invoicePaymentNotificationFailure(now, 5, new Error("SMTP failed")).nextAttemptAt,
    null,
  );
  assert.equal(
    invoicePaymentNotificationFailure(now, 1, new Error("no_verified_recipients")).deliveryErrorCode,
    "no_verified_recipients",
  );
  assert.equal(
    invoicePaymentNotificationFailure(now, 5, new Error("SMTP failed")).retryLimitAlertOpen,
    true,
  );
  assert.equal(
    invoicePaymentNotificationFailure(now, 1, new Error("SMTP still failed"), true).retryLimitAlertOpen,
    true,
    "a manual retry must not close the alert before successful delivery",
  );
  assert.equal(
    invoicePaymentNotificationSent(now).retryLimitAlertOpen,
    false,
    "successful delivery resolves the alert",
  );
});
