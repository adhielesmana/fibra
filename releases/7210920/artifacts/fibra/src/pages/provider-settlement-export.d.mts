export type ProviderSettlementInvoice = {
  invoiceNumber?: unknown;
  ispName?: unknown;
  serviceLabel?: unknown;
  amount?: unknown;
  currency?: unknown;
  billingStart?: unknown;
  billingEnd?: unknown;
};

export type ProviderSettlement = Record<string, unknown> & {
  periodStart?: unknown;
  periodEnd?: unknown;
  bankReference?: unknown;
  grossAmount?: unknown;
  platformFee?: unknown;
  slaPenalty?: unknown;
  netAmount?: unknown;
  currency?: unknown;
  invoices?: ProviderSettlementInvoice[];
};

export const providerSettlementCsvHeaders: readonly string[];
export function providerSettlementReconciles(settlement: ProviderSettlement): boolean;
export function mapProviderSettlementCsvRows(settlement: ProviderSettlement): unknown[][];
export function providerSettlementCsv(settlement: ProviderSettlement): string;
export function buildProviderSettlementPrintHtml(settlement: ProviderSettlement): string;
