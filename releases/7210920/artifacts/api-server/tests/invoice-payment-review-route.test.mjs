import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { build } from "esbuild";
import express from "express";

process.env.DATABASE_URL ??= "postgresql://localhost:5432/fibra-route-tests";

const { Pool } = createRequire(new URL("../../../lib/db/package.json", import.meta.url))("pg");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const testDirectory = await mkdtemp(
  join(dirname(fileURLToPath(import.meta.url)), ".invoice-payment-review-test-"),
);
const bundledRoute = join(testDirectory, "operations-route.mjs");
const bundledAdminRoute = join(testDirectory, "admin-route.mjs");
const clerkStub = join(testDirectory, "clerk-express-test-stub.mjs");
await writeFile(
  clerkStub,
  `export const getAuth = (req) => ({ userId: req.header("x-test-user") ?? null });`,
);

async function bundleRoute(entryPoint, outfile) {
  await build({
    entryPoints: [new URL(entryPoint, import.meta.url).pathname],
    outfile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    external: ["drizzle-orm", "drizzle-orm/*", "express", "nodemailer"],
    plugins: [{
      name: "test-clerk-auth",
      setup(builder) {
        builder.onResolve({ filter: /^@clerk\/express$/ }, () => ({ path: clerkStub }));
      },
    }],
    banner: {
      js: `import { createRequire } from "node:module"; globalThis.require = createRequire(import.meta.url);`,
    },
  });
}

await bundleRoute("../src/routes/operations.ts", bundledRoute);
await bundleRoute("../src/routes/admin.ts", bundledAdminRoute);

const { default: operationsRouter } = await import(pathToFileURL(bundledRoute).href);
const { default: adminRouter } = await import(pathToFileURL(bundledAdminRoute).href);

after(async () => {
  await pool.end();
  await rm(testDirectory, { recursive: true, force: true });
});

async function createFixture() {
  const ids = {
    provider: crypto.randomUUID(),
    payer: crypto.randomUUID(),
    otherProvider: crypto.randomUUID(),
    demarcation: crypto.randomUUID(),
    odp: crypto.randomUUID(),
    port: crypto.randomUUID(),
    ownerUser: `payment-review-owner-${crypto.randomUUID()}`,
    memberUser: `payment-review-member-${crypto.randomUUID()}`,
    otherProviderUser: `payment-review-other-${crypto.randomUUID()}`,
    superadminUser: `payment-review-superadmin-${crypto.randomUUID()}`,
    secondSuperadminUser: `payment-review-second-superadmin-${crypto.randomUUID()}`,
  };
  const invoiceIds = [];
  const walletTopupIds = [];

  const setupClient = await pool.connect();
  try {
    await setupClient.query("BEGIN");
    await setupClient.query(
      `INSERT INTO fibra_organizations (id, name, kind) VALUES
       ($1, 'Payment review test provider', 'provider'),
       ($2, 'Payment review test payer', 'isp'),
       ($3, 'Payment review other provider', 'provider')`,
      [ids.provider, ids.payer, ids.otherProvider],
    );
    await setupClient.query(
      `INSERT INTO fibra_memberships (organization_id, user_id, role) VALUES
       ($1, $2, 'owner'),
       ($1, $3, 'member'),
       ($4, $5, 'owner')`,
      [ids.provider, ids.ownerUser, ids.memberUser, ids.otherProvider, ids.otherProviderUser],
    );
    await setupClient.query(
      `INSERT INTO fibra_platform_admins (user_id, email) VALUES
       ($1, $2),
       ($3, $4)`,
      [
        ids.superadminUser,
        `${ids.superadminUser}@example.test`,
        ids.secondSuperadminUser,
        `${ids.secondSuperadminUser}@example.test`,
      ],
    );
    await setupClient.query(
      `INSERT INTO fibra_demarcations (id, provider_organization_id, name, code, city)
       VALUES ($1, $2, 'Review test demarcation', $3, 'Test City')`,
      [ids.demarcation, ids.provider, `review-${ids.demarcation}`],
    );
    await setupClient.query(
      `INSERT INTO fibra_odps (id, provider_organization_id, demarcation_id, name, code, city, capacity)
       VALUES ($1, $2, $3, 'Review test ODP', $4, 'Test City', 1)`,
      [ids.odp, ids.provider, ids.demarcation, `review-${ids.odp}`],
    );
    await setupClient.query(
      `INSERT INTO fibra_ports (id, odp_id, port_number) VALUES ($1, $2, 1)`,
      [ids.port, ids.odp],
    );
    await setupClient.query("COMMIT");
  } catch (error) {
    await setupClient.query("ROLLBACK");
    throw error;
  } finally {
    setupClient.release();
  }

  async function createInvoice(paymentMode, label) {
    const subscriptionId = crypto.randomUUID();
    const invoiceId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO fibra_subscriptions
         (id, isp_organization_id, provider_organization_id, port_id, monthly_price, currency, start_date, next_billing_date)
       VALUES ($1, $2, $3, $4, 1000, 'IDR', '2026-12-01', '2027-01-01')`,
      [subscriptionId, ids.payer, ids.provider, ids.port],
    );
    await pool.query(
      `INSERT INTO fibra_invoices
         (id, invoice_number, subscription_id, isp_organization_id, provider_organization_id,
          service_label, amount, currency, billing_start, billing_end, due_date, status, payment_mode)
       VALUES ($1, $2, $3, $4, $5, 'Review test service', 1000, 'IDR',
          '2026-12-01', '2026-12-31', '2027-01-01', 'unpaid', $6)`,
      [
        invoiceId,
        `REVIEW-${label}-${invoiceId}`,
        subscriptionId,
        ids.payer,
        ids.provider,
        paymentMode,
      ],
    );
    invoiceIds.push(invoiceId);
    return invoiceId;
  }

  async function createClaim(invoiceId, paymentMode, suffix = "initial") {
    const id = crypto.randomUUID();
    await pool.query(
      `INSERT INTO fibra_invoice_payment_claims
         (id, invoice_id, payer_organization_id, payment_mode, amount, currency,
          bank_reference, submitted_by_user_id)
       VALUES ($1, $2, $3, $4, 1000, 'IDR', $5, $6)`,
      [id, invoiceId, ids.payer, paymentMode, `REVIEW-${suffix}-${id}`, ids.memberUser],
    );
    return id;
  }

  async function createWalletTopup(amount = 7_500) {
    const id = crypto.randomUUID();
    const bankReference = `REVIEW-TOPUP-${id}`;
    await pool.query(
      `INSERT INTO fibra_wallet_accounts (organization_id, balance, held_balance)
       VALUES ($1, 12_000, 2_500)`,
      [ids.payer],
    );
    await pool.query(
      `INSERT INTO fibra_wallet_topups
         (id, organization_id, amount, bank_reference, submitted_by_user_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, ids.payer, amount, bankReference, ids.memberUser],
    );
    walletTopupIds.push(id);
    return { id, amount, bankReference, organizationId: ids.payer, initialBalance: 12_000 };
  }

  return {
    ids,
    createInvoice,
    createClaim,
    createWalletTopup,
    async cleanup() {
      await pool.query("DELETE FROM fibra_invoices WHERE id = ANY($1::uuid[])", [invoiceIds]);
      await pool.query(
        "DELETE FROM fibra_subscriptions WHERE provider_organization_id = $1",
        [ids.provider],
      );
      if (walletTopupIds.length) {
        await pool.query(
          `DELETE FROM fibra_platform_admin_audit
           WHERE entity = 'walletTopup' AND entity_id = ANY($1::text[])`,
          [walletTopupIds],
        );
        await pool.query(
          "DELETE FROM fibra_ledger_transactions WHERE idempotency_key = ANY($1::text[])",
          [walletTopupIds.map((id) => `wallet-topup:${id}`)],
        );
        await pool.query(
          "DELETE FROM fibra_wallet_topups WHERE id = ANY($1::uuid[])",
          [walletTopupIds],
        );
      }
      await pool.query(
        "DELETE FROM fibra_wallet_accounts WHERE organization_id = ANY($1::uuid[])",
        [[ids.provider, ids.payer, ids.otherProvider]],
      );
      await pool.query("DELETE FROM fibra_ports WHERE id = $1", [ids.port]);
      await pool.query("DELETE FROM fibra_odps WHERE id = $1", [ids.odp]);
      await pool.query("DELETE FROM fibra_demarcations WHERE id = $1", [ids.demarcation]);
      await pool.query(
        "DELETE FROM fibra_platform_admins WHERE user_id = ANY($1::text[])",
        [[ids.superadminUser, ids.secondSuperadminUser]],
      );
      await pool.query(
        "DELETE FROM fibra_memberships WHERE organization_id = ANY($1::uuid[])",
        [[ids.provider, ids.payer, ids.otherProvider]],
      );
      await pool.query(
        "DELETE FROM fibra_organizations WHERE id = ANY($1::uuid[])",
        [[ids.provider, ids.payer, ids.otherProvider]],
      );
    },
  };
}

function createHarness() {
  const app = express();
  app.use(express.json());
  app.use("/api", operationsRouter);
  app.use("/api/admin", adminRouter);

  const server = createServer(app);
  return {
    async start() {
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      return `http://127.0.0.1:${server.address().port}`;
    },
    async stop() {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

async function withHarness(run) {
  const fixture = await createFixture();
  const harness = createHarness();
  const baseUrl = await harness.start();
  try {
    await run({ fixture, baseUrl });
  } finally {
    await harness.stop();
    await fixture.cleanup();
  }
}

function review(baseUrl, claimId, userId, decision = "confirmed", workspaceId) {
  return fetch(`${baseUrl}/api/invoice-payments/${claimId}/review`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-test-user": userId,
      ...(workspaceId ? { "x-fibra-workspace-id": workspaceId } : {}),
    },
    body: JSON.stringify({ decision }),
  });
}

function patchInvoice(baseUrl, invoiceId, userId, patch) {
  return fetch(`${baseUrl}/api/admin/resources/invoice/${invoiceId}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      "x-test-user": userId,
    },
    body: JSON.stringify(patch),
  });
}

function reviewWalletTopup(baseUrl, topupId, userId, note) {
  return fetch(`${baseUrl}/api/admin/wallet-topups/${topupId}/review`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-test-user": userId,
    },
    body: JSON.stringify({ decision: "confirmed", note }),
  });
}

test("two concurrent superadmins confirm one wallet top-up exactly once", async () => {
  await withHarness(async ({ fixture, baseUrl }) => {
    const topup = await fixture.createWalletTopup();
    const idempotencyKey = `wallet-topup:${topup.id}`;
    const attempts = await Promise.all([
      reviewWalletTopup(baseUrl, topup.id, fixture.ids.superadminUser, "reviewer one").then((response) => ({
        reviewerUserId: fixture.ids.superadminUser,
        response,
      })),
      reviewWalletTopup(baseUrl, topup.id, fixture.ids.secondSuperadminUser, "reviewer two").then((response) => ({
        reviewerUserId: fixture.ids.secondSuperadminUser,
        response,
      })),
    ]);
    const responses = attempts.map((attempt) => attempt.response);

    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
    const successAttempt = attempts.find((attempt) => attempt.response.status === 200);
    const conflictAttempt = attempts.find((attempt) => attempt.response.status === 409);
    assert.ok(successAttempt);
    assert.ok(conflictAttempt);
    const successfulReviewerId = successAttempt.reviewerUserId;
    const successResponse = successAttempt.response;
    const conflictResponse = conflictAttempt.response;
    const successBody = await successResponse.json();
    const conflictBody = await conflictResponse.json();
    assert.equal(successBody.status, "confirmed");
    assert.equal(successBody.reviewedByUserId, successfulReviewerId);
    assert.match(conflictBody.error, /already been reviewed/i);

    const [{ rows: wallets }, { rows: topups }, { rows: ledger }, { rows: audits }] = await Promise.all([
      pool.query(
        "SELECT balance, held_balance FROM fibra_wallet_accounts WHERE organization_id = $1",
        [topup.organizationId],
      ),
      pool.query(
        `SELECT status, reviewed_by_user_id, ledger_transaction_id
         FROM fibra_wallet_topups WHERE id = $1`,
        [topup.id],
      ),
      pool.query(
        `SELECT id, organization_id, amount, balance_after, held_balance_after, actor_user_id
         FROM fibra_ledger_transactions
         WHERE idempotency_key = $1`,
        [idempotencyKey],
      ),
      pool.query(
        `SELECT actor_user_id, action, entity, entity_id
         FROM fibra_platform_admin_audit
         WHERE entity = 'walletTopup' AND entity_id = $1`,
        [topup.id],
      ),
    ]);

    assert.equal(Number(wallets[0]?.balance), topup.initialBalance + topup.amount);
    assert.equal(Number(wallets[0]?.held_balance), 2_500);
    assert.equal(topups[0]?.status, "confirmed");
    assert.equal(topups[0]?.reviewed_by_user_id, successfulReviewerId);
    assert.equal(ledger.length, 1);
    assert.equal(ledger[0]?.organization_id, topup.organizationId);
    assert.equal(Number(ledger[0]?.amount), topup.amount);
    assert.equal(Number(ledger[0]?.balance_after), topup.initialBalance + topup.amount);
    assert.equal(Number(ledger[0]?.held_balance_after), 2_500);
    assert.equal(ledger[0]?.actor_user_id, successfulReviewerId);
    assert.equal(topups[0]?.ledger_transaction_id, ledger[0]?.id);
    assert.deepEqual(audits, [{
      actor_user_id: successfulReviewerId,
      action: "update",
      entity: "walletTopup",
      entity_id: topup.id,
    }]);
  });
});

test("competing confirmations transition one invoice to paid only once", async () => {
  await withHarness(async ({ fixture, baseUrl }) => {
    const invoiceId = await fixture.createInvoice("direct_to_provider", "concurrent");
    const claimId = await fixture.createClaim(invoiceId, "direct_to_provider");

    const responses = await Promise.all([
      review(baseUrl, claimId, fixture.ids.ownerUser, "confirmed", fixture.ids.provider),
      review(baseUrl, claimId, fixture.ids.ownerUser, "confirmed", fixture.ids.provider),
    ]);
    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);

    const [{ rows: invoices }, { rows: claims }, { rows: notifications }] = await Promise.all([
      pool.query("SELECT status FROM fibra_invoices WHERE id = $1", [invoiceId]),
      pool.query("SELECT status FROM fibra_invoice_payment_claims WHERE id = $1", [claimId]),
      pool.query(
        "SELECT id FROM fibra_invoice_payment_notifications WHERE claim_id = $1",
        [claimId],
      ),
    ]);
    assert.equal(invoices[0]?.status, "paid");
    assert.equal(claims[0]?.status, "confirmed");
    assert.equal(notifications.length, 1);
  });
});

test("paid invoices reject admin status downgrades without changing status or payment mode", async () => {
  await withHarness(async ({ fixture, baseUrl }) => {
    const invoiceId = await fixture.createInvoice("direct_to_provider", "paid-lock");
    await pool.query("UPDATE fibra_invoices SET status = 'paid' WHERE id = $1", [invoiceId]);

    for (const status of ["unpaid", "overdue", "draft"]) {
      const response = await patchInvoice(baseUrl, invoiceId, fixture.ids.superadminUser, { status });
      assert.equal(response.status, 409, `expected ${status} downgrade to conflict`);

      const { rows } = await pool.query(
        "SELECT status, payment_mode FROM fibra_invoices WHERE id = $1",
        [invoiceId],
      );
      assert.deepEqual(rows[0], { status: "paid", payment_mode: "direct_to_provider" });
    }
  });
});

test("admin status edits remain available before an invoice is paid", async () => {
  await withHarness(async ({ fixture, baseUrl }) => {
    const invoiceId = await fixture.createInvoice("direct_to_provider", "prepayment-status");
    const response = await patchInvoice(
      baseUrl,
      invoiceId,
      fixture.ids.superadminUser,
      { status: "overdue" },
    );

    assert.equal(response.status, 200);
    assert.equal((await response.json()).status, "overdue");
    const { rows } = await pool.query(
      "SELECT status, payment_mode FROM fibra_invoices WHERE id = $1",
      [invoiceId],
    );
    assert.deepEqual(rows[0], { status: "overdue", payment_mode: "direct_to_provider" });
  });
});

test("a rejected claim can be retried, while concurrent retries keep one pending claim", async () => {
  await withHarness(async ({ fixture, baseUrl }) => {
    const invoiceId = await fixture.createInvoice("fibra_managed", "retry");
    const rejectedClaimId = await fixture.createClaim(invoiceId, "fibra_managed");
    const rejection = await review(baseUrl, rejectedClaimId, fixture.ids.superadminUser, "rejected");
    assert.equal(rejection.status, 200);

    const retryIds = [crypto.randomUUID(), crypto.randomUUID()];
    const inserts = await Promise.allSettled(retryIds.map((id) => pool.query(
      `INSERT INTO fibra_invoice_payment_claims
         (id, invoice_id, payer_organization_id, payment_mode, amount, currency,
          bank_reference, submitted_by_user_id)
       VALUES ($1, $2, $3, 'fibra_managed', 1000, 'IDR', $4, $5)`,
      [id, invoiceId, fixture.ids.payer, `REVIEW-retry-${id}`, fixture.ids.memberUser],
    )));

    assert.equal(inserts.filter((result) => result.status === "fulfilled").length, 1);
    const rejectedInsert = inserts.find((result) => result.status === "rejected");
    assert.equal(rejectedInsert?.reason?.code, "23505");
    const { rows } = await pool.query(
      "SELECT status FROM fibra_invoice_payment_claims WHERE invoice_id = $1",
      [invoiceId],
    );
    assert.deepEqual(rows.map((claim) => claim.status).sort(), ["pending", "rejected"]);
  });
});

test("provider owners and Fibra superadmins follow separate reviewer access rules", async () => {
  await withHarness(async ({ fixture, baseUrl }) => {
    const directInvoiceId = await fixture.createInvoice("direct_to_provider", "provider-access");
    const directClaimId = await fixture.createClaim(directInvoiceId, "direct_to_provider");
    const memberResponse = await review(
      baseUrl,
      directClaimId,
      fixture.ids.memberUser,
      "confirmed",
      fixture.ids.provider,
    );
    assert.equal(memberResponse.status, 403);
    const otherProviderResponse = await review(
      baseUrl,
      directClaimId,
      fixture.ids.otherProviderUser,
      "confirmed",
      fixture.ids.otherProvider,
    );
    assert.equal(otherProviderResponse.status, 403);
    const providerOwnerResponse = await review(
      baseUrl,
      directClaimId,
      fixture.ids.ownerUser,
      "confirmed",
      fixture.ids.provider,
    );
    assert.equal(providerOwnerResponse.status, 200);

    const managedInvoiceId = await fixture.createInvoice("fibra_managed", "platform-access");
    const managedClaimId = await fixture.createClaim(managedInvoiceId, "fibra_managed");
    const providerReviewerResponse = await review(
      baseUrl,
      managedClaimId,
      fixture.ids.ownerUser,
      "confirmed",
      fixture.ids.provider,
    );
    assert.equal(providerReviewerResponse.status, 403);
    const platformAdminResponse = await review(
      baseUrl,
      managedClaimId,
      fixture.ids.superadminUser,
    );
    assert.equal(platformAdminResponse.status, 200);
  });
});
