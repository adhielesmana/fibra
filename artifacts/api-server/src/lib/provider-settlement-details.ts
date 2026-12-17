export type ProviderSettlementPeriod = {
  id: string;
  providerOrganizationId: string;
  periodStart: string;
  periodEnd: string;
};

export type ProviderSettlementInvoiceCandidate = {
  id: string;
  providerOrganizationId: string;
  invoiceNumber: string;
  ispName: string;
  serviceLabel: string;
  amount: number;
  currency: string;
  billingStart: string;
  billingEnd: string;
  dueDate: string;
  status: string;
  paymentMode: string;
};

export function groupProviderSettlementInvoices(
  settlements: ProviderSettlementPeriod[],
  invoices: ProviderSettlementInvoiceCandidate[],
): Map<string, ProviderSettlementInvoiceCandidate[]> {
  return new Map(settlements.map((settlement) => [
    settlement.id,
    invoices.filter((invoice) =>
      invoice.providerOrganizationId === settlement.providerOrganizationId
      && invoice.status === "paid"
      && invoice.paymentMode === "fibra_managed"
      && invoice.billingStart >= settlement.periodStart
      && invoice.billingStart <= settlement.periodEnd,
    ),
  ]));
}
