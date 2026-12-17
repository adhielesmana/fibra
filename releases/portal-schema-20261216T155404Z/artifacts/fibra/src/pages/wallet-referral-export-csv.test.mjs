import assert from "node:assert/strict";
import test from "node:test";
import {
  mapReferralRewardRows,
  mapWalletLedgerRows,
  mapWalletTopupRows,
  referralRewardCsvHeaders,
  serializeCsv,
  walletLedgerCsvHeaders,
  walletTopupCsvHeaders,
} from "./wallet-referral-export-csv.mjs";

test("wallet top-up export preserves IDR amount, bank reference, decision, and timestamps", () => {
  const [row] = mapWalletTopupRows([{
    id: "topup-1",
    organizationId: "workspace-1",
    organizationName: "ISP One",
    organizationKind: "isp",
    amount: 125000,
    currency: "IDR",
    bankReference: "TRF-2026-01",
    status: "confirmed",
    submittedByUserId: "member-1",
    submittedAt: "2026-12-01T09:00:00.000Z",
    reviewedByUserId: "admin-1",
    reviewedAt: "2026-12-01T10:00:00.000Z",
    reviewNote: "Matched bank statement",
    ledgerTransactionId: "ledger-topup-1",
    ledgerReference: "TRF-2026-01",
  }]);

  assert.equal(walletTopupCsvHeaders.length, row.length);
  assert.equal(row[4], 125000);
  assert.equal(row[5], "IDR");
  assert.equal(row[6], "TRF-2026-01");
  assert.equal(row[7], "confirmed");
  assert.equal(row[9], "2026-12-01T09:00:00.000Z");
  assert.equal(row[11], "2026-12-01T10:00:00.000Z");
});

test("ledger and referral exports keep wallet credits separate without netting", () => {
  const [ledgerRow] = mapWalletLedgerRows([{
    id: "ledger-referral-1",
    organizationId: "workspace-1",
    organizationName: "ISP One",
    organizationKind: "isp",
    type: "REFERRAL_CREDIT",
    amount: 25000,
    currency: "IDR",
    balanceAfter: 50000,
    heldBalanceAfter: 0,
    reference: "First payment INV-9",
    actorUserId: "admin-1",
    idempotencyKey: "referral:first-payment:referral-1",
    orderId: null,
    createdAt: "2026-12-01T10:00:00.000Z",
  }]);
  const [referralRow] = mapReferralRewardRows([{
    id: "referral-1",
    referrerOrganizationId: "workspace-1",
    referrerWorkspaceName: "ISP One",
    referrerWorkspaceKind: "isp",
    referredOrganizationId: "workspace-2",
    referredWorkspaceName: "ISP Two",
    referredWorkspaceKind: "isp",
    referralCode: "INVITE-1",
    rewardAmount: 25000,
    currency: "IDR",
    status: "rewarded",
    firstPaymentStatus: "confirmed",
    firstPaymentReference: "INV-9",
    firstPaymentAt: "2026-12-01T10:00:00.000Z",
    rewardLedgerTransactionId: "ledger-referral-1",
    ledgerCreditReference: "First payment INV-9",
    ledgerCreditAmount: 25000,
    ledgerCreditCreatedAt: "2026-12-01T10:00:00.000Z",
    createdAt: "2026-11-20T09:00:00.000Z",
  }]);

  assert.equal(walletLedgerCsvHeaders.length, ledgerRow.length);
  assert.equal(ledgerRow[5], 25000);
  assert.equal(ledgerRow[6], "IDR");
  assert.equal(referralRewardCsvHeaders.length, referralRow.length);
  assert.equal(referralRow[8], 25000);
  assert.equal(referralRow[9], "IDR");
  assert.equal(referralRow[11], "confirmed");
  assert.equal(referralRow[14], "ledger-referral-1");
  assert.equal(referralRow[15], "First payment INV-9");
  assert.equal(referralRow[16], 25000);
});

test("CSV encoding quotes values and neutralizes formula-leading text", () => {
  const csv = serializeCsv(["reference"], [["=IMPORTDATA(\"https://example.invalid\")"]]);
  assert.equal(csv, '"reference"\r\n"\'=IMPORTDATA(""https://example.invalid"")"');
});
