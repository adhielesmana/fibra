import { eq } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import { db, usersTable } from "@workspace/db";
import {
  clearSessionCookie,
  createSession,
  hashPassword,
  normalizeEmail,
  revokeSession,
  sessionToken,
  sessionUser,
  setSessionCookie,
  verifyPassword,
} from "../lib/auth";

const router: IRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_-]{3,64}$/;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 1024;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const ATTEMPT_LIMIT = 20;
const attempts = new Map<string, { count: number; resetAt: number }>();

function tooManyAttempts(req: Request, res: Response): boolean {
  const now = Date.now();
  if (attempts.size > 5_000) {
    for (const [key, entry] of attempts) {
      if (entry.resetAt <= now) attempts.delete(key);
    }
  }
  const key = req.ip || "unknown";
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  if (entry.count <= ATTEMPT_LIMIT) return false;
  res.status(429).json({ error: "Too many attempts. Try again in a few minutes." });
  return true;
}

function badRequest(res: Response, message: string): void {
  res.status(400).json({ error: message });
}

router.post("/auth/sign-up", async (req, res): Promise<void> => {
  if (tooManyAttempts(req, res)) return;
  const body = req.body as Record<string, unknown>;
  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (email.length > 254 || !EMAIL_RE.test(email)) {
    badRequest(res, "Enter a valid email address.");
    return;
  }
  if (!USERNAME_RE.test(username)) {
    badRequest(res, "Username must be 3-64 letters, numbers, underscores, or hyphens.");
    return;
  }
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    badRequest(res, `Password must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`);
    return;
  }

  try {
    const [user] = await db
      .insert(usersTable)
      .values({ email, username, passwordHash: await hashPassword(password) })
      .returning({ id: usersTable.id, email: usersTable.email, username: usersTable.username });
    const session = await createSession(user.id);
    setSessionCookie(req, res, session.token, session.expiresAt);
    res.status(201).json({ user });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }
    throw error;
  }
});

router.post("/auth/sign-in", async (req, res): Promise<void> => {
  if (tooManyAttempts(req, res)) return;
  const body = req.body as Record<string, unknown>;
  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (email.length > 254 || !EMAIL_RE.test(email) || !password || password.length > PASSWORD_MAX_LENGTH) {
    badRequest(res, "Enter your email and password.");
    return;
  }

  const [user] = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      username: usersTable.username,
      passwordHash: usersTable.passwordHash,
    })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    res.status(401).json({ error: "Email or password is incorrect." });
    return;
  }

  const session = await createSession(user.id);
  setSessionCookie(req, res, session.token, session.expiresAt);
  res.json({ user: { id: user.id, email: user.email, username: user.username } });
});

router.post("/auth/sign-out", async (req, res): Promise<void> => {
  const token = sessionToken(req);
  if (token) await revokeSession(token);
  clearSessionCookie(req, res);
  res.status(204).end();
});

router.get("/auth/me", (_req, res): void => {
  res.json({ user: sessionUser(res) });
});

export default router;
