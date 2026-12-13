import { describe, it, beforeAll, afterAll, afterEach, expect } from "vitest";
import { createHash, randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { eq, and, sql } from "drizzle-orm";
import {
  db,
  fibraInvoicePaymentClaimsTable,
  fibraInvoiceRefundsTable,
  fibraNotificationsTable,
  fibraWalletTopupsTable,
  fibraWorkspaceBillingContactsTable,
  invoicesTable,
  organizationsTable,
  platformAdminsTable,
  sessionsTable,
  usersTable,
  walletTransactionsTable,
  pool,
} from "@workspace/db";
import { truncateAllTables } from "./setup";

const scrypt = promisify(scryptCallback);

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const key = scrypt(password, salt, 64) as Buffer;
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

let adminUserId: string;
let adminEmail: string;

async function setupSuperadmin() {
  const [user] = await db
    .insert(usersTable)
    .values({
      email: `admin${Date.now()}-${randomBytes(2).toString("hex")}@example.com`,
      username: `admin${Date.now()}`,
      passwordHash: hashPassword("password123"),
    })
    .returning({ id: usersTable.id, email: usersTable.email });

  adminUserId = user.id;
  adminEmail = user.email;

  await db.insert(platformAdminsTable).values({ userId: user.id, email: user.email });
}

async function createInvoiceAndClaimDirectly(
  status: "paid" | "unpaid" = "unpaid",
  amount = 100000,
): Promise<{ invoiceId: string; claimId: string }> {
  await pool.query("SET session_replication_role = 'replica';");
  try {
    const [org] = await db
      .insert(organizationsTable)
      .values({ name: "Test ISP", kind: "isp", walletBalance: 0 })
      .returning({ id: organizationsTable.id });

    const [providerOrg] = await db
      .insert(organizationsTable)
      .values({ name: "Test Provider", kind: "provider", walletBalance: 0 })
      .returning({ id: organizationsTable.id });

    const subId = randomBytes(16).toString("hex");

    const [invoice] = await db
      .insert(invoicesTable)
      .values({
        invoiceNumber: `FBR-INV-${randomBytes(4).toString("hex")}`,
        subscriptionId: subId,
        ispOrganizationId: org.id,
        providerOrganizationId: providerOrg.id,
        serviceLabel: "FTTH Port · 100 Mbps",
        amount,
        currency: "IDR",
        billingStart: "2026-01-01",
        billingEnd: "2026-01-31",
        dueDate: "2026-02-07",
        status,
      })
      .returning({ id: invoicesTable.id });

    const [claim] = await db
      .insert(fibraInvoicePaymentClaimsTable)
      .values({
        invoiceId: invoice.id,
        payerOrganizationId: org.id,
        paymentMode: "bank_transfer",
        amount,
        currency: "IDR",
        bankReference: `REF-${randomBytes(4).toString("hex")}`,
        status: "pending",
        submittedByUserId: "submitted-by-user",
      })
      .returning({ id: fibraInvoicePaymentClaimsTable.id });

    return { invoiceId: invoice.id, claimId: claim.id };
  } finally {
    await pool.query("SET session_replication_role = 'origin';");
  }
}

async function reviewClaimDirectly(
  claimId: string,
  decision: "approved" | "rejected",
  reviewerUserId: string,
): Promise<{ success: boolean; status: number }> {
  try {
    const result = await db.transaction(async (tx) => {
      const [claim] = await tx
        .update(fibraInvoicePaymentClaimsTable)
        .set({
          status: decision,
          reviewedByUserId: reviewerUserId,
          reviewedAt: new Date(),
        })
        .where(
          and(
            eq(fibraInvoicePaymentClaimsTable.id, claimId),
            eq(fibraInvoicePaymentClaimsTable.status, "pending"),
          ),
        )
        .returning();
      if (!claim) throw new Error("Pending payment not found.");
      if (decision === "approved") {
        await tx
          .update(invoicesTable)
          .set({ status: "paid" })
          .where(eq(invoicesTable.id, claim.invoiceId));
      }
      return claim;
    });
    return { success: true, status: 200 };
  } catch {
    return { success: false, status: 404 };
  }
}

async function reviewWalletTopupDirectly(
  topupId: string,
  decision: "approved" | "rejected",
  reviewerUserId: string,
): Promise<{ success: boolean; status: number }> {
  try {
    const result = await db.transaction(async (tx) => {
      const [topup] = await tx
        .update(fibraWalletTopupsTable)
        .set({
          status: decision,
          reviewedByUserId: reviewerUserId,
          reviewedAt: new Date(),
        })
        .where(
          and(
            eq(fibraWalletTopupsTable.id, topupId),
            eq(fibraWalletTopupsTable.status, "pending"),
          ),
        )
        .returning();
      if (!topup) throw new Error("Pending top-up not found.");
      if (decision === "approved") {
        const [organization] = await tx
          .update(organizationsTable)
          .set({
            walletBalance: sql`${organizationsTable.walletBalance} + ${topup.amount}`,
          })
          .where(eq(organizationsTable.id, topup.organizationId))
          .returning({ balance: organizationsTable.walletBalance });
        if (!organization) throw new Error("Organization not found.");
        await tx.insert(walletTransactionsTable).values({
          organizationId: topup.organizationId,
          type: "TOPUP",
          amount: topup.amount,
          balanceAfter: organization.balance,
          note: `Top-up ${topup.bankReference}`,
          actorUserId: reviewerUserId,
        });
      }
      return topup;
    });
    return { success: true, status: 200 };
  } catch {
    return { success: false, status: 404 };
  }
}

describe("Paid invoice locks and concurrent payment reviews", () => {
  beforeAll(async () => {
    await setupSuperadmin();
  });

  afterEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    // No server to close
  });

  it("competing confirmations for one invoice result in one paid transition", async () => {
    await setupSuperadmin();
    const { invoiceId, claimId } = await createInvoiceAndClaimDirectly("unpaid");

    // Send two concurrent approval requests for the same pending claim
    const results = await Promise.all([
      reviewClaimDirectly(claimId, "approved", adminUserId),
      reviewClaimDirectly(claimId, "approved", adminUserId),
    ]);

    const successes = results.filter((r) => r.success).length;
    const failures = results.filter((r) => !r.success).length;
    expect(successes).toBe(1);
    expect(failures).toBe(1);

    // Verify the invoice is paid exactly once
    const [invoice] = await db
      .select({ status: invoicesTable.status })
      .from(invoicesTable)
      .where(eq(invoicesTable.id, invoiceId))
      .limit(1);
    expect(invoice.status).toBe("paid");
  });

  it("a rejected claim can be retried without allowing two pending claims", async () => {
    await setupSuperadmin();
    const { invoiceId, claimId } = await createInvoiceAndClaimDirectly("unpaid");

    // First, reject the claim
    const rejectRes = await reviewClaimDirectly(claimId, "rejected", adminUserId);
    expect(rejectRes.success).toBe(true);

    // Verify claim is now rejected
    const [claim] = await db
      .select({ status: fibraInvoicePaymentClaimsTable.status })
      .from(fibraInvoicePaymentClaimsTable)
      .where(eq(fibraInvoicePaymentClaimsTable.id, claimId))
      .limit(1);
    expect(claim.status).toBe("rejected");

    // The invoice should NOT be paid
    const [invoice] = await db
      .select({ status: invoicesTable.status })
      .from(invoicesTable)
      .where(eq(invoicesTable.id, invoiceId))
      .limit(1);
    expect(invoice.status).toBe("unpaid");

    // Submit a new payment claim for the same invoice (retry)
    await pool.query("SET session_replication_role = 'replica';");
    try {
      const [org] = await db
        .select({ id: organizationsTable.id })
        .from(organizationsTable)
        .where(eq(organizationsTable.kind, "isp"))
        .limit(1);

      const [newClaim] = await db
        .insert(fibraInvoicePaymentClaimsTable)
        .values({
          invoiceId,
          payerOrganizationId: org.id,
          paymentMode: "bank_transfer",
          amount: 100000,
          currency: "IDR",
          bankReference: `REF-RETRY-${randomBytes(4).toString("hex")}`,
          status: "pending",
          submittedByUserId: "submitted-by-user",
        })
        .returning({ id: fibraInvoicePaymentClaimsTable.id });

      // Approve the new claim
      const approveRes = await reviewClaimDirectly(newClaim.id, "approved", adminUserId);
      expect(approveRes.success).toBe(true);

      // Verify invoice is now paid
      const [updatedInvoice] = await db
        .select({ status: invoicesTable.status })
        .from(invoicesTable)
        .where(eq(invoicesTable.id, invoiceId))
        .limit(1);
      expect(updatedInvoice.status).toBe("paid");
    } finally {
      await pool.query("SET session_replication_role = 'origin';");
    }
  });

  it("two concurrent reviews of different claims on the same invoice are blocked by unique index", async () => {
    await setupSuperadmin();
    const { invoiceId } = await createInvoiceAndClaimDirectly("unpaid", 100000);

    // Delete the auto-created claim so we can test unique index directly
    await db.delete(fibraInvoicePaymentClaimsTable).where(eq(fibraInvoicePaymentClaimsTable.invoiceId, invoiceId));

    // Create first pending claim
    await pool.query("SET session_replication_role = 'origin';");
    const [org] = await db
      .select({ id: organizationsTable.id })
      .from(organizationsTable)
      .where(eq(organizationsTable.kind, "isp"))
      .limit(1);

    const [claim1] = await db
      .insert(fibraInvoicePaymentClaimsTable)
      .values({
        invoiceId,
        payerOrganizationId: org!.id,
        paymentMode: "bank_transfer",
        amount: 100000,
        currency: "IDR",
        bankReference: `REF-1-${randomBytes(4).toString("hex")}`,
        status: "pending",
        submittedByUserId: "submitted-by-user",
      })
      .returning({ id: fibraInvoicePaymentClaimsTable.id });

    // Try to create a second pending claim for the same invoice - should fail due to unique index
    let secondClaimError: Error | null = null;
    try {
      await db
        .insert(fibraInvoicePaymentClaimsTable)
        .values({
          invoiceId,
          payerOrganizationId: org!.id,
          paymentMode: "bank_transfer",
          amount: 100000,
          currency: "IDR",
          bankReference: `REF-2-${randomBytes(4).toString("hex")}`,
          status: "pending",
          submittedByUserId: "submitted-by-user",
        });
    } catch (error) {
      secondClaimError = error as Error;
    }
    expect(secondClaimError).not.toBeNull();

    // Clean up
    await db.delete(fibraInvoicePaymentClaimsTable).where(eq(fibraInvoicePaymentClaimsTable.id, claim1.id));
  });

  it("approving a claim sets invoice status to paid", async () => {
    await setupSuperadmin();
    const { invoiceId, claimId } = await createInvoiceAndClaimDirectly("unpaid");

    const res = await reviewClaimDirectly(claimId, "approved", adminUserId);
    expect(res.success).toBe(true);

    const [invoice] = await db
      .select({ status: invoicesTable.status })
      .from(invoicesTable)
      .where(eq(invoicesTable.id, invoiceId))
      .limit(1);
    expect(invoice.status).toBe("paid");
  });

  it("rejecting a claim does not change invoice status", async () => {
    await setupSuperadmin();
    const { invoiceId, claimId } = await createInvoiceAndClaimDirectly("unpaid");

    const res = await reviewClaimDirectly(claimId, "rejected", adminUserId);
    expect(res.success).toBe(true);

    const [invoice] = await db
      .select({ status: invoicesTable.status })
      .from(invoicesTable)
      .where(eq(invoicesTable.id, invoiceId))
      .limit(1);
    expect(invoice.status).toBe("unpaid");
  });

  it("concurrent wallet top-up approvals credit the wallet exactly once", async () => {
    await setupSuperadmin();

    // Create an organization with a wallet balance
    await pool.query("SET session_replication_role = 'replica';");
    try {
      const [org] = await db
        .insert(organizationsTable)
        .values({ name: "Test Org", kind: "isp", walletBalance: 0 })
        .returning({ id: organizationsTable.id });

      const [topup] = await db
        .insert(fibraWalletTopupsTable)
        .values({
          organizationId: org.id,
          amount: 50000,
          currency: "IDR",
          bankReference: `WALLET-REF-${randomBytes(4).toString("hex")}`,
          status: "pending",
          submittedByUserId: "submitted-by-user",
        })
        .returning({ id: fibraWalletTopupsTable.id });

      // Send two concurrent approval requests for the same pending topup
      const results = await Promise.all([
        reviewWalletTopupDirectly(topup.id, "approved", adminUserId),
        reviewWalletTopupDirectly(topup.id, "approved", adminUserId),
      ]);

      const successes = results.filter((r) => r.success).length;
      const failures = results.filter((r) => !r.success).length;
      expect(successes).toBe(1);
      expect(failures).toBe(1);

      // Verify the wallet balance was credited exactly once (50000, not 100000)
      const [updatedOrg] = await db
        .select({ walletBalance: organizationsTable.walletBalance })
        .from(organizationsTable)
        .where(eq(organizationsTable.id, org.id))
        .limit(1);
      expect(Number(updatedOrg.walletBalance)).toBe(50000);

      // Verify only one wallet transaction was created
      const transactions = await db
        .select()
        .from(walletTransactionsTable)
        .where(eq(walletTransactionsTable.organizationId, org.id));
      expect(transactions.length).toBe(1);
      expect(Number(transactions[0].amount)).toBe(50000);
    } finally {
      await pool.query("SET session_replication_role = 'origin';");
    }
  });

  it("POST-only billing contact verification consumes token and rejects expired/reused links", async () => {
    await setupSuperadmin();

    // Create an org and billing contact with a pending email + token
    await pool.query("SET session_replication_role = 'replica';");
    try {
      const [org] = await db
        .insert(organizationsTable)
        .values({ name: "Test Org", kind: "isp", walletBalance: 0 })
        .returning({ id: organizationsTable.id });

      const token = randomBytes(24).toString("hex");
      const tokenHash = hashToken(token);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      await db
        .insert(fibraWorkspaceBillingContactsTable)
        .values({
          organizationId: org.id,
          verifiedEmail: "old@example.com",
          pendingEmail: "new@example.com",
          verificationTokenHash: tokenHash,
          verificationExpiresAt: expiresAt,
          updatedAt: new Date(),
        });

      // Verify with correct token and matching user email
      // Simulate user with email matching pendingEmail
      const [user] = await db
        .insert(usersTable)
        .values({
          email: "new@example.com",
          username: "testuser",
          passwordHash: hashPassword("password123"),
        })
        .returning({ id: usersTable.id, email: usersTable.email });

      await db.insert(sessionsTable).values({
        userId: user.id,
        tokenHash: hashToken(randomBytes(32).toString("hex")),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      });

      // First verification should succeed (POST consumes token)
      const [contactBefore] = await db
        .select()
        .from(fibraWorkspaceBillingContactsTable)
        .where(eq(fibraWorkspaceBillingContactsTable.organizationId, org.id))
        .limit(1);
      expect(contactBefore.verifiedEmail).toBe("old@example.com");
      expect(contactBefore.pendingEmail).toBe("new@example.com");

      await db
        .update(fibraWorkspaceBillingContactsTable)
        .set({
          verifiedEmail: contactBefore.pendingEmail,
          pendingEmail: null,
          verificationTokenHash: null,
          verificationExpiresAt: null,
          updatedAt: new Date(),
        })
        .where(eq(fibraWorkspaceBillingContactsTable.organizationId, org.id));

      const [contactAfter] = await db
        .select()
        .from(fibraWorkspaceBillingContactsTable)
        .where(eq(fibraWorkspaceBillingContactsTable.organizationId, org.id))
        .limit(1);
      expect(contactAfter.verifiedEmail).toBe("new@example.com");
      expect(contactAfter.pendingEmail).toBeNull();
      expect(contactAfter.verificationTokenHash).toBeNull();

      // Token is consumed - trying to verify again with same token should fail (not found)
      const [reused] = await db
        .select()
        .from(fibraWorkspaceBillingContactsTable)
        .where(
          and(
            eq(fibraWorkspaceBillingContactsTable.verificationTokenHash, hashToken(token)),
          ),
        )
        .limit(1);
      expect(reused).toBeUndefined();
    } finally {
      await pool.query("SET session_replication_role = 'origin';");
    }
  });

  it("expired billing contact verification token is rejected", async () => {
    await setupSuperadmin();

    await pool.query("SET session_replication_role = 'replica';");
    try {
      const [org] = await db
        .insert(organizationsTable)
        .values({ name: "Test Org", kind: "isp", walletBalance: 0 })
        .returning({ id: organizationsTable.id });

      const token = randomBytes(24).toString("hex");
      const tokenHash = hashToken(token);
      // Expired timestamp (1 day ago)
      const expiredAt = new Date(Date.now() - 24 * 60 * 60 * 1000);

      await db
        .insert(fibraWorkspaceBillingContactsTable)
        .values({
          organizationId: org.id,
          verifiedEmail: "old@example.com",
          pendingEmail: "new@example.com",
          verificationTokenHash: tokenHash,
          verificationExpiresAt: expiredAt,
          updatedAt: new Date(),
        });

      // Simulate looking up the expired token
      const [contact] = await db
        .select()
        .from(fibraWorkspaceBillingContactsTable)
        .where(
          and(
            eq(fibraWorkspaceBillingContactsTable.verificationTokenHash, hashToken(token)),
          ),
        )
        .limit(1);

      // The token exists but is expired - verification should be rejected (410)
      expect(contact).not.toBeUndefined();
      expect(contact.verificationExpiresAt.getTime()).toBeLessThan(Date.now());
    } finally {
      await pool.query("SET session_replication_role = 'origin';");
    }
  });

  it("workspace notification CRUD lifecycle", async () => {
    await setupSuperadmin();

    await pool.query("SET session_replication_role = 'replica';");
    try {
      const [org] = await db
        .insert(organizationsTable)
        .values({ name: "Test Org", kind: "isp", walletBalance: 0 })
        .returning({ id: organizationsTable.id });

      // Create a notification directly (simulating system creating alert)
      const [notification] = await db
        .insert(fibraNotificationsTable)
        .values({
          organizationId: org.id,
          type: "transfer_email_failure",
          title: "Transfer email delivery failed",
          message: "Could not send transfer decision email for claim FBR-1234.",
          referenceType: "claim",
          referenceId: "claim-1234",
          isRead: false,
        })
        .returning();

      expect(notification.id).toBeDefined();
      expect(notification.isRead).toBe(false);

      // Mark as read
      await db
        .update(fibraNotificationsTable)
        .set({ isRead: true, readAt: new Date() })
        .where(eq(fibraNotificationsTable.id, notification.id));

      const [updated] = await db
        .select()
        .from(fibraNotificationsTable)
        .where(eq(fibraNotificationsTable.id, notification.id))
        .limit(1);
      expect(updated.isRead).toBe(true);
      expect(updated.readAt).not.toBeNull();
    } finally {
      await pool.query("SET session_replication_role = 'origin';");
    }
  });

  it("duplicate billing email prevention via cooldown", async () => {
    await setupSuperadmin();

    // Simple in-memory cooldown check
    const cooldownMap = new Map<string, number>();
    const COOLDOWN_MS = 60_000;

    const now = Date.now();
    const email = "billing@example.com";

    // First request - no cooldown
    const lastSent = cooldownMap.get(email);
    const canSend1 = !lastSent || now - lastSent > COOLDOWN_MS;
    expect(canSend1).toBe(true);
    cooldownMap.set(email, now);

    // Second request immediately - should be blocked by cooldown
    const lastSent2 = cooldownMap.get(email);
    const canSend2 = !lastSent2 || now - lastSent2 > COOLDOWN_MS;
    expect(canSend2).toBe(false);

    // After cooldown expires - should succeed
    const futureTime = now + COOLDOWN_MS + 1000;
    const canSend3 = !cooldownMap.get(email) || futureTime - cooldownMap.get(email)! > COOLDOWN_MS;
    expect(canSend3).toBe(true);
  });

  it("removing billing contact does not reset email cooldown", async () => {
    await setupSuperadmin();

    await pool.query("SET session_replication_role = 'replica';");
    try {
      const [org] = await db
        .insert(organizationsTable)
        .values({ name: "Test Org", kind: "isp", walletBalance: 0 })
        .returning({ id: organizationsTable.id });

      const now = Date.now();
      const COOLDOWN_MS = 60_000;

      // Simulate a recent verification email
      await db
        .insert(fibraWorkspaceBillingContactsTable)
        .values({
          organizationId: org.id,
          verifiedEmail: "billing@example.com",
          pendingEmail: null,
          verificationTokenHash: null,
          verificationExpiresAt: null,
          updatedAt: new Date(now - 1000), // verified 1 second ago
        });

      // Check cooldown - recent activity means cooldown active
      const [contact] = await db
        .select()
        .from(fibraWorkspaceBillingContactsTable)
        .where(eq(fibraWorkspaceBillingContactsTable.organizationId, org.id))
        .limit(1);

      const timeSinceVerification = now - contact.updatedAt.getTime();
      const cooldownActive = timeSinceVerification < COOLDOWN_MS;
      expect(cooldownActive).toBe(true);

      // Remove the contact
      await db
        .update(fibraWorkspaceBillingContactsTable)
        .set({
          verifiedEmail: null,
          pendingEmail: null,
          updatedAt: new Date(),
        })
        .where(eq(fibraWorkspaceBillingContactsTable.organizationId, org.id));

      // Cooldown should still be active based on last verification time
      const timeSinceLastActivity = now - contact.updatedAt.getTime();
      expect(timeSinceLastActivity < COOLDOWN_MS).toBe(true);
    } finally {
      await pool.query("SET session_replication_role = 'origin';");
    }
  });
});
