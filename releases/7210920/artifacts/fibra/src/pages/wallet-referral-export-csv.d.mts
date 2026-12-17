export type WalletActivityExportRow = Record<string, unknown>;

export const walletTopupCsvHeaders: readonly string[];
export const walletLedgerCsvHeaders: readonly string[];
export const referralRewardCsvHeaders: readonly string[];
export function csvDate(value: unknown): string;
export function csvCell(value: unknown): string;
export function serializeCsv(headers: readonly string[], rows: readonly unknown[][]): string;
export function mapWalletTopupRows(topups: readonly WalletActivityExportRow[]): unknown[][];
export function mapWalletLedgerRows(entries: readonly WalletActivityExportRow[]): unknown[][];
export function mapReferralRewardRows(referrals: readonly WalletActivityExportRow[]): unknown[][];
