import { and, eq, gte, lte, sql } from "drizzle-orm";
import {
  db,
  fibraInvoiceReminderSchedulesTable,
  invoicesTable,
  subscriptionsTable,
} from "@workspace/db";

export type ReminderCheckpoint = {
  checkpointName: string;
  daysOffset: number;
  isEnabled: boolean;
};

export async function getReminderSchedules(
  organizationId: string,
): Promise<ReminderCheckpoint[]> {
  const rows = await db
    .select({
      checkpointName: fibraInvoiceReminderSchedulesTable.checkpointName,
      daysOffset: fibraInvoiceReminderSchedulesTable.daysOffset,
      isEnabled: fibraInvoiceReminderSchedulesTable.isEnabled,
    })
    .from(fibraInvoiceReminderSchedulesTable)
    .where(eq(fibraInvoiceReminderSchedulesTable.organizationId, organizationId));
  return rows;
}

export async function setReminderSchedule(
  organizationId: string,
  checkpointName: string,
  daysOffset: number,
  isEnabled: boolean,
): Promise<void> {
  await db
    .insert(fibraInvoiceReminderSchedulesTable)
    .values({
      organizationId,
      checkpointName,
      daysOffset,
      isEnabled,
    })
    .onConflictDoUpdate({
      target: [
        fibraInvoiceReminderSchedulesTable.organizationId,
        fibraInvoiceReminderSchedulesTable.checkpointName,
      ],
      set: {
        daysOffset,
        isEnabled,
        updatedAt: new Date(),
      },
    });
}

export async function removeReminderSchedule(
  organizationId: string,
  checkpointName: string,
): Promise<void> {
  await db
    .delete(fibraInvoiceReminderSchedulesTable)
    .where(
      and(
        eq(fibraInvoiceReminderSchedulesTable.organizationId, organizationId),
        eq(fibraInvoiceReminderSchedulesTable.checkpointName, checkpointName),
      ),
    );
}

export async function invoiceExistsForPeriod(
  subscriptionId: string,
  billingStart: string,
  billingEnd: string,
): Promise<boolean> {
  const [existing] = await db
    .select({ id: invoicesTable.id })
    .from(invoicesTable)
    .where(
      and(
        eq(invoicesTable.subscriptionId, subscriptionId),
        eq(invoicesTable.billingStart, billingStart),
        eq(invoicesTable.billingEnd, billingEnd),
      ),
    )
    .limit(1);
  return Boolean(existing);
}

export async function getSubscriptionsDueForBilling(
  asOfDate: string,
): Promise<Array<typeof subscriptionsTable.$inferSelect>> {
  const rows = await db
    .select()
    .from(subscriptionsTable)
    .where(
      and(
        eq(subscriptionsTable.status, "active"),
        lte(subscriptionsTable.nextBillingDate, asOfDate),
      ),
    );
  return rows;
}

export const DEFAULT_REMINDER_CHECKPOINTS: ReminderCheckpoint[] = [
  { checkpointName: "3_days_before_due", daysOffset: -3, isEnabled: true },
  { checkpointName: "on_due_date", daysOffset: 0, isEnabled: true },
  { checkpointName: "7_days_overdue", daysOffset: 7, isEnabled: true },
  { checkpointName: "14_days_overdue", daysOffset: 14, isEnabled: true },
];

export function getReminderDate(
  dueDate: string,
  daysOffset: number,
): string {
  const due = new Date(dueDate);
  due.setUTCDate(due.getUTCDate() + daysOffset);
  return due.toISOString().slice(0, 10);
}
