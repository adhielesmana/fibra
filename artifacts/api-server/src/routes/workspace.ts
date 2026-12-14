import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import { db, fibraInvoiceReminderSchedulesTable, fibraWorkspaceBillingContactsTable, fibraWorkspaceInvitationsTable, membershipsTable, organizationsTable } from "@workspace/db";
import { sessionUser } from "../lib/auth";
import { getWorkspaceForUser } from "../lib/fibra-data";
import { sendBillingVerificationEmail } from "../lib/email";

const router: IRouter = Router();
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVITE_ROLES = ["admin", "member", "viewer"];

function fail(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function currentWorkspace(req: Request, res: Response) {
  const user = sessionUser(res);
  if (!user) {
    fail(res, 401, "Sign in to continue.");
    return null;
  }
  const workspace = await getWorkspaceForUser(user.id);
  if (!workspace) {
    fail(res, 403, "Create a Fibra workspace before continuing.");
    return null;
  }
  return { user, workspace };
}

function requireManager(role: string, res: Response): boolean {
  if (role === "owner" || role === "admin") return true;
  fail(res, 403, "Only workspace owners or admins can manage invitations.");
  return false;
}

router.get("/workspace/invitations", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  if (!requireManager(context.workspace.role, res)) return;
  const rows = await db
    .select({
      id: fibraWorkspaceInvitationsTable.id,
      email: fibraWorkspaceInvitationsTable.email,
      role: fibraWorkspaceInvitationsTable.role,
      status: fibraWorkspaceInvitationsTable.status,
      expiresAt: fibraWorkspaceInvitationsTable.expiresAt,
      createdAt: fibraWorkspaceInvitationsTable.createdAt,
    })
    .from(fibraWorkspaceInvitationsTable)
    .where(eq(fibraWorkspaceInvitationsTable.organizationId, context.workspace.id))
    .orderBy(desc(fibraWorkspaceInvitationsTable.createdAt));
  res.json(rows);
});

router.post("/workspace/invitations", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  if (!requireManager(context.workspace.role, res)) return;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = typeof body.role === "string" ? body.role : "member";
  if (!EMAIL_RE.test(email)) {
    fail(res, 400, "Enter a valid email address.");
    return;
  }
  if (!INVITE_ROLES.includes(role)) {
    fail(res, 400, "Choose a valid invitation role.");
    return;
  }
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
  const token = randomBytes(24).toString("hex");
  try {
    const [invitation] = await db
      .insert(fibraWorkspaceInvitationsTable)
      .values({
        organizationId: context.workspace.id,
        email,
        role,
        tokenHash: hashToken(token),
        invitedByUserId: context.user.id,
        expiresAt,
      })
      .returning({
        id: fibraWorkspaceInvitationsTable.id,
        email: fibraWorkspaceInvitationsTable.email,
        role: fibraWorkspaceInvitationsTable.role,
        status: fibraWorkspaceInvitationsTable.status,
        expiresAt: fibraWorkspaceInvitationsTable.expiresAt,
      });
    res.status(201).json({ ...invitation, acceptToken: token });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      fail(res, 409, "A pending invitation already exists for this email.");
      return;
    }
    throw error;
  }
});

router.delete("/workspace/invitations/:id", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  if (!requireManager(context.workspace.role, res)) return;
  const [updated] = await db
    .update(fibraWorkspaceInvitationsTable)
    .set({ status: "revoked" })
    .where(
      and(
        eq(fibraWorkspaceInvitationsTable.id, req.params.id),
        eq(fibraWorkspaceInvitationsTable.organizationId, context.workspace.id),
        eq(fibraWorkspaceInvitationsTable.status, "pending"),
      ),
    )
    .returning({ id: fibraWorkspaceInvitationsTable.id });
  if (!updated) {
    fail(res, 404, "Pending invitation not found.");
    return;
  }
  res.status(204).end();
});

router.post("/workspace/invitations/:id/resend", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  if (!requireManager(context.workspace.role, res)) return;
  const [invitation] = await db
    .select()
    .from(fibraWorkspaceInvitationsTable)
    .where(
      and(
        eq(fibraWorkspaceInvitationsTable.id, req.params.id),
        eq(fibraWorkspaceInvitationsTable.organizationId, context.workspace.id),
        eq(fibraWorkspaceInvitationsTable.status, "pending"),
      ),
    )
    .limit(1);
  if (!invitation) {
    fail(res, 404, "Pending invitation not found.");
    return;
  }
  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
  const [resent] = await db
    .update(fibraWorkspaceInvitationsTable)
    .set({ tokenHash: hashToken(token), expiresAt })
    .where(eq(fibraWorkspaceInvitationsTable.id, invitation.id))
    .returning({
      id: fibraWorkspaceInvitationsTable.id,
      email: fibraWorkspaceInvitationsTable.email,
      role: fibraWorkspaceInvitationsTable.role,
      status: fibraWorkspaceInvitationsTable.status,
      expiresAt: fibraWorkspaceInvitationsTable.expiresAt,
    });
  res.json({ ...resent, acceptToken: token });
});

router.patch("/workspace/members/:userId", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  if (!requireManager(context.workspace.role, res)) return;
  const userId = req.params.userId;
  if (typeof userId !== "string" || !userId) {
    fail(res, 400, "A valid user ID is required.");
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const role = typeof body.role === "string" ? body.role : "";
  if (!["owner", "admin", "member"].includes(role)) {
    fail(res, 400, "Role must be owner, admin, or member.");
    return;
  }
  const [existing] = await db
    .select()
    .from(membershipsTable)
    .where(
      and(
        eq(membershipsTable.organizationId, context.workspace.id),
        eq(membershipsTable.userId, userId),
      ),
    )
    .limit(1);
  if (!existing) {
    fail(res, 404, "Member not found in this workspace.");
    return;
  }
  if (existing.role === "owner" && role !== "owner") {
    const ownerCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(membershipsTable)
      .where(
        and(
          eq(membershipsTable.organizationId, context.workspace.id),
          eq(membershipsTable.role, "owner"),
        ),
      );
    if (Number(ownerCount[0]?.count ?? 0) <= 1) {
      fail(res, 409, "Cannot demote the last owner. Assign another owner first.");
      return;
    }
  }
  const [updated] = await db
    .update(membershipsTable)
    .set({ role })
    .where(
      and(
        eq(membershipsTable.organizationId, context.workspace.id),
        eq(membershipsTable.userId, userId),
      ),
    )
    .returning({ id: membershipsTable.id, userId: membershipsTable.userId, role: membershipsTable.role });
  res.json(updated);
});

router.delete("/workspace/members/:userId", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  if (!requireManager(context.workspace.role, res)) return;
  const userId = req.params.userId;
  if (typeof userId !== "string" || !userId) {
    fail(res, 400, "A valid user ID is required.");
    return;
  }
  const [existing] = await db
    .select()
    .from(membershipsTable)
    .where(
      and(
        eq(membershipsTable.organizationId, context.workspace.id),
        eq(membershipsTable.userId, userId),
      ),
    )
    .limit(1);
  if (!existing) {
    fail(res, 404, "Member not found in this workspace.");
    return;
  }
  if (existing.role === "owner") {
    const ownerCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(membershipsTable)
      .where(
        and(
          eq(membershipsTable.organizationId, context.workspace.id),
          eq(membershipsTable.role, "owner"),
        ),
      );
    if (Number(ownerCount[0]?.count ?? 0) <= 1) {
      fail(res, 409, "Cannot remove the last owner. Assign another owner first.");
      return;
    }
  }
  if (userId === context.user.id) {
    fail(res, 409, "You cannot remove yourself from this workspace.");
    return;
  }
  await db
    .delete(membershipsTable)
    .where(
      and(
        eq(membershipsTable.organizationId, context.workspace.id),
        eq(membershipsTable.userId, userId),
      ),
    );
  res.status(204).end();
});

router.post("/workspace/invitations/accept", async (req, res): Promise<void> => {
  const user = sessionUser(res);
  if (!user) {
    fail(res, 401, "Sign in to accept an invitation.");
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!token) {
    fail(res, 400, "An invitation token is required.");
    return;
  }
  const [invitation] = await db
    .select()
    .from(fibraWorkspaceInvitationsTable)
    .where(
      and(
        eq(fibraWorkspaceInvitationsTable.tokenHash, hashToken(token)),
        eq(fibraWorkspaceInvitationsTable.status, "pending"),
      ),
    )
    .limit(1);
  if (!invitation) {
    fail(res, 404, "Invitation not found or already used.");
    return;
  }
  if (invitation.expiresAt.getTime() <= Date.now()) {
    fail(res, 410, "This invitation has expired.");
    return;
  }
  if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
    fail(res, 403, "This invitation was sent to a different email address.");
    return;
  }
  await db
    .insert(membershipsTable)
    .values({ organizationId: invitation.organizationId, userId: user.id, role: invitation.role })
    .onConflictDoNothing();
  await db
    .update(fibraWorkspaceInvitationsTable)
    .set({ status: "accepted", acceptedByUserId: user.id, acceptedAt: new Date() })
    .where(eq(fibraWorkspaceInvitationsTable.id, invitation.id));
  res.json({ organizationId: invitation.organizationId, role: invitation.role });
});

router.post("/workspace/billing-contacts/verify", async (req, res): Promise<void> => {
  const user = sessionUser(res);
  if (!user) {
    fail(res, 401, "Sign in to verify a billing email.");
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!token) {
    fail(res, 400, "A verification token is required.");
    return;
  }
  const [contact] = await db
    .select()
    .from(fibraWorkspaceBillingContactsTable)
    .where(
      and(
        eq(fibraWorkspaceBillingContactsTable.verificationTokenHash, hashToken(token)),
      ),
    )
    .limit(1);
  if (!contact) {
    fail(res, 404, "Verification token not found or already used.");
    return;
  }
  if (!contact.verificationExpiresAt || contact.verificationExpiresAt.getTime() <= Date.now()) {
    fail(res, 410, "This verification link has expired.");
    return;
  }
  if (!contact.pendingEmail || contact.pendingEmail.toLowerCase() !== user.email.toLowerCase()) {
    fail(res, 403, "This verification link was sent to a different email address.");
    return;
  }
  await db
    .update(fibraWorkspaceBillingContactsTable)
    .set({
      verifiedEmail: contact.pendingEmail,
      pendingEmail: null,
      verificationTokenHash: null,
      verificationExpiresAt: null,
      updatedAt: new Date(),
    })
    .where(eq(fibraWorkspaceBillingContactsTable.organizationId, contact.organizationId));
  res.json({ verifiedEmail: contact.pendingEmail });
});

router.get("/workspace/reminder-schedules", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const rows = await db
    .select({
      id: fibraInvoiceReminderSchedulesTable.id,
      checkpointName: fibraInvoiceReminderSchedulesTable.checkpointName,
      daysOffset: fibraInvoiceReminderSchedulesTable.daysOffset,
      isEnabled: fibraInvoiceReminderSchedulesTable.isEnabled,
      createdAt: fibraInvoiceReminderSchedulesTable.createdAt,
      updatedAt: fibraInvoiceReminderSchedulesTable.updatedAt,
    })
    .from(fibraInvoiceReminderSchedulesTable)
    .where(eq(fibraInvoiceReminderSchedulesTable.organizationId, context.workspace.id))
    .orderBy(fibraInvoiceReminderSchedulesTable.daysOffset);
  res.json(rows);
});

router.post("/workspace/reminder-schedules", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const checkpointName = typeof body.checkpointName === "string" ? body.checkpointName.trim() : "";
  const daysOffset = typeof body.daysOffset === "number" ? body.daysOffset : Number(body.daysOffset);
  const isEnabled = typeof body.isEnabled === "boolean" ? body.isEnabled : true;
  if (!checkpointName) {
    fail(res, 400, "Checkpoint name is required.");
    return;
  }
  if (!Number.isFinite(daysOffset)) {
    fail(res, 400, "Days offset must be a number.");
    return;
  }
  const [schedule] = await db
    .insert(fibraInvoiceReminderSchedulesTable)
    .values({
      organizationId: context.workspace.id,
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
    })
    .returning();
  res.status(201).json(schedule);
});

router.delete("/workspace/reminder-schedules/:checkpointName", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const checkpointName = req.params.checkpointName;
  if (typeof checkpointName !== "string" || !checkpointName) {
    fail(res, 400, "A valid checkpoint name is required.");
    return;
  }
  const [deleted] = await db
    .delete(fibraInvoiceReminderSchedulesTable)
    .where(
      and(
        eq(fibraInvoiceReminderSchedulesTable.organizationId, context.workspace.id),
        eq(fibraInvoiceReminderSchedulesTable.checkpointName, checkpointName),
      ),
    )
    .returning();
  if (!deleted) {
    fail(res, 404, "Reminder schedule not found.");
    return;
  }
  res.sendStatus(204);
});

/** GET /workspace/members - List all workspace members with their roles */
router.get("/workspace/members", async (req, res): Promise<void> => {
  const context = await currentWorkspace(req, res);
  if (!context) return;
  const [members] = await db
    .select({
      userId: membershipsTable.userId,
      role: membershipsTable.role,
      joinedAt: membershipsTable.createdAt,
    })
    .from(membershipsTable)
    .where(eq(membershipsTable.organizationId, context.workspace.id))
    .orderBy(asc(membershipsTable.createdAt));
  res.json(members);
});

/** POST /workspace/billing-contact - Create a billing contact and send verification email */
router.post("/workspace/billing-contact", async (req, res): Promise<void> => {
  const user = sessionUser(res);
  if (!user) {
    fail(res, 401, "Sign in to send a billing verification email.");
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const organizationId = typeof body.organizationId === "string" ? body.organizationId : "";
  if (!email || !EMAIL_RE.test(email)) {
    fail(res, 400, "Enter a valid email address.");
    return;
  }
  if (!organizationId) {
    fail(res, 400, "Organization ID is required.");
    return;
  }
  const workspace = await getWorkspaceForUser(user.id);
  if (!workspace || workspace.id !== organizationId) {
    fail(res, 403, "Organization not found or access denied.");
    return;
  }
  await sendBillingVerificationEmail(organizationId, email, user.email);
  res.json({ status: "email_sent", email });
});

export default router;
