import { randomUUID } from "node:crypto";
import { clerkClient } from "@clerk/express";
import { and, asc, eq, gte, inArray, lte, or, sql } from "drizzle-orm";
import {
  db,
  fibraInvoicePaymentClaimsTable,
  fibraInvoicePaymentRefundsTable,
  fibraInvoicePaymentNotificationAttemptsTable,
  fibraInvoicePaymentNotificationsTable,
  fibraWorkspaceBillingContactsTable,
  fibraWorkspaceBillingReminderSchedulesTable,
  fibraLedgerTransactionsTable,
  fibraOrderEventsTable,
  fibraOrdersTable,
  fibraPlatformPaymentSettingsTable,
  fibraProviderSettingsTable,
  fibraReservationsTable,
  fibraSettlementsTable,
  fibraWalletAccountsTable,
  invoiceRemindersTable,
  invoicesTable,
  membershipsTable,
  portsTable,
  subscriptionsTable,
} from "@workspace/db";
import { logger } from "./logger";
import { escapeHtml, isEmailDeliveryConfigured, sendTransactionalEmail } from "./email";
import {
  invoicePaymentNotificationFailure,
  invoicePaymentNotificationSent,
} from "./invoice-payment-notifications";
import { bankTransferDecisionRecipients } from "./fibra-billing-contact";
import {
  addDays,
  DEFAULT_REMINDER_CHECKPOINTS,
  processDueRecurringBillingPeriods,
  reminderIdempotencyKey,
  reminderOccurrence,
} from "./fibra-billing";

function dateString(value: Date): string {
  return value.toISOString().slice(0, 10);
}

async function queueInvoiceReminders(today: string): Promise<void> {
  if (!isEmailDeliveryConfigured()) return;
  const schedules = await db.select().from(fibraWorkspaceBillingReminderSchedulesTable);
  const checkpointsByOrganization = new Map(
    schedules.map((schedule) => [schedule.organizationId, schedule.checkpoints]),
  );
  const allCheckpoints = schedules.flatMap((schedule) => schedule.checkpoints);
  const checkpoints = [...DEFAULT_REMINDER_CHECKPOINTS, ...allCheckpoints];
  const maxDaysOverdue = Math.max(0, ...checkpoints);
  const maxDaysBeforeDue = Math.max(0, ...checkpoints.map((day) => -day));
  const invoices = await db.select().from(invoicesTable)
    .where(and(
      eq(invoicesTable.status, "unpaid"),
      gte(invoicesTable.dueDate, addDays(today, -maxDaysOverdue)),
      lte(invoicesTable.dueDate, addDays(today, maxDaysBeforeDue)),
    ));
  const pendingPayments = await db.select({ invoiceId: fibraInvoicePaymentClaimsTable.invoiceId })
    .from(fibraInvoicePaymentClaimsTable)
    .where(eq(fibraInvoicePaymentClaimsTable.status, "pending"));
  const pendingInvoiceIds = new Set(pendingPayments.map((claim) => claim.invoiceId));
  for (const invoice of invoices) {
    if (pendingInvoiceIds.has(invoice.id)) continue;
    const occurrence = reminderOccurrence(
      invoice.dueDate,
      today,
      checkpointsByOrganization.get(invoice.ispOrganizationId) ?? DEFAULT_REMINDER_CHECKPOINTS,
    );
    if (!occurrence) continue;
    await db.insert(invoiceRemindersTable).values({
      invoiceId: invoice.id,
      channel: "email",
      deliveryStatus: "pending",
      idempotencyKey: reminderIdempotencyKey(invoice.id, occurrence),
      note: occurrence,
      sentAt: null,
    }).onConflictDoNothing();
  }
}

async function claimInvoiceReminders(now: Date): Promise<Array<typeof invoiceRemindersTable.$inferSelect>> {
  const staleSendingBefore = new Date(now.getTime() - 15 * 60_000);
  return db.transaction(async (tx) => {
    await tx.update(invoiceRemindersTable).set({ deliveryStatus: "pending" })
      .where(and(
        eq(invoiceRemindersTable.deliveryStatus, "sending"),
        lte(invoiceRemindersTable.lastAttemptAt, staleSendingBefore),
      ));
    const ready = await tx.select().from(invoiceRemindersTable)
      .where(and(
        eq(invoiceRemindersTable.channel, "email"),
        or(
          eq(invoiceRemindersTable.deliveryStatus, "pending"),
          and(
            eq(invoiceRemindersTable.deliveryStatus, "failed"),
            lte(invoiceRemindersTable.nextAttemptAt, now),
          ),
        ),
        sql`${invoiceRemindersTable.attemptCount} < 5`,
      ))
      .orderBy(asc(invoiceRemindersTable.createdAt))
      .limit(20)
      .for("update", { skipLocked: true });
    for (const reminder of ready) {
      await tx.update(invoiceRemindersTable).set({
        deliveryStatus: "sending",
        attemptCount: reminder.attemptCount + 1,
        lastAttemptAt: now,
        nextAttemptAt: null,
      }).where(eq(invoiceRemindersTable.id, reminder.id));
    }
    return ready.map((reminder) => ({
      ...reminder,
      deliveryStatus: "sending",
      attemptCount: reminder.attemptCount + 1,
      lastAttemptAt: now,
      nextAttemptAt: null,
    }));
  });
}

async function verifiedWorkspaceEmails(organizationId: string): Promise<string[]> {
  const members = await db.select({ userId: membershipsTable.userId })
    .from(membershipsTable)
    .where(and(
      eq(membershipsTable.organizationId, organizationId),
      inArray(membershipsTable.role, ["owner", "admin"]),
    ));
  const users = await Promise.allSettled(members.map(({ userId }) => clerkClient.users.getUser(userId)));
  return [...new Set(users.flatMap((result) => {
    if (result.status !== "fulfilled") return [];
    const user = result.value;
    return user.emailAddresses
      .filter((address) => address.verification?.status === "verified")
      .map((address) => address.emailAddress.toLowerCase());
  }))];
}

async function deliverInvoiceReminders(now: Date): Promise<void> {
  if (!isEmailDeliveryConfigured()) return;
  const reminders = await claimInvoiceReminders(now);
  for (const reminder of reminders) {
    try {
      const [invoice] = await db.select().from(invoicesTable)
        .where(eq(invoicesTable.id, reminder.invoiceId)).limit(1);
      if (!invoice || invoice.status === "paid") {
        await db.update(invoiceRemindersTable).set({
          deliveryStatus: "failed",
          deliveryErrorCode: "invoice_not_payable",
        }).where(eq(invoiceRemindersTable.id, reminder.id));
        continue;
      }
      const [billingContact] = await db.select({
        verifiedEmail: fibraWorkspaceBillingContactsTable.verifiedEmail,
      }).from(fibraWorkspaceBillingContactsTable)
        .where(eq(fibraWorkspaceBillingContactsTable.organizationId, invoice.ispOrganizationId))
        .limit(1);
      const fallbackRecipients = billingContact?.verifiedEmail?.trim()
        ? []
        : await verifiedWorkspaceEmails(invoice.ispOrganizationId);
      const recipients = bankTransferDecisionRecipients(
        billingContact?.verifiedEmail,
        fallbackRecipients,
      );
      if (!recipients.length) throw new Error("no_verified_recipients");
      const appOrigin = (process.env.APP_ORIGIN || "http://localhost").replace(/\/+$/, "");
      const href = `${appOrigin}/invoices`;
      const subject = `Invoice ${invoice.invoiceNumber} payment reminder`;
      const lines = [
        `Invoice: ${invoice.invoiceNumber}`,
        `Service: ${invoice.serviceLabel}`,
        `Amount: ${invoice.currency} ${invoice.amount.toLocaleString("id-ID")}`,
        `Due date: ${invoice.dueDate}`,
        `Please review the invoice: ${href}`,
      ];
      await sendTransactionalEmail({
        to: recipients,
        subject,
        text: lines.join("\n"),
        html: `<main><h1>Invoice payment reminder</h1><p>Invoice <strong>${escapeHtml(invoice.invoiceNumber)}</strong> for ${escapeHtml(invoice.serviceLabel)} is unpaid.</p><p>Amount: ${escapeHtml(invoice.currency)} ${invoice.amount.toLocaleString("id-ID")}<br>Due date: ${escapeHtml(invoice.dueDate)}</p><p><a href="${escapeHtml(href)}">Review invoice</a></p></main>`,
        messageId: `<fibra-reminder-${reminder.id}@fibra>`,
      });
      await db.update(invoiceRemindersTable).set({
        deliveryStatus: "sent",
        deliveryErrorCode: null,
        sentAt: now,
        nextAttemptAt: null,
      }).where(eq(invoiceRemindersTable.id, reminder.id));
    } catch (error) {
      const attempts = reminder.attemptCount;
      const retryMinutes = Math.min(5 * 2 ** Math.max(0, attempts - 1), 360);
      await db.update(invoiceRemindersTable).set({
        deliveryStatus: "failed",
        deliveryErrorCode: error instanceof Error && error.message === "no_verified_recipients"
          ? "no_verified_recipients"
          : "email_delivery_failed",
        nextAttemptAt: attempts < 5 ? new Date(now.getTime() + retryMinutes * 60_000) : null,
      }).where(eq(invoiceRemindersTable.id, reminder.id));
      logger.warn({ reminderId: reminder.id, attempt: attempts }, "Invoice reminder email delivery failed");
    }
  }
}

async function claimInvoicePaymentNotifications(now: Date): Promise<Array<
  typeof fibraInvoicePaymentNotificationsTable.$inferSelect & { attemptId: string }
>> {
  const staleSendingBefore = new Date(now.getTime() - 15 * 60_000);
  return db.transaction(async (tx) => {
    const staleNotifications = await tx.select({ id: fibraInvoicePaymentNotificationsTable.id })
      .from(fibraInvoicePaymentNotificationsTable)
      .where(and(
        eq(fibraInvoicePaymentNotificationsTable.status, "sending"),
        lte(fibraInvoicePaymentNotificationsTable.lastAttemptAt, staleSendingBefore),
      ));
    for (const notification of staleNotifications) {
      await tx.update(fibraInvoicePaymentNotificationAttemptsTable).set({
        outcome: "interrupted",
        completedAt: now,
        errorCode: "delivery_interrupted",
      }).where(and(
        eq(fibraInvoicePaymentNotificationAttemptsTable.notificationId, notification.id),
        eq(fibraInvoicePaymentNotificationAttemptsTable.outcome, "sending"),
        lte(fibraInvoicePaymentNotificationAttemptsTable.attemptedAt, staleSendingBefore),
      ));
    }
    await tx.update(fibraInvoicePaymentNotificationsTable).set({ status: "pending" })
      .where(and(
        eq(fibraInvoicePaymentNotificationsTable.status, "sending"),
        lte(fibraInvoicePaymentNotificationsTable.lastAttemptAt, staleSendingBefore),
      ));
    const ready = await tx.select().from(fibraInvoicePaymentNotificationsTable)
      .where(and(
        or(
          eq(fibraInvoicePaymentNotificationsTable.status, "pending"),
          and(
            eq(fibraInvoicePaymentNotificationsTable.status, "failed"),
            lte(fibraInvoicePaymentNotificationsTable.nextAttemptAt, now),
          ),
        ),
        sql`${fibraInvoicePaymentNotificationsTable.attemptCount} < 5`,
      ))
      .orderBy(asc(fibraInvoicePaymentNotificationsTable.createdAt))
      .limit(20)
      .for("update", { skipLocked: true });
    const claimed: Array<
      typeof fibraInvoicePaymentNotificationsTable.$inferSelect & { attemptId: string }
    > = [];
    for (const notification of ready) {
      const [{ count: previousAttempts }] = await tx.select({
        count: sql<number>`count(*)::int`,
      }).from(fibraInvoicePaymentNotificationAttemptsTable)
        .where(eq(fibraInvoicePaymentNotificationAttemptsTable.notificationId, notification.id));
      const [attempt] = await tx.insert(fibraInvoicePaymentNotificationAttemptsTable).values({
        notificationId: notification.id,
        attemptNumber: Number(previousAttempts) + 1,
        outcome: "sending",
        attemptedAt: now,
      }).returning({ id: fibraInvoicePaymentNotificationAttemptsTable.id });
      await tx.update(fibraInvoicePaymentNotificationsTable).set({
        status: "sending",
        attemptCount: notification.attemptCount + 1,
        lastAttemptAt: now,
        nextAttemptAt: null,
      }).where(eq(fibraInvoicePaymentNotificationsTable.id, notification.id));
      claimed.push({
        ...notification,
        status: "sending",
        attemptCount: notification.attemptCount + 1,
        lastAttemptAt: now,
        nextAttemptAt: null,
        attemptId: attempt.id,
      });
    }
    return claimed;
  });
}

async function deliverInvoicePaymentNotifications(now: Date): Promise<void> {
  const notifications = await claimInvoicePaymentNotifications(now);
  for (const notification of notifications) {
    try {
      const [claim] = await db.select().from(fibraInvoicePaymentClaimsTable)
        .where(eq(fibraInvoicePaymentClaimsTable.id, notification.claimId)).limit(1);
      if (!claim || claim.status === "pending") throw new Error("review_not_found");
      const [invoice] = await db.select().from(invoicesTable)
        .where(eq(invoicesTable.id, claim.invoiceId)).limit(1);
      if (!invoice) throw new Error("invoice_not_found");
      const [billingContact] = await db.select({
        verifiedEmail: fibraWorkspaceBillingContactsTable.verifiedEmail,
      }).from(fibraWorkspaceBillingContactsTable)
        .where(eq(fibraWorkspaceBillingContactsTable.organizationId, invoice.ispOrganizationId))
        .limit(1);
      const fallbackRecipients = billingContact?.verifiedEmail
        ? []
        : await verifiedWorkspaceEmails(invoice.ispOrganizationId);
      const recipients = bankTransferDecisionRecipients(
        billingContact?.verifiedEmail,
        fallbackRecipients,
      );
      if (!recipients.length) throw new Error("no_verified_recipients");

      const appOrigin = (process.env.APP_ORIGIN || "http://localhost").replace(/\/+$/, "");
      const href = `${appOrigin}/invoices#invoice-${invoice.id}`;
      const decision = claim.status === "confirmed" ? "Approved" : "Rejected";
      const reviewerNote = claim.reviewNote?.trim();
      const subject = `Invoice ${invoice.invoiceNumber} transfer ${decision.toLowerCase()}`;
      const lines = [
        `Invoice: ${invoice.invoiceNumber}`,
        `Bank transfer decision: ${decision}`,
        ...(reviewerNote ? [`Reviewer note: ${reviewerNote}`] : []),
        `Review the invoice: ${href}`,
      ];
      await sendTransactionalEmail({
        to: recipients,
        subject,
        text: lines.join("\n"),
        html: `<main><h1>Bank transfer ${decision.toLowerCase()}</h1><p>The transfer for invoice <strong>${escapeHtml(invoice.invoiceNumber)}</strong> was ${decision.toLowerCase()}.</p>${reviewerNote ? `<p>Reviewer note: ${escapeHtml(reviewerNote)}</p>` : ""}<p><a href="${escapeHtml(href)}">View invoice</a></p></main>`,
        messageId: `<fibra-transfer-review-${claim.id}@fibra>`,
      });
      await db.transaction(async (tx) => {
        await tx.update(fibraInvoicePaymentNotificationsTable)
          .set(invoicePaymentNotificationSent(now))
          .where(eq(fibraInvoicePaymentNotificationsTable.id, notification.id));
        await tx.update(fibraInvoicePaymentNotificationAttemptsTable).set({
          outcome: "sent",
          completedAt: now,
          errorCode: null,
        }).where(eq(fibraInvoicePaymentNotificationAttemptsTable.id, notification.attemptId));
      });
    } catch (error) {
      const attempts = notification.attemptCount;
      const failure = invoicePaymentNotificationFailure(
        now,
        attempts,
        error,
        notification.retryLimitAlertOpen,
      );
      await db.transaction(async (tx) => {
        await tx.update(fibraInvoicePaymentNotificationsTable)
          .set(failure)
          .where(eq(fibraInvoicePaymentNotificationsTable.id, notification.id));
        await tx.update(fibraInvoicePaymentNotificationAttemptsTable).set({
          outcome: "failed",
          completedAt: now,
          errorCode: failure.deliveryErrorCode,
        }).where(eq(fibraInvoicePaymentNotificationAttemptsTable.id, notification.attemptId));
      });
      if (failure.retryLimitAlertOpen) {
        logger.error({
          notificationId: notification.id,
          claimId: notification.claimId,
          attempt: attempts,
          errorCode: failure.deliveryErrorCode,
        }, "Bank-transfer decision email retry limit reached; admin alert opened");
      } else {
        logger.warn({
          notificationId: notification.id,
          claimId: notification.claimId,
          attempt: attempts,
          errorCode: failure.deliveryErrorCode,
        }, "Bank-transfer decision email delivery failed");
      }
    }
  }
}

async function expireReservations(now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const expired = await tx.select().from(fibraReservationsTable)
      .where(and(eq(fibraReservationsTable.status, "reserved"), lte(fibraReservationsTable.expiresAt, now)))
      .orderBy(asc(fibraReservationsTable.expiresAt))
      .limit(100)
      .for("update", { skipLocked: true });
    for (const reservation of expired) {
      await tx.update(fibraReservationsTable).set({ status: "expired" })
        .where(eq(fibraReservationsTable.id, reservation.id));
      await tx.update(portsTable).set({ status: "available" })
        .where(and(eq(portsTable.id, reservation.portId), eq(portsTable.status, "reserved")));
      const [wallet] = await tx.select().from(fibraWalletAccountsTable)
        .where(eq(fibraWalletAccountsTable.organizationId, reservation.ispOrganizationId))
        .for("update")
        .limit(1);
      if (wallet) {
        const held = Math.max(0, wallet.heldBalance - reservation.monthlyPrice);
        await tx.update(fibraWalletAccountsTable).set({ heldBalance: held, updatedAt: now })
          .where(eq(fibraWalletAccountsTable.organizationId, wallet.organizationId));
        await tx.insert(fibraLedgerTransactionsTable).values({
          organizationId: wallet.organizationId,
          type: "ESCROW_RELEASE",
          amount: 0,
          balanceAfter: wallet.balance,
          heldBalanceAfter: held,
          reference: reservation.id,
          actorUserId: "fibra-system",
        });
      }
      const [order] = await tx.select().from(fibraOrdersTable)
        .where(eq(fibraOrdersTable.reservationId, reservation.id)).limit(1);
      if (order && order.state === "PORT_RESERVED") {
        await tx.update(fibraOrdersTable).set({ state: "RESERVATION_EXPIRED", updatedAt: now })
          .where(eq(fibraOrdersTable.id, order.id));
        await tx.insert(fibraOrderEventsTable).values({
          orderId: order.id,
          actorUserId: "fibra-system",
          actorOrganizationId: null,
          fromState: order.state,
          toState: "RESERVATION_EXPIRED",
          note: "Reservation expired and its port was released.",
          metadata: {},
        });
      }
    }
  });
}

async function createRecurringInvoices(today: string): Promise<void> {
  await db.transaction(async (tx) => {
    const due = await tx.select().from(subscriptionsTable)
      .where(and(eq(subscriptionsTable.status, "active"), lte(subscriptionsTable.nextBillingDate, today)))
      .orderBy(asc(subscriptionsTable.nextBillingDate))
      .limit(100)
      .for("update", { skipLocked: true });
    for (const subscription of due) {
      const [providerSettings] = await tx.select().from(fibraProviderSettingsTable)
        .where(eq(fibraProviderSettingsTable.organizationId, subscription.providerOrganizationId)).limit(1);
      const paymentMode = providerSettings?.paymentMode ?? "fibra_managed";
      const [platformAccount] = paymentMode === "fibra_managed"
        ? await tx.select().from(fibraPlatformPaymentSettingsTable)
          .where(eq(fibraPlatformPaymentSettingsTable.id, "global")).limit(1)
        : [];
      const nextBillingDate = await processDueRecurringBillingPeriods(
        subscription.nextBillingDate,
        today,
        async (billingStart) => {
          const exists = await tx.select({ id: invoicesTable.id }).from(invoicesTable)
            .where(and(
              eq(invoicesTable.subscriptionId, subscription.id),
              eq(invoicesTable.billingStart, billingStart),
            ))
            .limit(1);
          return exists.length > 0;
        },
        async (period) => {
          await tx.insert(invoicesTable).values({
            invoiceNumber: `FBR-${period.billingStart.replaceAll("-", "")}-${randomUUID().slice(0, 6).toUpperCase()}`,
            subscriptionId: subscription.id,
            ispOrganizationId: subscription.ispOrganizationId,
            providerOrganizationId: subscription.providerOrganizationId,
            serviceLabel: `FTTH port ${subscription.portId}`,
            amount: subscription.monthlyPrice,
            currency: subscription.currency,
            billingStart: period.billingStart,
            billingEnd: period.billingEnd,
            dueDate: period.dueDate,
            status: "unpaid",
            paymentMode,
            paymentBankName: paymentMode === "direct_to_provider" ? providerSettings?.bankName ?? null : platformAccount?.bankName ?? null,
            paymentAccountName: paymentMode === "direct_to_provider" ? providerSettings?.bankAccountName ?? null : platformAccount?.bankAccountName ?? null,
            paymentAccountNumber: paymentMode === "direct_to_provider" ? providerSettings?.bankAccountNumber ?? null : platformAccount?.bankAccountNumber ?? null,
          }).onConflictDoNothing({
            target: [invoicesTable.subscriptionId, invoicesTable.billingStart],
          });
        },
      );
      if (!nextBillingDate) continue;
      await tx.update(subscriptionsTable)
        .set({ nextBillingDate })
        .where(eq(subscriptionsTable.id, subscription.id));
    }
  });
}

async function createMonthlySettlements(today: string): Promise<void> {
  const current = new Date(`${today}T00:00:00.000Z`);
  const firstOfCurrentMonth = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), 1));
  const lastOfPreviousMonth = new Date(firstOfCurrentMonth.getTime() - 86_400_000);
  const periodEnd = dateString(lastOfPreviousMonth);
  const periodStart = `${periodEnd.slice(0, 7)}-01`;
  const paidInvoices = await db.select({
    providerOrganizationId: invoicesTable.providerOrganizationId,
    invoiceId: invoicesTable.id,
    amount: invoicesTable.amount,
  }).from(invoicesTable)
    .where(and(
      eq(invoicesTable.status, "paid"),
      eq(invoicesTable.paymentMode, "fibra_managed"),
      gte(invoicesTable.billingStart, periodStart),
      lte(invoicesTable.billingStart, periodEnd),
    ));
  const refundsByProvider = new Map<string, number>();
  if (paidInvoices.length) {
    const refunds = await db.select({
      providerOrganizationId: invoicesTable.providerOrganizationId,
      amount: fibraInvoicePaymentRefundsTable.amount,
    }).from(fibraInvoicePaymentRefundsTable)
      .innerJoin(
        fibraInvoicePaymentClaimsTable,
        eq(fibraInvoicePaymentRefundsTable.claimId, fibraInvoicePaymentClaimsTable.id),
      )
      .innerJoin(invoicesTable, eq(fibraInvoicePaymentClaimsTable.invoiceId, invoicesTable.id))
      .where(and(
        eq(fibraInvoicePaymentClaimsTable.status, "confirmed"),
        eq(fibraInvoicePaymentClaimsTable.paymentMode, "fibra_managed"),
        eq(invoicesTable.status, "paid"),
        eq(invoicesTable.paymentMode, "fibra_managed"),
        gte(invoicesTable.billingStart, periodStart),
        lte(invoicesTable.billingStart, periodEnd),
      ));
    for (const refund of refunds) {
      refundsByProvider.set(
        refund.providerOrganizationId,
        (refundsByProvider.get(refund.providerOrganizationId) ?? 0) + refund.amount,
      );
    }
  }
  const totalsByProvider = new Map<string, number>();
  for (const invoice of paidInvoices) {
    totalsByProvider.set(
      invoice.providerOrganizationId,
      (totalsByProvider.get(invoice.providerOrganizationId) ?? 0) + invoice.amount,
    );
  }
  const totals = [...totalsByProvider.entries()].map(([providerOrganizationId, total]) => ({
    providerOrganizationId,
    grossAmount: Math.max(0, total - (refundsByProvider.get(providerOrganizationId) ?? 0)),
  }));
  if (!totals.length) return;
  await db.transaction(async (tx) => {
    for (const row of totals) {
      const grossAmount = Math.round(Number(row.grossAmount) * 100) / 100;
      const [settings] = await tx.select().from(fibraProviderSettingsTable)
        .where(eq(fibraProviderSettingsTable.organizationId, row.providerOrganizationId)).limit(1);
      const platformFee = Math.round(grossAmount * (settings?.platformCommissionBps ?? 0) * 100 / 10_000) / 100;
      const [existing] = await tx.select().from(fibraSettlementsTable)
        .where(and(
          eq(fibraSettlementsTable.providerOrganizationId, row.providerOrganizationId),
          eq(fibraSettlementsTable.periodStart, periodStart),
          eq(fibraSettlementsTable.periodEnd, periodEnd),
        ))
        .for("update")
        .limit(1);
      if (existing?.status === "pending") {
        await tx.update(fibraSettlementsTable).set({
          grossAmount,
          platformFee,
          netAmount: Math.max(0, grossAmount - platformFee - existing.slaPenalty),
        }).where(eq(fibraSettlementsTable.id, existing.id));
      } else if (!existing) {
        await tx.insert(fibraSettlementsTable).values({
          providerOrganizationId: row.providerOrganizationId,
          periodStart,
          periodEnd,
          grossAmount,
          platformFee,
          slaPenalty: 0,
          netAmount: Math.max(0, grossAmount - platformFee),
          currency: "IDR",
          status: "pending",
        }).onConflictDoNothing();
      }
    }
  });
}

let running = false;

export function startFibraJobs(): void {
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const now = new Date();
      await expireReservations(now);
      await createRecurringInvoices(dateString(now));
      await queueInvoiceReminders(dateString(now));
      await deliverInvoiceReminders(now);
      await deliverInvoicePaymentNotifications(now);
      await createMonthlySettlements(dateString(now));
    } catch (error) {
      logger.error({ err: error }, "Fibra scheduled work failed");
    } finally {
      running = false;
    }
  };
  void run();
  setInterval(() => void run(), 60_000).unref();
}
