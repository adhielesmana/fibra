import assert from "node:assert/strict";
import test from "node:test";
import {
  commissionRatePercent,
  csvCell,
  feePaymentReviewCsvHeaders,
  feeReceivableCsvHeaders,
  mapFeePaymentReviewRows,
  mapFeeReceivableRows,
  serializeCsv,
} from "./provider-fee-export-csv.mjs";

const receivables = [{
  id: "fee-1",
  providerName: "Fiber North",
  invoiceNumber: "INV-204",
  invoiceId: "invoice-204",
  invoiceAmount: 120000,
  feeAmount: 3300,
  currency: "IDR",
  commissionBps: 275,
  status: "outstanding",
  paidAt: null,
  createdAt: "2026-11-02T09:00:00.000Z",
}];

const claims = [
  {
    id: "claim-old",
    receivableId: "fee-1",
    amount: 3300,
    currency: "IDR",
    status: "rejected",
    bankReference: "TRX-OLD",
    submittedAt: "2026-11-03T09:00:00.000Z",
    reviewedAt: "2026-11-03T10:00:00.000Z",
    reviewedByUserId: "admin-old",
    reviewNote: "Reference did not match",
  },
  {
    id: "claim-new",
    receivableId: "fee-1",
    amount: 3300,
    currency: null,
    status: "pending",
    bankReference: "TRX-NEW",
    submittedAt: "2026-11-04T09:00:00.000Z",
    reviewedAt: null,
    reviewedByUserId: null,
    reviewNote: null,
  },
];

test("receivables CSV has stable headers and maps provider, invoice, rate, and all claims", () => {
  assert.deepEqual(feeReceivableCsvHeaders, [
    "receivable_id", "provider", "invoice_number", "invoice_id", "invoice_amount",
    "commission_fee_amount", "currency", "captured_commission_rate_bps",
    "captured_commission_rate_percent", "receivable_status", "transfer_references",
    "latest_payment_status", "latest_payment_submitted_at", "latest_payment_reviewed_at",
    "paid_at", "created_at",
  ]);
  assert.deepEqual(mapFeeReceivableRows(receivables, claims), [[
    "fee-1", "Fiber North", "INV-204", "invoice-204", 120000, 3300, "IDR", 275,
    "2.75", "outstanding", "TRX-NEW | TRX-OLD", "pending",
    "2026-11-04T09:00:00.000Z", "", "",
    "2026-11-02T09:00:00.000Z",
  ]]);
});

test("payment review CSV maps claim and invoice details with nullable review fields", () => {
  assert.deepEqual(feePaymentReviewCsvHeaders, [
    "payment_claim_id", "provider", "invoice_number", "invoice_id", "invoice_amount",
    "commission_fee_amount", "claimed_transfer_amount", "currency",
    "captured_commission_rate_bps", "captured_commission_rate_percent",
    "receivable_status", "review_status", "transfer_reference", "submitted_at",
    "reviewed_at", "reviewed_by_user_id", "review_note",
  ]);
  assert.deepEqual(mapFeePaymentReviewRows(claims, receivables), [
    [
      "claim-old", "Fiber North", "INV-204", "invoice-204", 120000, 3300, 3300,
      "IDR", 275, "2.75", "outstanding", "rejected", "TRX-OLD",
      "2026-11-03T09:00:00.000Z", "2026-11-03T10:00:00.000Z",
      "admin-old", "Reference did not match",
    ],
    [
      "claim-new", "Fiber North", "INV-204", "invoice-204", 120000, 3300, 3300,
      "IDR", 275, "2.75", "outstanding", "pending", "TRX-NEW",
      "2026-11-04T09:00:00.000Z", "", "", "",
    ],
  ]);
});

test("CSV escaping neutralizes formula-like text and preserves numeric values", () => {
  assert.equal(csvCell("=HYPERLINK(\"https://unsafe.example\")"), "\"'=HYPERLINK(\"\"https://unsafe.example\"\")\"");
  assert.equal(csvCell("  +SUM(A1:A2)"), "\"'  +SUM(A1:A2)\"");
  assert.equal(csvCell("\t=1+1"), "\"'\t=1+1\"");
  assert.equal(csvCell("\ufeff@SUM(1,2)"), "\"'\ufeff@SUM(1,2)\"");
  assert.equal(csvCell("@SUM(1,2)"), "\"'@SUM(1,2)\"");
  assert.equal(csvCell("-12"), "\"'-12\"");
  assert.equal(csvCell(-12), "\"-12\"");
  assert.equal(serializeCsv(["value"], [["=1+1"], ["safe, value"]]), "\"value\"\r\n\"'=1+1\"\r\n\"safe, value\"");
});

test("commission basis points convert to percent without turning missing rates into zero", () => {
  assert.equal(commissionRatePercent(275), "2.75");
  assert.equal(commissionRatePercent("125"), "1.25");
  assert.equal(commissionRatePercent(null), "");
  assert.equal(commissionRatePercent(undefined), "");
  assert.equal(commissionRatePercent("not a rate"), "");
  const missingRate = mapFeeReceivableRows(
    [{ id: "fee-no-rate", commissionBps: null }],
    [],
  )[0];
  assert.equal(missingRate[7], null);
  assert.equal(missingRate[8], "");
});
