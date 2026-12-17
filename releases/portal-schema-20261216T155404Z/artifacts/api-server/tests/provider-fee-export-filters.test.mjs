import assert from "node:assert/strict";
import test from "node:test";
import { createProviderFeeExportFilterPlan } from "../src/lib/provider-fee-export-filters.ts";

const timestamp = (date) => date?.toISOString();

test("provider-only filter scopes both export record types without date limits", () => {
  const result = createProviderFeeExportFilterPlan({
    providerOrganizationId: "provider-1",
  });

  assert.equal(result.ok, true);
  assert.equal(result.filters.providerOrganizationId, "provider-1");
  assert.deepEqual(result.filters.receivableCreatedAt, {
    field: "createdAt",
    fromInclusive: undefined,
    beforeExclusive: undefined,
  });
  assert.deepEqual(result.filters.paymentSubmittedAt, {
    field: "submittedAt",
    fromInclusive: undefined,
    beforeExclusive: undefined,
  });
});

test("date-only filter applies the same inclusive calendar range to each documented date field", () => {
  const result = createProviderFeeExportFilterPlan({
    fromDate: "2026-12-01",
    toDate: "2026-12-31",
  });

  assert.equal(result.ok, true);
  assert.equal(result.filters.providerOrganizationId, undefined);
  assert.equal(result.filters.receivableCreatedAt.field, "createdAt");
  assert.equal(result.filters.paymentSubmittedAt.field, "submittedAt");
  assert.equal(timestamp(result.filters.receivableCreatedAt.fromInclusive), "2026-12-01T00:00:00.000Z");
  assert.equal(timestamp(result.filters.receivableCreatedAt.beforeExclusive), "2027-01-01T00:00:00.000Z");
  assert.equal(timestamp(result.filters.paymentSubmittedAt.fromInclusive), "2026-12-01T00:00:00.000Z");
  assert.equal(timestamp(result.filters.paymentSubmittedAt.beforeExclusive), "2027-01-01T00:00:00.000Z");
});

test("combined filter preserves the provider and date constraints", () => {
  const result = createProviderFeeExportFilterPlan({
    providerOrganizationId: "provider-2",
    fromDate: "2026-05-09",
    toDate: "2026-05-09",
  });

  assert.equal(result.ok, true);
  assert.equal(result.filters.providerOrganizationId, "provider-2");
  assert.equal(timestamp(result.filters.receivableCreatedAt.fromInclusive), "2026-05-09T00:00:00.000Z");
  assert.equal(timestamp(result.filters.receivableCreatedAt.beforeExclusive), "2026-05-10T00:00:00.000Z");
  assert.equal(timestamp(result.filters.paymentSubmittedAt.fromInclusive), "2026-05-09T00:00:00.000Z");
  assert.equal(timestamp(result.filters.paymentSubmittedAt.beforeExclusive), "2026-05-10T00:00:00.000Z");
});

test("empty filters leave the export unfiltered", () => {
  const result = createProviderFeeExportFilterPlan({});

  assert.deepEqual(result, {
    ok: true,
    filters: {
      providerOrganizationId: undefined,
      receivableCreatedAt: {
        field: "createdAt",
        fromInclusive: undefined,
        beforeExclusive: undefined,
      },
      paymentSubmittedAt: {
        field: "submittedAt",
        fromInclusive: undefined,
        beforeExclusive: undefined,
      },
    },
  });
});

test("date boundaries are inclusive through the end of the requested UTC day", () => {
  const result = createProviderFeeExportFilterPlan({
    fromDate: "2026-02-28",
    toDate: "2026-03-01",
  });

  assert.equal(result.ok, true);
  assert.equal(timestamp(result.filters.receivableCreatedAt.fromInclusive), "2026-02-28T00:00:00.000Z");
  assert.equal(timestamp(result.filters.receivableCreatedAt.beforeExclusive), "2026-03-02T00:00:00.000Z");
  assert.equal(timestamp(result.filters.paymentSubmittedAt.fromInclusive), "2026-02-28T00:00:00.000Z");
  assert.equal(timestamp(result.filters.paymentSubmittedAt.beforeExclusive), "2026-03-02T00:00:00.000Z");
});

test("invalid calendar dates and reversed ranges are rejected", () => {
  assert.deepEqual(createProviderFeeExportFilterPlan({ fromDate: "2026-02-29" }), {
    ok: false,
    error: "invalid_date",
  });
  assert.deepEqual(createProviderFeeExportFilterPlan({ toDate: "2026-13-01" }), {
    ok: false,
    error: "invalid_date",
  });
  assert.deepEqual(createProviderFeeExportFilterPlan({
    fromDate: "2026-12-02",
    toDate: "2026-12-01",
  }), {
    ok: false,
    error: "invalid_range",
  });
});
