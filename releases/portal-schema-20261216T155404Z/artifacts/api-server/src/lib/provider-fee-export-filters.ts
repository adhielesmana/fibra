export interface ProviderFeeExportFilterInput {
  providerOrganizationId?: string;
  fromDate?: string;
  toDate?: string;
}

export interface ProviderFeeExportFilterPlan {
  providerOrganizationId?: string;
  receivableCreatedAt: {
    field: "createdAt";
    fromInclusive?: Date;
    beforeExclusive?: Date;
  };
  paymentSubmittedAt: {
    field: "submittedAt";
    fromInclusive?: Date;
    beforeExclusive?: Date;
  };
}

export type ProviderFeeExportFilterResult =
  | { ok: true; filters: ProviderFeeExportFilterPlan }
  | { ok: false; error: "invalid_date" | "invalid_range" };

function isValidCalendarDate(value: string | undefined): boolean {
  if (!value) return true;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function createProviderFeeExportFilterPlan(
  input: ProviderFeeExportFilterInput,
): ProviderFeeExportFilterResult {
  const { providerOrganizationId, fromDate, toDate } = input;
  if (!isValidCalendarDate(fromDate) || !isValidCalendarDate(toDate)) {
    return { ok: false, error: "invalid_date" };
  }
  if (fromDate && toDate && fromDate > toDate) {
    return { ok: false, error: "invalid_range" };
  }

  const fromInclusive = fromDate ? new Date(`${fromDate}T00:00:00.000Z`) : undefined;
  const beforeExclusive = toDate
    ? new Date(new Date(`${toDate}T00:00:00.000Z`).getTime() + 24 * 60 * 60 * 1000)
    : undefined;
  const dateRange = { fromInclusive, beforeExclusive };

  return {
    ok: true,
    filters: {
      providerOrganizationId,
      receivableCreatedAt: { field: "createdAt", ...dateRange },
      paymentSubmittedAt: { field: "submittedAt", ...dateRange },
    },
  };
}
