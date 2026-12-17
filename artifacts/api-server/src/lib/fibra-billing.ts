export function addDays(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function nextMonthStart(value: string): string {
  const [year, month] = value.split("-").map(Number);
  return new Date(Date.UTC(year!, month!, 1)).toISOString().slice(0, 10);
}

function monthEnd(value: string): string {
  const [year, month] = value.split("-").map(Number);
  return new Date(Date.UTC(year!, month!, 0)).toISOString().slice(0, 10);
}

export type RecurringBillingPeriod = {
  billingStart: string;
  billingEnd: string;
  dueDate: string;
  nextBillingDate: string;
};

export const DEFAULT_REMINDER_CHECKPOINTS = [-3, 0, 7, 14];
export const MIN_REMINDER_CHECKPOINT = -30;
export const MAX_REMINDER_CHECKPOINT = 365;
export const MAX_REMINDER_CHECKPOINTS = 20;

export function dueRecurringBillingPeriods(
  nextBillingDate: string,
  today: string,
  limit = 120,
): RecurringBillingPeriod[] {
  const periods: RecurringBillingPeriod[] = [];
  let billingStart = nextBillingDate;
  while (billingStart <= today && periods.length < limit) {
    const nextDate = nextMonthStart(billingStart);
    periods.push({
      billingStart,
      billingEnd: monthEnd(billingStart),
      dueDate: addDays(billingStart, 7),
      nextBillingDate: nextDate,
    });
    billingStart = nextDate;
  }
  return periods;
}

export async function processDueRecurringBillingPeriods(
  nextBillingDate: string,
  today: string,
  hasInvoiceForPeriod: (billingStart: string) => Promise<boolean>,
  createInvoiceForPeriod: (period: RecurringBillingPeriod) => Promise<void>,
): Promise<string | null> {
  const periods = dueRecurringBillingPeriods(nextBillingDate, today);
  for (const period of periods) {
    if (!(await hasInvoiceForPeriod(period.billingStart))) {
      await createInvoiceForPeriod(period);
    }
  }
  return periods.at(-1)?.nextBillingDate ?? null;
}

export function reminderOccurrence(
  dueDate: string,
  today: string,
  checkpoints: readonly number[] = DEFAULT_REMINDER_CHECKPOINTS,
): string | null {
  const difference = Math.round(
    (new Date(`${today}T00:00:00.000Z`).getTime() - new Date(`${dueDate}T00:00:00.000Z`).getTime()) / 86_400_000,
  );
  if (!checkpoints.includes(difference)) return null;
  if (difference === -3) return "before_due";
  if (difference === 0) return "due";
  if (difference === 7) return "overdue_7d";
  if (difference === 14) return "overdue_14d";
  return `day_${difference}`;
}

export function reminderIdempotencyKey(invoiceId: string, occurrence: string): string {
  return `${invoiceId}:${occurrence}`;
}
