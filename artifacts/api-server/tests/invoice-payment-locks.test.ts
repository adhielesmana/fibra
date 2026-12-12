import { describe, it, beforeAll, afterAll, afterEach, expect } from "vitest";
import { createServer } from "node:http";
import { createHash, randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { app } from "../src/app";
import { db, organizationsTable, invoicesTable, platformAdminsTable, sessionsTable, usersTable, pool } from "@workspace/db";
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

let server: ReturnType<typeof createServer>;
let serverPort: number;
let sessionCookie: string;

async function setupSuperadmin() {
  const [user] = await db
    .insert(usersTable)
    .values({
      email: `admin${Date.now()}@example.com`,
      username: `admin${Date.now()}`,
      passwordHash: hashPassword("password123"),
    })
    .returning({ id: usersTable.id, email: usersTable.email });

  await db.insert(platformAdminsTable).values({ userId: user.id, email: user.email });

  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await db.insert(sessionsTable).values({
    userId: user.id,
    tokenHash: hashToken(token),
    expiresAt,
  });

  return `fibra_session=${token}`;
}

async function createInvoiceDirectly(status: "paid" | "unpaid" = "paid", amount = 100000): Promise<string> {
  // Disable foreign keys temporarily to insert minimal invoice data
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

    // Use a dummy subscription id - FK will be re-enabled after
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

    return invoice.id;
  } finally {
    await pool.query("SET session_replication_role = 'origin';");
  }
}

describe("Paid invoice locks through admin endpoint", () => {
  beforeAll(async () => {
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    serverPort = (server.address() as { port: number }).port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  afterEach(async () => {
    await truncateAllTables();
  });

  it("rejects post-payment edits to financial fields with HTTP 409", async () => {
    sessionCookie = await setupSuperadmin();
    const invoiceId = await createInvoiceDirectly("paid");

    const res = await fetch(`http://localhost:${serverPort}/api/admin/resources/invoice/${invoiceId}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        cookie: sessionCookie,
      },
      body: JSON.stringify({ amount: 200000 }),
    });

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toContain("amount");
    expect(body.error).toContain("paid");
  });

  it("rejects post-payment edits to ownership fields with HTTP 409", async () => {
    sessionCookie = await setupSuperadmin();
    const invoiceId = await createInvoiceDirectly("paid");

    const res = await fetch(`http://localhost:${serverPort}/api/admin/resources/invoice/${invoiceId}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        cookie: sessionCookie,
      },
      body: JSON.stringify({ ispOrganizationId: randomBytes(16).toString("hex") }),
    });

    expect(res.status).toBe(409);
  });

  it("permits post-payment edits to non-financial fields", async () => {
    sessionCookie = await setupSuperadmin();
    const invoiceId = await createInvoiceDirectly("paid");

    const res = await fetch(`http://localhost:${serverPort}/api/admin/resources/invoice/${invoiceId}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        cookie: sessionCookie,
      },
      body: JSON.stringify({ serviceLabel: "Updated service label" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.serviceLabel).toBe("Updated service label");
  });

  it("permits edits to financial fields before payment", async () => {
    sessionCookie = await setupSuperadmin();
    const invoiceId = await createInvoiceDirectly("unpaid");

    const res = await fetch(`http://localhost:${serverPort}/api/admin/resources/invoice/${invoiceId}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        cookie: sessionCookie,
      },
      body: JSON.stringify({ amount: 200000 }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.amount).toBe(200000);
  });

  it("does not change invoice after blocked edit", async () => {
    sessionCookie = await setupSuperadmin();
    const invoiceId = await createInvoiceDirectly("paid", 100000);

    await fetch(`http://localhost:${serverPort}/api/admin/resources/invoice/${invoiceId}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        cookie: sessionCookie,
      },
      body: JSON.stringify({ amount: 999999 }),
    });

    const [invoice] = await db
      .select({ status: invoicesTable.status, amount: invoicesTable.amount })
      .from(invoicesTable)
      .where(eq(invoicesTable.id, invoiceId))
      .limit(1);

    expect(invoice.status).toBe("paid");
    expect(Number(invoice.amount)).toBe(100000);
  });
});
