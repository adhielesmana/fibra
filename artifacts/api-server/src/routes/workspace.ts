import { createHash, randomBytes } from "node:crypto";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  AcceptWorkspaceInvitationBody,
  AcceptWorkspaceInvitationResponse,
  CreateWorkspaceInvitationBody,
  CreateWorkspaceInvitationResponse,
  GetWorkspaceBillingContactResponse,
  GetWorkspaceBillingReminderScheduleResponse,
  ListWorkspaceMembersResponse,
  RequestWorkspaceBillingContactBody,
  RequestWorkspaceBillingContactResponse,
  UpdateWorkspaceMemberRoleBody,
  UpdateWorkspaceMemberRoleParams,
  UpdateWorkspaceMemberRoleResponse,
  UpdateWorkspaceBillingReminderScheduleBody,
  UpdateWorkspaceBillingReminderScheduleResponse,
  RemoveWorkspaceMemberParams,
  RevokeWorkspaceInvitationParams,
  ResendWorkspaceInvitationParams,
  ResendWorkspaceInvitationResponse,
  VerifyWorkspaceBillingContactQueryParams,
} from "@workspace/api-zod";
import {
  db,
  fibraWorkspaceBillingContactsTable,
  fibraWorkspaceBillingReminderSchedulesTable,
  fibraWorkspaceInvitationsTable,
  membershipsTable,
  organizationsTable,
  usersTable,
} from "@workspace/db";
import { getWorkspaceForUser, getWorkspacesForUser, type WorkspaceContext } from "../lib/fibra-data";
import { getAuth, normalizeEmail, sessionUser } from "../lib/auth";
import {
  createBillingContactSecurityNotice,
  escapeHtml,
  isEmailDeliveryConfigured,
  sendTransactionalEmail,
} from "../lib/email";
import { hashWorkspaceInvitationToken } from "../lib/workspace-invitations";
import { DEFAULT_REMINDER_CHECKPOINTS } from "../lib/fibra-billing";

const router: IRouter = Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const invitationLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const billingContactVerificationLifetimeMs = 24 * 60 * 60 * 1000;
const billingContactVerificationCooldownMs = 5 * 60 * 1000;

function fail(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

function isPendingWorkspaceInvitationConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const databaseError = error as { code?: unknown; constraint?: unknown };
  return databaseError.code === "23505"
    && databaseError.constraint === "fibra_workspace_invites_pending_email_idx";
}

function billingContactVerificationPage(token?: string): string {
  const canConfirm = token !== undefined;
  const content = canConfirm
    ? `<p>Confirm that this address should receive bank-transfer decision notices for your workspace.</p><form method="post" action="/api/workspace/billing-contact/verify"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">Confirm billing email</button></form>`
    : "<p>This verification link is invalid, expired, or has already been used. Ask a workspace owner to send a new verification email.</p>";
  const title = canConfirm ? "Confirm billing email" : "Verification link unavailable";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><title>${title}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f7f8;color:#20333a;font:16px/1.5 system-ui,sans-serif}.card{box-sizing:border-box;width:min(92vw,440px);padding:32px;border:1px solid #dce4e7;border-radius:12px;background:#fff;box-shadow:0 12px 36px #17333a12}h1{margin:0 0 12px;font-size:24px}p{color:#53656c}button{margin-top:8px;padding:12px 18px;border:0;border-radius:6px;background:#176b5b;color:#fff;font:inherit;font-weight:600;cursor:pointer}button:focus-visible{outline:3px solid #9bcaef;outline-offset:3px}</style></head><body><main class="card"><h1>${title}</h1>${content}</main></body></html>`;
}

function sendBillingContactVerificationPage(res: Response, token?: string): void {
  res.set({
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
  });
  res.status(token ? 200 : 400).type("html").send(billingContactVerificationPage(token));
}

async function currentContext(req: Request, res: Response) {
  const userId = getAuth(req).userId;
  if (!userId) {
    fail(res, 401, "Sign in to continue.");
    return null;
  }
  const workspace = await getWorkspaceForUser(userId, req.header("x-fibra-workspace-id"));
  if (!workspace) {
    fail(res, 403, "Choose a workspace you belong to.");
    return null;
  }
  return { userId, workspace };
}

function requireManager(workspace: WorkspaceContext, res: Response): boolean {
  if (workspace.role === "owner" || workspace.role === "admin") return true;
  fail(res, 403, "Only workspace owners and admins can manage invitations.");
  return false;
}

function requireIspOwner(workspace: WorkspaceContext, res: Response): boolean {
  if (workspace.kind === "isp" && workspace.role === "owner") return true;
  fail(res, 403, "Only ISP workspace owners can manage the billing contact.");
  return false;
}

function requireIspBillingManager(workspace: WorkspaceContext, res: Response): boolean {
  if (workspace.kind === "isp" && (workspace.role === "owner" || workspace.role === "admin")) return true;
  fail(res, 403, "Only ISP workspace owners and admins can manage billing reminders.");
  return false;
}

type BillingReminderScheduleRouteDependencies = {
  db: typeof db;
  getUserId: (req: Request) => string | null;
  getWorkspaceForUser: typeof getWorkspaceForUser;
  now: () => Date;
};

export function createWorkspaceBillingReminderScheduleRouter(
  overrides: Partial<BillingReminderScheduleRouteDependencies> = {},
): IRouter {
  const scheduleRouter: IRouter = Router();
  const scheduleDb = overrides.db ?? db;
  const getUserId = overrides.getUserId ?? ((req) => getAuth(req).userId);
  const resolveWorkspace = overrides.getWorkspaceForUser ?? getWorkspaceForUser;
  const now = overrides.now ?? (() => new Date());

  async function scheduleContext(req: Request, res: Response) {
    const userId = getUserId(req);
    if (!userId) {
      fail(res, 401, "Sign in to continue.");
      return null;
    }
    const workspace = await resolveWorkspace(userId, req.header("x-fibra-workspace-id"));
    if (!workspace) {
      fail(res, 403, "Choose a workspace you belong to.");
      return null;
    }
    if (!requireIspBillingManager(workspace, res)) return null;
    return { workspace };
  }

  scheduleRouter.get("/workspace/billing-reminder-schedule", async (req, res): Promise<void> => {
    const context = await scheduleContext(req, res);
    if (!context) return;
    const [schedule] = await scheduleDb.select().from(fibraWorkspaceBillingReminderSchedulesTable)
      .where(eq(fibraWorkspaceBillingReminderSchedulesTable.organizationId, context.workspace.id))
      .limit(1);
    res.json(GetWorkspaceBillingReminderScheduleResponse.parse({
      checkpoints: schedule?.checkpoints ?? DEFAULT_REMINDER_CHECKPOINTS,
    }));
  });

  scheduleRouter.put("/workspace/billing-reminder-schedule", async (req, res): Promise<void> => {
    const context = await scheduleContext(req, res);
    if (!context) return;
    const parsed = UpdateWorkspaceBillingReminderScheduleBody.safeParse(req.body);
    if (!parsed.success) {
      fail(res, 400, parsed.error.message);
      return;
    }
    const checkpoints = [...parsed.data.checkpoints].sort((a, b) => a - b);
    if (new Set(checkpoints).size !== checkpoints.length) {
      fail(res, 400, "Each reminder checkpoint must be unique.");
      return;
    }
    const updatedAt = now();
    const [schedule] = await scheduleDb.insert(fibraWorkspaceBillingReminderSchedulesTable).values({
      organizationId: context.workspace.id,
      checkpoints,
      updatedAt,
    }).onConflictDoUpdate({
      target: fibraWorkspaceBillingReminderSchedulesTable.organizationId,
      set: { checkpoints, updatedAt },
    }).returning();
    res.json(UpdateWorkspaceBillingReminderScheduleResponse.parse({ checkpoints: schedule.checkpoints }));
  });

  return scheduleRouter;
}

type BillingContactRouteDependencies = {
  db: typeof db;
  getUserId: (req: Request) => string | null;
  getWorkspaceForUser: typeof getWorkspaceForUser;
  isEmailDeliveryConfigured: typeof isEmailDeliveryConfigured;
  sendTransactionalEmail: typeof sendTransactionalEmail;
  now: () => Date;
};

export function createWorkspaceBillingContactRouter(
  overrides: Partial<BillingContactRouteDependencies> = {},
): IRouter {
  const billingRouter: IRouter = Router();
  const billingDb = overrides.db ?? db;
  const getUserId = overrides.getUserId ?? ((req) => getAuth(req).userId);
  const resolveWorkspace = overrides.getWorkspaceForUser ?? getWorkspaceForUser;
  const emailDeliveryConfigured = overrides.isEmailDeliveryConfigured ?? isEmailDeliveryConfigured;
  const sendEmail = overrides.sendTransactionalEmail ?? sendTransactionalEmail;
  const now = overrides.now ?? (() => new Date());

  async function billingContext(req: Request, res: Response) {
    const userId = getUserId(req);
    if (!userId) {
      fail(res, 401, "Sign in to continue.");
      return null;
    }
    const workspace = await resolveWorkspace(userId, req.header("x-fibra-workspace-id"));
    if (!workspace) {
      fail(res, 403, "Choose a workspace you belong to.");
      return null;
    }
    return { userId, workspace };
  }

  billingRouter.get("/workspace/billing-contact/verify", async (req, res): Promise<void> => {
    const parsed = VerifyWorkspaceBillingContactQueryParams.safeParse(req.query);
    if (!parsed.success) {
      sendBillingContactVerificationPage(res);
      return;
    }

    const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
    const currentTime = now();
    const [contact] = await billingDb.select().from(fibraWorkspaceBillingContactsTable)
      .where(eq(fibraWorkspaceBillingContactsTable.verificationTokenHash, tokenHash))
      .limit(1);
    if (!contact?.pendingEmail || !contact.verificationExpiresAt || contact.verificationExpiresAt <= currentTime) {
      sendBillingContactVerificationPage(res);
      return;
    }
    sendBillingContactVerificationPage(res, parsed.data.token);
  });

  billingRouter.post("/workspace/billing-contact/verify", async (req, res): Promise<void> => {
    const parsed = VerifyWorkspaceBillingContactQueryParams.safeParse({ token: req.body?.token });
    if (!parsed.success) {
      sendBillingContactVerificationPage(res);
      return;
    }

    const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
    const currentTime = now();
    let verified = false;
    await billingDb.transaction(async (tx) => {
      const [contact] = await tx.select().from(fibraWorkspaceBillingContactsTable)
        .where(eq(fibraWorkspaceBillingContactsTable.verificationTokenHash, tokenHash))
        .for("update")
        .limit(1);
      if (!contact?.pendingEmail || !contact.verificationExpiresAt || contact.verificationExpiresAt <= currentTime) {
        return;
      }
      await tx.update(fibraWorkspaceBillingContactsTable).set({
        verifiedEmail: contact.pendingEmail,
        pendingEmail: null,
        verificationTokenHash: null,
        verificationExpiresAt: null,
        updatedAt: currentTime,
      }).where(eq(fibraWorkspaceBillingContactsTable.organizationId, contact.organizationId));
      verified = true;
    });
    if (!verified) {
      sendBillingContactVerificationPage(res);
      return;
    }
    const origin = (process.env.APP_ORIGIN || "").replace(/\/+$/, "");
    const destination = `${origin}/team?billingContact=verified`;
    res.redirect(302, destination);
  });

  billingRouter.get("/workspace/billing-contact", async (req, res): Promise<void> => {
    const context = await billingContext(req, res);
    if (!context) return;
    if (!requireIspOwner(context.workspace, res)) return;
    const [contact] = await billingDb.select().from(fibraWorkspaceBillingContactsTable)
      .where(eq(fibraWorkspaceBillingContactsTable.organizationId, context.workspace.id))
      .limit(1);
    res.json(billingContactResponse(contact));
  });

  billingRouter.post("/workspace/billing-contact", async (req, res): Promise<void> => {
    const context = await billingContext(req, res);
    if (!context) return;
    if (!requireIspOwner(context.workspace, res)) return;
    const parsed = RequestWorkspaceBillingContactBody.safeParse(req.body);
    if (!parsed.success) {
      fail(res, 400, parsed.error.message);
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const [existing] = await billingDb.select().from(fibraWorkspaceBillingContactsTable)
      .where(eq(fibraWorkspaceBillingContactsTable.organizationId, context.workspace.id))
      .limit(1);
    if (existing?.verifiedEmail === email && !existing.pendingEmail) {
      res.json(billingContactResponse(existing));
      return;
    }
    if (!emailDeliveryConfigured()) {
      fail(res, 503, "Configure EMAIL_SMTP_URL and EMAIL_FROM before verifying a billing contact.");
      return;
    }
    const origin = (process.env.APP_ORIGIN || "").replace(/\/+$/, "");
    if (!origin) {
      fail(res, 503, "Configure APP_ORIGIN before verifying a billing contact.");
      return;
    }

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const currentTime = now();
    const expiresAt = new Date(currentTime.getTime() + billingContactVerificationLifetimeMs);
    const requestResult = await billingDb.transaction(async (tx) => {
      await tx.insert(fibraWorkspaceBillingContactsTable).values({
        organizationId: context.workspace.id,
        updatedAt: currentTime,
      }).onConflictDoNothing();
      const [lockedContact] = await tx.select().from(fibraWorkspaceBillingContactsTable)
        .where(eq(fibraWorkspaceBillingContactsTable.organizationId, context.workspace.id))
        .for("update")
        .limit(1);
      if (lockedContact?.lastVerificationRequestAt) {
        const elapsedMs = currentTime.getTime() - lockedContact.lastVerificationRequestAt.getTime();
        if (elapsedMs < billingContactVerificationCooldownMs) {
          return {
            throttled: true as const,
            retryAfterSeconds: Math.ceil((billingContactVerificationCooldownMs - elapsedMs) / 1000),
          };
        }
      }
      const [contact] = await tx.update(fibraWorkspaceBillingContactsTable).set({
        pendingEmail: email,
        verificationTokenHash: tokenHash,
        verificationExpiresAt: expiresAt,
        lastVerificationRequestAt: currentTime,
        updatedAt: currentTime,
      }).where(eq(fibraWorkspaceBillingContactsTable.organizationId, context.workspace.id)).returning();
      return { throttled: false as const, contact };
    });
    if (requestResult.throttled) {
      res.setHeader("Retry-After", String(requestResult.retryAfterSeconds));
      fail(res, 429, `A verification email was requested recently. Try again in about ${Math.ceil(requestResult.retryAfterSeconds / 60)} minute${requestResult.retryAfterSeconds > 60 ? "s" : ""}.`);
      return;
    }
    const contact = requestResult.contact;

    const verificationUrl = `${origin}/api/workspace/billing-contact/verify?token=${encodeURIComponent(token)}`;
    try {
      await sendEmail({
        to: email,
        subject: `Verify the billing email for ${context.workspace.name}`,
        text: `Confirm this address for bank-transfer decision notices from ${context.workspace.name}: ${verificationUrl}\nThis link expires in 24 hours.`,
        html: `<main><h1>Verify billing email</h1><p>Confirm <strong>${escapeHtml(email)}</strong> as the billing contact for <strong>${escapeHtml(context.workspace.name)}</strong>.</p><p><a href="${escapeHtml(verificationUrl)}">Verify billing email</a></p><p>This link expires in 24 hours.</p></main>`,
        messageId: `<fibra-billing-contact-${context.workspace.id}@fibra>`,
      });
    } catch {
      await billingDb.update(fibraWorkspaceBillingContactsTable).set({
        pendingEmail: null,
        verificationTokenHash: null,
        verificationExpiresAt: null,
        lastVerificationRequestAt: null,
        updatedAt: now(),
      }).where(and(
        eq(fibraWorkspaceBillingContactsTable.organizationId, context.workspace.id),
        eq(fibraWorkspaceBillingContactsTable.verificationTokenHash, tokenHash),
      ));
      fail(res, 502, "The verification email could not be sent. Check email settings and retry.");
      return;
    }
    if (existing?.verifiedEmail && existing.verifiedEmail !== email) {
      try {
        await sendEmail({
          ...createBillingContactSecurityNotice({
            to: existing.verifiedEmail,
            workspaceName: context.workspace.name,
            change: "replacement_requested",
            replacementEmail: email,
          }),
          messageId: `<fibra-billing-contact-security-${context.workspace.id}-${currentTime.getTime()}@fibra>`,
        });
      } catch {
        // A security notice must not block a valid replacement request.
      }
    }
    res.json(RequestWorkspaceBillingContactResponse.parse(billingContactResponse(contact)));
  });

  billingRouter.delete("/workspace/billing-contact", async (req, res): Promise<void> => {
    const context = await billingContext(req, res);
    if (!context) return;
    if (!requireIspOwner(context.workspace, res)) return;
    const [existing] = await billingDb.select().from(fibraWorkspaceBillingContactsTable)
      .where(eq(fibraWorkspaceBillingContactsTable.organizationId, context.workspace.id))
      .limit(1);
    await billingDb.update(fibraWorkspaceBillingContactsTable).set({
      verifiedEmail: null,
      pendingEmail: null,
      verificationTokenHash: null,
      verificationExpiresAt: null,
      updatedAt: now(),
    }).where(eq(fibraWorkspaceBillingContactsTable.organizationId, context.workspace.id));
    if (existing?.verifiedEmail && emailDeliveryConfigured()) {
      try {
        await sendEmail({
          ...createBillingContactSecurityNotice({
            to: existing.verifiedEmail,
            workspaceName: context.workspace.name,
            change: "contact_removed",
          }),
          messageId: `<fibra-billing-contact-removed-${context.workspace.id}-${now().getTime()}@fibra>`,
        });
      } catch {
        // Removal is complete even if the former contact cannot be notified.
      }
    }
    res.sendStatus(204);
  });

  return billingRouter;
}

function billingContactResponse(contact?: typeof fibraWorkspaceBillingContactsTable.$inferSelect) {
  return GetWorkspaceBillingContactResponse.parse({
    email: contact?.verifiedEmail ?? null,
    pendingEmail: contact?.verificationExpiresAt && contact.verificationExpiresAt > new Date()
      ? contact.pendingEmail
      : null,
  });
}

function publicInvitation(invitation: typeof fibraWorkspaceInvitationsTable.$inferSelect) {
  const status = invitation.status === "pending" && invitation.expiresAt <= new Date()
    ? "expired"
    : invitation.status;
  return {
    id: invitation.id,
    email: invitation.email,
    role: invitation.role,
    status,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
  };
}

router.use(createWorkspaceBillingContactRouter());
router.use(createWorkspaceBillingReminderScheduleRouter());

type WorkspaceMemberAdminDependencies = {
  db: typeof db;
  getUserId: (req: Request) => string | null;
  getWorkspaceForUser: typeof getWorkspaceForUser;
};

export function createWorkspaceMemberAdminRouter(
  overrides: Partial<WorkspaceMemberAdminDependencies> = {},
): IRouter {
  const memberRouter: IRouter = Router();
  const memberDb = overrides.db ?? db;
  const getUserId = overrides.getUserId ?? ((req) => getAuth(req).userId);
  const resolveWorkspace = overrides.getWorkspaceForUser ?? getWorkspaceForUser;

  async function ownerContext(req: Request, res: Response) {
    const userId = getUserId(req);
    if (!userId) {
      fail(res, 401, "Sign in to continue.");
      return null;
    }
    const workspace = await resolveWorkspace(userId, req.header("x-fibra-workspace-id"));
    if (!workspace) {
      fail(res, 403, "Choose a workspace you belong to.");
      return null;
    }
    return { userId, workspace };
  }

  memberRouter.patch("/workspace/members/:userId", async (req, res): Promise<void> => {
    const context = await ownerContext(req, res);
    if (!context) return;
    const params = UpdateWorkspaceMemberRoleParams.safeParse(req.params);
    if (!params.success) {
      fail(res, 400, params.error.message);
      return;
    }
    const parsed = UpdateWorkspaceMemberRoleBody.safeParse(req.body);
    if (!parsed.success) {
      fail(res, 400, parsed.error.message);
      return;
    }

    const result: {
      failure: { status: number; message: string } | null;
      updated?: { userId: string; role: "admin" | "member" };
    } = { failure: null };
    await memberDb.transaction(async (tx) => {
      const [organization] = await tx.select({ id: organizationsTable.id })
        .from(organizationsTable)
        .where(eq(organizationsTable.id, context.workspace.id))
        .for("update")
        .limit(1);
      if (!organization) {
        result.failure = { status: 404, message: "Workspace not found." };
        return;
      }
      const [actorMembership] = await tx.select({ role: membershipsTable.role })
        .from(membershipsTable)
        .where(and(
          eq(membershipsTable.organizationId, context.workspace.id),
          eq(membershipsTable.userId, context.userId),
        ))
        .for("update")
        .limit(1);
      if (actorMembership?.role !== "owner") {
        result.failure = { status: 403, message: "Only workspace owners can manage member roles." };
        return;
      }
      const [target] = await tx.select({
        userId: membershipsTable.userId,
        role: membershipsTable.role,
      }).from(membershipsTable)
        .where(and(
          eq(membershipsTable.organizationId, context.workspace.id),
          eq(membershipsTable.userId, params.data.userId),
        ))
        .for("update")
        .limit(1);
      if (!target) {
        result.failure = { status: 404, message: "Workspace member not found." };
        return;
      }
      if (target.role === "owner") {
        result.failure = { status: 409, message: "Workspace owners cannot be changed to admin or member." };
        return;
      }
      const [membership] = await tx.update(membershipsTable)
        .set({ role: parsed.data.role })
        .where(and(
          eq(membershipsTable.organizationId, context.workspace.id),
          eq(membershipsTable.userId, params.data.userId),
        ))
        .returning({ userId: membershipsTable.userId, role: membershipsTable.role });
      result.updated = membership as { userId: string; role: "admin" | "member" } | undefined;
    });

    if (result.failure) {
      fail(res, result.failure.status, result.failure.message);
      return;
    }
    if (!result.updated) {
      fail(res, 404, "Workspace member not found.");
      return;
    }
    res.json(UpdateWorkspaceMemberRoleResponse.parse(result.updated));
  });

  memberRouter.delete("/workspace/members/:userId", async (req, res): Promise<void> => {
    const context = await ownerContext(req, res);
    if (!context) return;
    const params = RemoveWorkspaceMemberParams.safeParse(req.params);
    if (!params.success) {
      fail(res, 400, params.error.message);
      return;
    }

    const result: { failure: { status: number; message: string } | null; removed: boolean } = {
      failure: null,
      removed: false,
    };
    await memberDb.transaction(async (tx) => {
      const [organization] = await tx.select({ id: organizationsTable.id })
        .from(organizationsTable)
        .where(eq(organizationsTable.id, context.workspace.id))
        .for("update")
        .limit(1);
      if (!organization) {
        result.failure = { status: 404, message: "Workspace not found." };
        return;
      }
      const [actorMembership] = await tx.select({ role: membershipsTable.role })
        .from(membershipsTable)
        .where(and(
          eq(membershipsTable.organizationId, context.workspace.id),
          eq(membershipsTable.userId, context.userId),
        ))
        .for("update")
        .limit(1);
      if (actorMembership?.role !== "owner") {
        result.failure = { status: 403, message: "Only workspace owners can remove members." };
        return;
      }
      const [target] = await tx.select({
        userId: membershipsTable.userId,
        role: membershipsTable.role,
      }).from(membershipsTable)
        .where(and(
          eq(membershipsTable.organizationId, context.workspace.id),
          eq(membershipsTable.userId, params.data.userId),
        ))
        .for("update")
        .limit(1);
      if (!target) {
        result.failure = { status: 404, message: "Workspace member not found." };
        return;
      }
      if (target.role === "owner") {
        const owners = await tx.select({ userId: membershipsTable.userId })
          .from(membershipsTable)
          .where(and(
            eq(membershipsTable.organizationId, context.workspace.id),
            eq(membershipsTable.role, "owner"),
          ))
          .for("update")
          .limit(2);
        if (owners.length <= 1) {
          result.failure = { status: 409, message: "The last workspace owner cannot be removed." };
          return;
        }
      }
      const deleted = await tx.delete(membershipsTable)
        .where(and(
          eq(membershipsTable.organizationId, context.workspace.id),
          eq(membershipsTable.userId, params.data.userId),
        ))
        .returning({ userId: membershipsTable.userId });
      result.removed = deleted.length > 0;
    });

    if (result.failure) {
      fail(res, result.failure.status, result.failure.message);
      return;
    }
    if (!result.removed) {
      fail(res, 404, "Workspace member not found.");
      return;
    }
    res.sendStatus(204);
  });

  return memberRouter;
}

router.use(createWorkspaceMemberAdminRouter());

router.get("/workspace/members", async (req, res): Promise<void> => {
  const context = await currentContext(req, res);
  if (!context) return;
  const [members, invitations] = await Promise.all([
    db.select({
      userId: membershipsTable.userId,
      role: membershipsTable.role,
      joinedAt: membershipsTable.createdAt,
    }).from(membershipsTable)
      .where(eq(membershipsTable.organizationId, context.workspace.id))
      .orderBy(asc(membershipsTable.createdAt)),
    db.select().from(fibraWorkspaceInvitationsTable)
      .where(eq(fibraWorkspaceInvitationsTable.organizationId, context.workspace.id))
      .orderBy(asc(fibraWorkspaceInvitationsTable.createdAt)),
  ]);
  const memberIds = members.map(({ userId }) => userId).filter((userId) => UUID_RE.test(userId));
  const users = memberIds.length
    ? await db.select({ id: usersTable.id, email: usersTable.email })
      .from(usersTable)
      .where(inArray(usersTable.id, memberIds))
    : [];
  const emailById = new Map(users.map(({ id, email }) => [id, email]));
  const memberRows = members.map((member) => ({
    ...member,
    email: emailById.get(member.userId) ?? null,
  }));
  res.json(ListWorkspaceMembersResponse.parse({
    members: memberRows,
    invitations: invitations.map(publicInvitation),
  }));
});

type WorkspaceInvitationResendDependencies = {
  db: typeof db;
  getUserId: (req: Request) => string | null;
  getWorkspaceForUser: typeof getWorkspaceForUser;
  isEmailDeliveryConfigured: typeof isEmailDeliveryConfigured;
  sendTransactionalEmail: typeof sendTransactionalEmail;
  now: () => Date;
};

export function createWorkspaceInvitationResendRouter(
  overrides: Partial<WorkspaceInvitationResendDependencies> = {},
): IRouter {
  const resendRouter: IRouter = Router();
  const invitationDb = overrides.db ?? db;
  const getUserId = overrides.getUserId ?? ((req) => getAuth(req).userId);
  const resolveWorkspace = overrides.getWorkspaceForUser ?? getWorkspaceForUser;
  const emailDeliveryConfigured = overrides.isEmailDeliveryConfigured ?? isEmailDeliveryConfigured;
  const sendEmail = overrides.sendTransactionalEmail ?? sendTransactionalEmail;
  const now = overrides.now ?? (() => new Date());

  resendRouter.post("/workspace/invitations/:id/resend", async (req, res): Promise<void> => {
    const userId = getUserId(req);
    if (!userId) {
      fail(res, 401, "Sign in to continue.");
      return;
    }
    const workspace = await resolveWorkspace(userId, req.header("x-fibra-workspace-id"));
    if (!workspace) {
      fail(res, 403, "Choose a workspace you belong to.");
      return;
    }
    if (!requireManager(workspace, res)) return;

    const params = ResendWorkspaceInvitationParams.safeParse(req.params);
    if (!params.success) {
      fail(res, 400, params.error.message);
      return;
    }
    if (!emailDeliveryConfigured()) {
      fail(res, 503, "Configure EMAIL_SMTP_URL and EMAIL_FROM before sending invitations.");
      return;
    }

    const result: {
      failure: { status: number; message: string } | null;
      invitation?: typeof fibraWorkspaceInvitationsTable.$inferSelect;
      token?: string;
    } = { failure: null };
    try {
      await invitationDb.transaction(async (tx) => {
        const [current] = await tx.select().from(fibraWorkspaceInvitationsTable)
          .where(and(
            eq(fibraWorkspaceInvitationsTable.id, params.data.id),
            eq(fibraWorkspaceInvitationsTable.organizationId, workspace.id),
          ))
          .for("update")
          .limit(1);
        if (!current) {
          result.failure = { status: 404, message: "Invitation not found." };
          return;
        }

        const nowValue = now();
        const status = current.status === "pending" && current.expiresAt <= nowValue
          ? "expired"
          : current.status;
        if (status !== "delivery_failed" && status !== "expired") {
          result.failure = { status: 409, message: "Only failed or expired invitations can be resent." };
          return;
        }

        const [otherPending] = await tx.select({
          id: fibraWorkspaceInvitationsTable.id,
          expiresAt: fibraWorkspaceInvitationsTable.expiresAt,
        }).from(fibraWorkspaceInvitationsTable)
          .where(and(
            eq(fibraWorkspaceInvitationsTable.organizationId, workspace.id),
            sql`lower(${fibraWorkspaceInvitationsTable.email}) = ${current.email.toLowerCase()}`,
            eq(fibraWorkspaceInvitationsTable.status, "pending"),
            ne(fibraWorkspaceInvitationsTable.id, current.id),
          ))
          .for("update")
          .limit(1);
        if (otherPending && otherPending.expiresAt > nowValue) {
          result.failure = { status: 409, message: "A pending invitation already exists for that email." };
          return;
        }
        if (otherPending) {
          await tx.update(fibraWorkspaceInvitationsTable)
            .set({ status: "expired" })
            .where(eq(fibraWorkspaceInvitationsTable.id, otherPending.id));
        }

        const token = randomBytes(32).toString("base64url");
        const [updated] = await tx.update(fibraWorkspaceInvitationsTable)
          .set({
            tokenHash: hashWorkspaceInvitationToken(token),
            status: "pending",
            expiresAt: new Date(nowValue.getTime() + invitationLifetimeMs),
          })
          .where(eq(fibraWorkspaceInvitationsTable.id, current.id))
          .returning();
        if (!updated) {
          result.failure = { status: 409, message: "The invitation could not be refreshed. Try again." };
          return;
        }
        result.invitation = updated;
        result.token = token;
      });
    } catch (error) {
      if (!isPendingWorkspaceInvitationConflict(error)) throw error;
      fail(res, 409, "A pending invitation already exists for that email.");
      return;
    }

    if (result.failure) {
      fail(res, result.failure.status, result.failure.message);
      return;
    }
    if (!result.invitation || !result.token) {
      fail(res, 409, "The invitation could not be refreshed. Try again.");
      return;
    }

    try {
      const origin = (process.env.APP_ORIGIN || "").replace(/\/+$/, "");
      if (!origin) throw new Error("app_origin_missing");
      const invitationUrl = `${origin}/invitations/accept?token=${encodeURIComponent(result.token)}`;
      await sendEmail({
        to: result.invitation.email,
        subject: `Join ${workspace.name} on Fibra`,
        text: `You have been invited to join ${workspace.name} as a ${result.invitation.role}. Accept the invitation within 7 days: ${invitationUrl}`,
        html: `<main><h1>Workspace invitation</h1><p>You have been invited to join <strong>${escapeHtml(workspace.name)}</strong> as a ${escapeHtml(result.invitation.role)}.</p><p><a href="${escapeHtml(invitationUrl)}">Accept invitation</a></p><p>This invitation expires in 7 days.</p></main>`,
        messageId: `<fibra-invite-${result.invitation.id}@fibra>`,
      });
    } catch {
      await invitationDb.update(fibraWorkspaceInvitationsTable)
        .set({ status: "delivery_failed" })
        .where(and(
          eq(fibraWorkspaceInvitationsTable.id, result.invitation.id),
          eq(fibraWorkspaceInvitationsTable.tokenHash, hashWorkspaceInvitationToken(result.token)),
          eq(fibraWorkspaceInvitationsTable.status, "pending"),
        ));
      fail(res, 502, "The invitation could not be emailed. Check SMTP configuration and retry.");
      return;
    }

    res.json(ResendWorkspaceInvitationResponse.parse(publicInvitation(result.invitation)));
  });

  return resendRouter;
}

router.use(createWorkspaceInvitationResendRouter());

router.post("/workspace/invitations", async (req, res): Promise<void> => {
  const context = await currentContext(req, res);
  if (!context) return;
  if (!requireManager(context.workspace, res)) return;
  const parsed = CreateWorkspaceInvitationBody.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, parsed.error.message);
    return;
  }
  if (!isEmailDeliveryConfigured()) {
    fail(res, 503, "Configure EMAIL_SMTP_URL and EMAIL_FROM before sending invitations.");
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const [matchingUser] = await db.select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);
  if (matchingUser) {
    const [existingMembership] = await db.select({ id: membershipsTable.id }).from(membershipsTable)
      .where(and(
        eq(membershipsTable.organizationId, context.workspace.id),
        eq(membershipsTable.userId, matchingUser.id),
      )).limit(1);
    if (existingMembership) {
      fail(res, 409, "That user already belongs to this workspace.");
      return;
    }
  }

  const [pending] = await db.select().from(fibraWorkspaceInvitationsTable)
    .where(and(
      eq(fibraWorkspaceInvitationsTable.organizationId, context.workspace.id),
      sql`lower(${fibraWorkspaceInvitationsTable.email}) = ${email}`,
      eq(fibraWorkspaceInvitationsTable.status, "pending"),
    )).limit(1);
  if (pending && pending.expiresAt > new Date()) {
    fail(res, 409, "A pending invitation already exists for that email.");
    return;
  }
  if (pending) {
    await db.update(fibraWorkspaceInvitationsTable)
      .set({ status: "expired" })
      .where(eq(fibraWorkspaceInvitationsTable.id, pending.id));
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + invitationLifetimeMs);
  const [invitation] = await db.insert(fibraWorkspaceInvitationsTable).values({
    organizationId: context.workspace.id,
    email,
    role: parsed.data.role,
    tokenHash: hashWorkspaceInvitationToken(token),
    invitedByUserId: context.userId,
    expiresAt,
  }).returning();

  try {
    const origin = (process.env.APP_ORIGIN || "").replace(/\/+$/, "");
    if (!origin) throw new Error("app_origin_missing");
    const invitationUrl = `${origin}/invitations/accept?token=${encodeURIComponent(token)}`;
    await sendTransactionalEmail({
      to: email,
      subject: `Join ${context.workspace.name} on Fibra`,
      text: `You have been invited to join ${context.workspace.name} as a ${parsed.data.role}. Accept the invitation within 7 days: ${invitationUrl}`,
      html: `<main><h1>Workspace invitation</h1><p>You have been invited to join <strong>${escapeHtml(context.workspace.name)}</strong> as a ${escapeHtml(parsed.data.role)}.</p><p><a href="${escapeHtml(invitationUrl)}">Accept invitation</a></p><p>This invitation expires in 7 days.</p></main>`,
      messageId: `<fibra-invite-${invitation.id}@fibra>`,
    });
  } catch {
    await db.update(fibraWorkspaceInvitationsTable)
      .set({ status: "delivery_failed" })
      .where(eq(fibraWorkspaceInvitationsTable.id, invitation!.id));
    fail(res, 502, "The invitation could not be emailed. Check SMTP configuration and retry.");
    return;
  }
  res.status(201).json(CreateWorkspaceInvitationResponse.parse(publicInvitation(invitation!)));
});

router.delete("/workspace/invitations/:id", async (req, res): Promise<void> => {
  const context = await currentContext(req, res);
  if (!context) return;
  if (!requireManager(context.workspace, res)) return;
  const params = RevokeWorkspaceInvitationParams.safeParse(req.params);
  if (!params.success) {
    fail(res, 400, params.error.message);
    return;
  }
  const [revoked] = await db.update(fibraWorkspaceInvitationsTable)
    .set({ status: "revoked" })
    .where(and(
      eq(fibraWorkspaceInvitationsTable.id, params.data.id),
      eq(fibraWorkspaceInvitationsTable.organizationId, context.workspace.id),
      eq(fibraWorkspaceInvitationsTable.status, "pending"),
    ))
    .returning({ id: fibraWorkspaceInvitationsTable.id });
  if (!revoked) {
    fail(res, 404, "Pending invitation not found.");
    return;
  }
  res.sendStatus(204);
});

router.post("/workspace/invitations/accept", async (req, res): Promise<void> => {
  const user = sessionUser(res);
  const userId = user?.id ?? null;
  if (!user || !userId) {
    fail(res, 401, "Sign in with the invited email to continue.");
    return;
  }
  const parsed = AcceptWorkspaceInvitationBody.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, parsed.error.message);
    return;
  }
  const tokenHash = hashWorkspaceInvitationToken(parsed.data.token);
  const now = new Date();
  let failure: "invalid" | "expired" | "email_mismatch" | null = null;
  let acceptedWorkspace: { id: string; name: string; kind: string } | null = null;
  await db.transaction(async (tx) => {
    const [invitation] = await tx.select().from(fibraWorkspaceInvitationsTable)
      .where(eq(fibraWorkspaceInvitationsTable.tokenHash, tokenHash))
      .for("update")
      .limit(1);
    if (!invitation || invitation.status !== "pending") {
      failure = "invalid";
      return;
    }
    if (invitation.expiresAt <= now) {
      await tx.update(fibraWorkspaceInvitationsTable)
        .set({ status: "expired" })
        .where(eq(fibraWorkspaceInvitationsTable.id, invitation.id));
      failure = "expired";
      return;
    }
    if (normalizeEmail(invitation.email) !== normalizeEmail(user.email)) {
      failure = "email_mismatch";
      return;
    }
    const [organization] = await tx.select({
      id: organizationsTable.id,
      name: organizationsTable.name,
      kind: organizationsTable.kind,
    }).from(organizationsTable)
      .where(eq(organizationsTable.id, invitation.organizationId))
      .limit(1);
    if (!organization) {
      failure = "invalid";
      return;
    }
    await tx.insert(membershipsTable).values({
      organizationId: organization.id,
      userId,
      role: invitation.role,
    }).onConflictDoNothing();
    await tx.update(fibraWorkspaceInvitationsTable).set({
      status: "accepted",
      acceptedByUserId: userId,
      acceptedAt: now,
    }).where(eq(fibraWorkspaceInvitationsTable.id, invitation.id));
    acceptedWorkspace = organization;
  });
  if (failure === "email_mismatch") {
    fail(res, 403, "Sign in with the verified email address that received this invitation.");
    return;
  }
  if (failure === "expired") {
    fail(res, 404, "This invitation has expired.");
    return;
  }
  if (failure || !acceptedWorkspace) {
    fail(res, 404, "This invitation is invalid or no longer available.");
    return;
  }
  res.json(AcceptWorkspaceInvitationResponse.parse({
    workspace: acceptedWorkspace,
    workspaces: await getWorkspacesForUser(userId),
  }));
});

export default router;
