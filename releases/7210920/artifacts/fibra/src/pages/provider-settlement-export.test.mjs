import assert from "node:assert/strict";
import test from "node:test";
import {
  buildProviderSettlementPrintHtml,
  mapProviderSettlementCsvRows,
  providerSettlementCsv,
  providerSettlementCsvHeaders,
  providerSettlementReconciles,
} from "./provider-settlement-export.mjs";

const settlement = {
  periodStart: "2026-11-01",
  periodEnd: "2026-11-30",
  bankReference: "BANK-REF-01",
  grossAmount: 200000,
  platformFee: 6000,
  slaPenalty: 2500,
  netAmount: 191500,
  currency: "IDR",
  invoices: [
    {
      invoiceNumber: "FBR-INV-01",
      ispName: "ISP One",
      serviceLabel: "FTTH Port 3",
      amount: 125000,
      currency: "IDR",
      billingStart: "2026-11-01",
      billingEnd: "2026-11-30",
    },
    {
      invoiceNumber: "FBR-INV-02",
      ispName: "ISP Two",
      serviceLabel: "FTTH Port 8",
      amount: 75000,
      currency: "IDR",
      billingStart: "2026-11-01",
      billingEnd: "2026-11-30",
    },
  ],
};

test("settlement CSV includes all report fields and rows that sum to gross", () => {
  assert.deepEqual(providerSettlementCsvHeaders, [
    "settlement_period_start", "settlement_period_end", "release_reference",
    "invoice_number", "isp", "service", "invoice_amount", "currency",
    "settlement_gross_amount", "platform_fee", "sla_penalty", "provider_net",
  ]);
  const rows = mapProviderSettlementCsvRows(settlement);
  assert.equal(rows.reduce((total, row) => total + row[6], 0), settlement.grossAmount);
  assert.deepEqual(rows[0].slice(0, 8), [
    "2026-11-01", "2026-11-30", "BANK-REF-01", "FBR-INV-01",
    "ISP One", "FTTH Port 3", 125000, "IDR",
  ]);
  assert.deepEqual(rows[0].slice(8), [200000, 6000, 2500, 191500]);
  assert.match(providerSettlementCsv(settlement), /"BANK-REF-01"/);
});

test("report refuses mismatched totals and mixed invoice currencies", () => {
  assert.equal(providerSettlementReconciles(settlement), true);
  assert.equal(providerSettlementReconciles({ ...settlement, grossAmount: 199999 }), false);
  assert.equal(providerSettlementReconciles({
    ...settlement,
    invoices: [{ ...settlement.invoices[0], currency: "USD" }],
  }), false);
  assert.throws(() => providerSettlementCsv({ ...settlement, grossAmount: 199999 }), /does not match/);
});

test("empty zero-value settlements keep settlement metadata in the CSV", () => {
  const noInvoices = {
    ...settlement, grossAmount: 0, platformFee: 0, slaPenalty: 0, netAmount: 0, invoices: [],
  };
  assert.deepEqual(mapProviderSettlementCsvRows(noInvoices), [[
    "2026-11-01", "2026-11-30", "BANK-REF-01", "No paid invoices", "", "",
    0, "IDR", 0, 0, 0, 0,
  ]]);
});

test("print report contains settlement totals and escapes untrusted text", () => {
  const report = buildProviderSettlementPrintHtml({
    ...settlement,
    bankReference: "<img src=x>",
    invoices: [{ ...settlement.invoices[0], ispName: "<script>alert(1)</script>" }],
    grossAmount: 125000,
  });
  assert.match(report, /&lt;img src=x&gt;/);
  assert.match(report, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(report, /Invoice total \/ gross/);
  assert.doesNotMatch(report, /<script>alert/);
});
