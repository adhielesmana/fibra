import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  dueRecurringBillingPeriods,
  reminderIdempotencyKey,
  reminderOccurrence,
  processDueRecurringBillingPeriods,
} from "../src/lib/fibra-billing.ts";

test("recurring billing periods preserve calendar dates across leap years and catch-up", () => {
  assert.deepEqual(
    dueRecurringBillingPeriods("2024-02-01", "2024-04-01"),
    [
      {
        billingStart: "2024-02-01",
        billingEnd: "2024-02-29",
        dueDate: "2024-02-08",
        nextBillingDate: "2024-03-01",
      },
      {
        billingStart: "2024-03-01",
        billingEnd: "2024-03-31",
        dueDate: "2024-03-08",
        nextBillingDate: "2024-04-01",
      },
      {
        billingStart: "2024-04-01",
        billingEnd: "2024-04-30",
        dueDate: "2024-04-08",
        nextBillingDate: "2024-05-01",
      },
    ],
  );
});

test("recurring billing periods do not advance before their start date and respect the batch limit", () => {
  assert.deepEqual(dueRecurringBillingPeriods("2026-12-01", "2026-11-30"), []);
  const duePeriods = dueRecurringBillingPeriods("2026-01-01", "2026-06-01", 2);
  assert.equal(duePeriods.length, 2);
  const allDuePeriods = dueRecurringBillingPeriods("2026-01-01", "2026-06-01");
  assert.deepEqual(
    dueRecurringBillingPeriods(allDuePeriods.at(-1).nextBillingDate, "2026-06-01"),
    [],
    "advancing the subscription cursor prevents already-issued periods from being scheduled again",
  );
});

test("overlapping recurring billing runs issue at most one invoice for each locked subscription period", async () => {
  const source = await readFile(
    new URL("../src/lib/fibra-jobs.ts", import.meta.url),
    "utf8",
  );
  const recurringJob = source.slice(
    source.indexOf("async function createRecurringInvoices"),
    source.indexOf("async function createMonthlySettlements"),
  );
  assert.match(recurringJob, /\.for\("update",\s*\{\s*skipLocked:\s*true\s*\}\)/);
  assert.match(recurringJob, /processDueRecurringBillingPeriods\(/);

  let locked = false;
  let releaseFirstRun;
  const firstRunPaused = new Promise((resolve) => { releaseFirstRun = resolve; });
  const invoiceKeys = new Set();
  let nextBillingDate = "2026-12-01";
  const runBilling = async () => {
    if (locked) return;
    locked = true;
    try {
      await firstRunPaused;
      const nextDate = await processDueRecurringBillingPeriods(
        nextBillingDate,
        "2027-02-01",
        async (billingStart) => invoiceKeys.has(`subscription-1:${billingStart}`),
        async (period) => {
          invoiceKeys.add(`subscription-1:${period.billingStart}`);
        },
      );
      if (nextDate) nextBillingDate = nextDate;
    } finally {
      locked = false;
    }
  };

  const firstRun = runBilling();
  await Promise.resolve();
  const overlappingRun = runBilling();
  releaseFirstRun();
  await Promise.all([firstRun, overlappingRun]);

  assert.deepEqual([...invoiceKeys].sort(), [
    "subscription-1:2026-12-01",
    "subscription-1:2027-01-01",
    "subscription-1:2027-02-01",
  ]);
  assert.equal(invoiceKeys.size, 3);
  assert.equal(nextBillingDate, "2027-03-01");
});

test("an existing invoice advances the subscription without creating a duplicate", async () => {
  const issuedPeriods = new Set(["2026-11-01"]);
  const createdPeriods = [];
  const nextBillingDate = await processDueRecurringBillingPeriods(
    "2026-11-01",
    "2026-12-01",
    async (billingStart) => issuedPeriods.has(billingStart),
    async (period) => {
      createdPeriods.push(period.billingStart);
      issuedPeriods.add(period.billingStart);
    },
  );

  assert.deepEqual(createdPeriods, ["2026-12-01"]);
  assert.equal(issuedPeriods.size, 2);
  assert.equal(nextBillingDate, "2027-01-01");
});

test("missed recurring billing periods are issued on a later run", async () => {
  const createdPeriods = [];
  const nextBillingDate = await processDueRecurringBillingPeriods(
    "2026-09-01",
    "2026-11-01",
    async () => false,
    async (period) => createdPeriods.push(period.billingStart),
  );

  assert.deepEqual(createdPeriods, ["2026-09-01", "2026-10-01", "2026-11-01"]);
  assert.equal(nextBillingDate, "2026-12-01");
});

test("scheduled reminders cover the lead-up, due date, and overdue checkpoints", () => {
  assert.equal(reminderOccurrence("2026-12-10", "2026-12-07"), "before_due");
  assert.equal(reminderOccurrence("2026-12-10", "2026-12-10"), "due");
  assert.equal(reminderOccurrence("2026-12-10", "2026-12-17"), "overdue_7d");
  assert.equal(reminderOccurrence("2026-12-10", "2026-12-24"), "overdue_14d");
  assert.equal(reminderOccurrence("2026-12-10", "2026-12-18"), null);
});

test("custom reminder checkpoints are honored and retain stable identities", () => {
  const checkpoints = [-5, 0, 10];
  assert.equal(reminderOccurrence("2026-12-10", "2026-12-05", checkpoints), "day_-5");
  assert.equal(reminderOccurrence("2026-12-10", "2026-12-10", checkpoints), "due");
  assert.equal(reminderOccurrence("2026-12-10", "2026-12-20", checkpoints), "day_10");
  assert.equal(reminderOccurrence("2026-12-10", "2026-12-17", checkpoints), null);
  assert.equal(
    reminderIdempotencyKey("invoice-1", reminderOccurrence("2026-12-10", "2026-12-05", checkpoints)),
    reminderIdempotencyKey("invoice-1", reminderOccurrence("2026-12-10", "2026-12-05", [-5, 10])),
    "removing and restoring a checkpoint must not produce a new idempotency key",
  );
  assert.equal(reminderOccurrence("2026-12-10", "2026-12-07", [-3]), "before_due");
});

test("invoice periods are unique per subscription at the database boundary", async () => {
  const schema = await readFile(
    new URL("../../../lib/db/src/schema/fibra.ts", import.meta.url),
    "utf8",
  );
  const jobSource = await readFile(
    new URL("../src/lib/fibra-jobs.ts", import.meta.url),
    "utf8",
  );
  const recurringJob = jobSource.slice(
    jobSource.indexOf("async function createRecurringInvoices"),
    jobSource.indexOf("async function createMonthlySettlements"),
  );
  const migration = await readFile(
    new URL("../../../lib/db/drizzle/0017_unique_recurring_invoice_periods.sql", import.meta.url),
    "utf8",
  );
  assert.match(
    schema,
    /uniqueIndex\("fibra_invoices_subscription_billing_start_idx"\)\s*\.on\(table\.subscriptionId,\s*table\.billingStart\)/,
  );
  assert.match(
    migration,
    /CREATE UNIQUE INDEX "fibra_invoices_subscription_billing_start_idx" ON "fibra_invoices" USING btree \("subscription_id","billing_start"\)/,
  );
  assert.match(
    recurringJob,
    /\.onConflictDoNothing\(\{\s*target:\s*\[invoicesTable\.subscriptionId,\s*invoicesTable\.billingStart\],?\s*\}\)/,
  );
});

test("reminder idempotency is enforced by the database schema", async () => {
  const schema = await readFile(
    new URL("../../../lib/db/src/schema/fibra.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    schema,
    /uniqueIndex\("fibra_invoice_reminders_idempotency_idx"\)\s*\.on\(table\.idempotencyKey\)/,
  );
  assert.equal(reminderIdempotencyKey("invoice-1", "overdue_7d"), "invoice-1:overdue_7d");
  assert.equal(reminderIdempotencyKey("invoice-1", "overdue_7d"), "invoice-1:overdue_7d");
});
