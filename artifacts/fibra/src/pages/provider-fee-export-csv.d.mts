export type FeeExportRow = Record<string, unknown>;

export const feeReceivableCsvHeaders: readonly string[];
export const feePaymentReviewCsvHeaders: readonly string[];
export function csvDate(value: unknown): string;
export function commissionRatePercent(basisPoints: unknown): string;
export function csvCell(value: unknown): string;
export function serializeCsv(headers: readonly string[], rows: readonly unknown[][]): string;
export function mapFeeReceivableRows(
  receivables: readonly FeeExportRow[],
  paymentClaims: readonly FeeExportRow[],
): unknown[][];
export function mapFeePaymentReviewRows(
  paymentClaims: readonly FeeExportRow[],
  receivables: readonly FeeExportRow[],
): unknown[][];
