import { and, eq } from "drizzle-orm";
import {
  db,
  fibraInvoiceReminderSchedulesTable,
  invoicesTable,
  organizationsTable,
  subscriptionsTable,
} from "@workspace/db";
import {
  getReminderDate,
  getReminderSchedules,
  getSubscriptionsDueForBilling,
  invoiceExistsForPeriod,
} from "./fibra-billing";

export type BillingJobResult = {
  invoicesCreated: number;
  remindersSent: number;
  errors: Array<{ subscriptionId: string; error: string }>;
};

export async function runBillingCycle(
  asOfDate?: string,
): Promise<BillingJobResult> {
  const today = asOfDate ?? new Date().toISOString().slice(0, 10);
  const errors: Array<{ subscriptionId: string; error: string }> = [];
  let invoicesCreated = 0;
  let remindersSent = 0;

  const subscriptions = await getSubscriptionsDueForBilling(today);

  for (const subscription of subscriptions) {
    try {
      const alreadyExists = await invoiceExistsForPeriod(
        subscription.id,
        subscription.startDate,
        subscription.nextBillingDate,
      );
      if (alreadyExists) {
        continue;
      }

      await db
        .insert(invoicesTable)
        .values({
          invoiceNumber: `FBR-${today.replaceAll("-", "")}-${Math.random()
            .toString(36)
            .slice(2, 8)
            .toUpperCase()}`,
          subscriptionId: subscription.id,
          ispOrganizationId: subscription.ispOrganizationId,
          providerOrganizationId: subscription.providerOrganizationId,
          serviceLabel: `Subscription ${subscription.id.slice(0, 8)}`,
          amount: subscription.monthlyPrice,
          currency: subscription.currency,
          billingStart: subscription.nextBillingDate,
          billingEnd: subscription.nextBillingDate,
          dueDate: subscription.nextBillingDate,
          status: "unpaid",
        });

      invoicesCreated++;
    } catch (error) {
      errors.push({
        subscriptionId: subscription.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // Process reminder checkpoints for all active workspaces
  const allSchedules = await db
    .select({
      organizationId: fibraInvoiceReminderSchedulesTable.organizationId,
      checkpointName: fibraInvoiceReminderSchedulesTable.checkpointName,
      daysOffset: fibraInvoiceReminderSchedulesTable.daysOffset,
      isEnabled: fibraInvoiceReminderSchedulesTable.isEnabled,
    })
    .from(fibraInvoiceReminderSchedulesTable)
    .where(eq(fibraInvoiceReminderSchedulesTable.isEnabled, true));

  const schedulesByOrg = new Map<string, Array<typeof allSchedules[0]>>();
  for (const schedule of allSchedules) {
    const list = schedulesByOrg.get(schedule.organizationId) ?? [];
    list.push(schedule);
    schedulesByOrg.set(schedule.organizationId, list);
  }

  for (const [orgId, schedules] of schedulesByOrg) {
    const unpaidInvoices = await db
      .select({ id: invoicesTable.id, dueDate: invoicesTable.dueDate })
      .from(invoicesTable)
      .innerJoin(
        subscriptionsTable,
        eq(invoicesTable.subscriptionId, subscriptionsTable.id),
      )
      .where(
        and(
          eq(subscriptionsTable.ispOrganizationId, orgId),
          eq(invoicesTable.status, "unpaid"),
        ),
      );

    for (const invoice of unpaidInvoices) {
      const dueDate = invoice.dueDate;
      for (const schedule of schedules) {
        const reminderDate = getReminderDate(dueDate, schedule.daysOffset);
        if (reminderDate === today) {
          remindersSent++;
        }
      }
    }
  }

  return { invoicesCreated, remindersSent, errors };
}

export function startBillingScheduler(
  intervalMs: number = 60_000,
): NodeJS.Timeout {
  const run = async () => {
    try {
      await runBillingCycle();
    } catch (error) {
      console.error("Billing scheduler error:", error);
    }
  };

  void run();
  const timer = setInterval(run, intervalMs);
  timer.unref();
  return timer;
}
