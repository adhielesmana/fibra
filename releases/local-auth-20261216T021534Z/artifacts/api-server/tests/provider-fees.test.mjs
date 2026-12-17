import assert from "node:assert/strict";
import test from "node:test";
import {
  canManuallyChangeInvoiceStatus,
  getPaidInvoiceImmutableChanges,
  canSubmitProviderFeePayment,
  canSubmitProviderFeeDispute,
  createProviderFeeReceivable,
  invoiceStatusAfterPaymentReview,
  providerFeeDisputeResolution,
  providerFeePaymentReviewTransition,
} from "../src/lib/provider-fees.ts";

const directInvoice = {
  id: "invoice-1",
  providerOrganizationId: "provider-1",
  amount: 1.37,
  currency: "IDR",
  paymentMode: "direct_to_provider",
};

const paidInvoice = {
  invoiceNumber: "INV-100",
  subscriptionId: "subscription-1",
  ispOrganizationId: "isp-1",
  providerOrganizationId: "provider-1",
  amount: 1000,
  currency: "IDR",
  paymentMode: "direct_to_provider",
  paymentBankName: "Example Bank",
  paymentAccountName: "Provider Account",
  paymentAccountNumber: "123456",
  serviceLabel: "Internet service",
  billingStart: "2026-12-01",
  billingEnd: "2026-12-31",
  dueDate: "2027-01-01",
};

test("blocks changes to paid invoice payment, recipient, and ownership fields", () => {
  assert.deepEqual(
    getPaidInvoiceImmutableChanges("paid", paidInvoice, {
      amount: 1200,
      currency: "USD",
      providerOrganizationId: "provider-2",
      ispOrganizationId: "isp-2",
      subscriptionId: "subscription-2",
      invoiceNumber: "INV-101",
      paymentMode: "fibra_managed",
      paymentBankName: "Other Bank",
      paymentAccountName: "Other Account",
      paymentAccountNumber: "654321",
    }),
    [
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
    ],
  );
});

test("allows safe descriptive and scheduling edits on paid invoices", () => {
  assert.deepEqual(
    getPaidInvoiceImmutableChanges("paid", paidInvoice, {
      serviceLabel: "Updated service description",
      billingStart: "2026-11-01",
      billingEnd: "2026-11-30",
      dueDate: "2027-01-15",
      amount: paidInvoice.amount,
      paymentAccountNumber: paidInvoice.paymentAccountNumber,
    }),
    [],
  );
});

test("allows payment-linked field changes before an invoice is paid", () => {
  assert.deepEqual(
    getPaidInvoiceImmutableChanges("unpaid", paidInvoice, {
      amount: 1200,
      currency: "USD",
      providerOrganizationId: "provider-2",
      paymentAccountNumber: "654321",
    }),
    [],
  );
});

test("blocks payment-linked edits in the same update that marks an invoice paid", () => {
  assert.deepEqual(
    getPaidInvoiceImmutableChanges("unpaid", paidInvoice, {
      status: "paid",
      amount: 1200,
    }),
    ["amount"],
  );
});

test("rounds the basis-point fee to cents and snapshots the configured rate", () => {
  const receivable = createProviderFeeReceivable(directInvoice, 500);

  assert.deepEqual(receivable, {
    invoiceId: "invoice-1",
    providerOrganizationId: "provider-1",
    invoiceAmount: 1.37,
    commissionBps: 500,
    feeAmount: 0.07,
    currency: "IDR",
  });
});

test("rounds a half-cent commission down according to Math.round", () => {
  const receivable = createProviderFeeReceivable({ ...directInvoice, amount: 1.23 }, 500);

  assert.equal(receivable?.feeAmount, 0.06);
});

test("does not create receivables for Fibra-managed invoices", () => {
  const receivable = createProviderFeeReceivable(
    { ...directInvoice, paymentMode: "fibra_managed" },
    500,
  );

  assert.equal(receivable, null);
});

test("does not create receivables when the configured commission is zero", () => {
  assert.equal(createProviderFeeReceivable(directInvoice, 0), null);
});

test("keeps a direct invoice unpaid on rejection and pays it only on confirmation", () => {
  assert.equal(
    invoiceStatusAfterPaymentReview("unpaid", "direct_to_provider", "direct_to_provider", "rejected"),
    "unpaid",
  );
  assert.equal(
    invoiceStatusAfterPaymentReview("unpaid", "direct_to_provider", "direct_to_provider", "confirmed"),
    "paid",
  );
  assert.equal(
    invoiceStatusAfterPaymentReview("unpaid", "direct_to_provider", "fibra_managed", "confirmed"),
    null,
  );
});

test("Fibra-managed invoices are paid only after a matching manual confirmation", () => {
  assert.equal(
    invoiceStatusAfterPaymentReview("unpaid", "fibra_managed", "fibra_managed", "rejected"),
    "unpaid",
  );
  assert.equal(
    invoiceStatusAfterPaymentReview("unpaid", "fibra_managed", "fibra_managed", "confirmed"),
    "paid",
  );
  assert.equal(
    invoiceStatusAfterPaymentReview("unpaid", "fibra_managed", "direct_to_provider", "confirmed"),
    null,
  );
});

test("a manually confirmed invoice cannot be paid again by a duplicate review", () => {
  assert.equal(
    invoiceStatusAfterPaymentReview("paid", "fibra_managed", "fibra_managed", "confirmed"),
    null,
  );
  assert.equal(
    invoiceStatusAfterPaymentReview("paid", "direct_to_provider", "direct_to_provider", "confirmed"),
    null,
  );
});

test("a provider-confirmed invoice cannot be manually reopened", () => {
  const confirmedStatus = invoiceStatusAfterPaymentReview(
    "unpaid",
    "direct_to_provider",
    "direct_to_provider",
    "confirmed",
  );

  assert.equal(confirmedStatus, "paid");
  assert.equal(canManuallyChangeInvoiceStatus(confirmedStatus, "unpaid"), false);
  assert.equal(canManuallyChangeInvoiceStatus(confirmedStatus, "overdue"), false);
  assert.equal(canManuallyChangeInvoiceStatus(confirmedStatus, "draft"), false);
  assert.equal(canManuallyChangeInvoiceStatus(confirmedStatus, "paid"), true);
});

test("manual status changes remain available before an invoice is paid", () => {
  assert.equal(canManuallyChangeInvoiceStatus("unpaid", "overdue"), true);
  assert.equal(canManuallyChangeInvoiceStatus("unpaid", "paid"), true);
});

test("allows resubmission after rejection restores the receivable to outstanding", () => {
  const rejected = providerFeePaymentReviewTransition("pending", "payment_pending", "rejected");

  assert.deepEqual(rejected, { claimStatus: "rejected", receivableStatus: "outstanding" });
  assert.equal(canSubmitProviderFeePayment(rejected.receivableStatus), true);
  assert.equal(canSubmitProviderFeePayment("disputed"), false);
  assert.equal(canSubmitProviderFeePayment("waived"), false);
  assert.equal(canSubmitProviderFeePayment("payment_pending"), false);
  assert.equal(canSubmitProviderFeePayment("paid"), false);
});

test("moves a confirmed fee payment to paid", () => {
  assert.deepEqual(
    providerFeePaymentReviewTransition("pending", "payment_pending", "confirmed"),
    { claimStatus: "confirmed", receivableStatus: "paid" },
  );
});

test("only outstanding commission receivables can be disputed", () => {
  assert.equal(canSubmitProviderFeeDispute("outstanding"), true);
  assert.equal(canSubmitProviderFeeDispute("disputed"), false);
  assert.equal(canSubmitProviderFeeDispute("payment_pending"), false);
  assert.equal(canSubmitProviderFeeDispute("paid"), false);
});

test("upholding a dispute waives the fee and dismissing it restores the balance", () => {
  assert.deepEqual(providerFeeDisputeResolution("pending", "disputed", "upheld"), {
    disputeStatus: "resolved",
    receivableStatus: "waived",
  });
  assert.deepEqual(providerFeeDisputeResolution("pending", "disputed", "dismissed"), {
    disputeStatus: "resolved",
    receivableStatus: "outstanding",
  });
  assert.equal(providerFeeDisputeResolution("resolved", "outstanding", "dismissed"), null);
  assert.equal(providerFeeDisputeResolution("pending", "payment_pending", "upheld"), null);
});

test("rejects repeated reviews after either decision", () => {
  assert.equal(providerFeePaymentReviewTransition("rejected", "outstanding", "confirmed"), null);
  assert.equal(providerFeePaymentReviewTransition("confirmed", "paid", "rejected"), null);
  assert.equal(providerFeePaymentReviewTransition("pending", "outstanding", "confirmed"), null);
});
