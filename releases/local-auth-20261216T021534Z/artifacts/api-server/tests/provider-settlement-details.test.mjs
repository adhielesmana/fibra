import assert from "node:assert/strict";
import test from "node:test";
import { groupProviderSettlementInvoices } from "../src/lib/provider-settlement-details.ts";

const settlement = {
  id: "settlement-1",
  providerOrganizationId: "provider-1",
  periodStart: "2026-11-01",
  periodEnd: "2026-11-30",
};

const invoice = (overrides = {}) => ({
  id: "invoice-1",
  providerOrganizationId: "provider-1",
  invoiceNumber: "FBR-INV-001",
  ispName: "ISP One",
  serviceLabel: "FTTH port 12",
  amount: 125000,
  currency: "IDR",
  billingStart: "2026-11-01",
  billingEnd: "2026-11-30",
  dueDate: "2026-11-08",
  status: "paid",
  paymentMode: "fibra_managed",
  ...overrides,
});

test("settlement breakdown contains only matching paid Fibra-managed invoices", () => {
  const settlements = [settlement, {
    ...settlement,
    id: "settlement-2",
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
  }];
  const invoices = [
    invoice(),
    invoice({ id: "invoice-2", invoiceNumber: "FBR-INV-002", amount: 75000, billingStart: "2026-11-15" }),
    invoice({ id: "unpaid", status: "unpaid" }),
    invoice({ id: "direct", paymentMode: "direct_to_provider" }),
    invoice({ id: "other-provider", providerOrganizationId: "provider-2" }),
    invoice({ id: "outside-period", billingStart: "2026-12-01" }),
  ];

  const grouped = groupProviderSettlementInvoices(settlements, invoices);
  const novemberInvoices = grouped.get("settlement-1");

  assert.deepEqual(novemberInvoices.map((entry) => entry.id), ["invoice-1", "invoice-2"]);
  assert.equal(novemberInvoices.reduce((total, entry) => total + entry.amount, 0), 200000);
  assert.deepEqual(grouped.get("settlement-2").map((entry) => entry.id), ["outside-period"]);
});

test("an empty settlement list returns no invoice breakdowns", () => {
  assert.deepEqual([...groupProviderSettlementInvoices([], [invoice()])], []);
});
