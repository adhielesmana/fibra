import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { build } from "esbuild";
import express from "express";
import { bankTransferDecisionRecipients } from "../src/lib/fibra-billing-contact.ts";

process.env.DATABASE_URL ??= "postgresql://localhost:5432/fibra-route-tests";
process.env.APP_ORIGIN = "https://fibra.test";
const testDirectory = await mkdtemp(join(dirname(fileURLToPath(import.meta.url)), ".billing-contact-test-"));
const bundledRoute = join(testDirectory, "workspace-route.mjs");
await build({
  entryPoints: [new URL("../src/routes/workspace.ts", import.meta.url).pathname],
  outfile: bundledRoute,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  external: ["drizzle-orm", "drizzle-orm/*", "express", "nodemailer"],
  plugins: [{
    name: "test-local-auth",
    setup(builder) {
      builder.onResolve({ filter: /^\.\.\/lib\/auth$/ }, () => ({
        path: new URL("./local-auth-test-stub.mjs", import.meta.url).pathname,
      }));
    },
  }],
  banner: {
    js: `import { createRequire } from "node:module"; globalThis.require = createRequire(import.meta.url);`,
  },
});
const { createWorkspaceBillingContactRouter } = await import(pathToFileURL(bundledRoute).href);
after(async () => {
  await rm(testDirectory, { recursive: true, force: true });
});

function createHarness({ workspaceKind = "isp", role = "owner", sendEmail = async () => {} } = {}) {
  let contact = null;
  let deleteCount = 0;
  let currentTime = new Date();
  const sentEmails = [];

  const query = () => {
    const builder = {
      from() {
        return builder;
      },
      where() {
        return builder;
      },
      for() {
        return builder;
      },
      async limit() {
        return contact ? [{ ...contact }] : [];
      },
    };
    return builder;
  };

  const fakeDb = {
    select: query,
    async transaction(callback) {
      return callback(fakeDb);
    },
    insert() {
      let values;
      return {
        values(nextValues) {
          values = nextValues;
          return {
            async onConflictDoNothing() {
              if (!contact) {
                contact = {
                  ...values,
                  verifiedEmail: null,
                  pendingEmail: null,
                  verificationTokenHash: null,
                  verificationExpiresAt: null,
                  lastVerificationRequestAt: null,
                };
              };
            },
          };
        },
      };
    },
    update() {
      return {
        set(values) {
          const applyUpdate = () => {
            if (contact) contact = { ...contact, ...values };
            return contact ? [{ ...contact }] : [];
          };
          return {
            where() {
              return {
                async returning() {
                  return applyUpdate();
                },
                then(resolve, reject) {
                  return Promise.resolve(applyUpdate()).then(resolve, reject);
                },
              };
            },
          };
        },
      };
    },
    delete() {
      return {
        async where() {
          deleteCount += 1;
          contact = null;
        },
      };
    },
  };

  const app = express();
  app.use(express.urlencoded({ extended: true }));
  app.use(express.json());
  app.use("/api", createWorkspaceBillingContactRouter({
    db: fakeDb,
    getUserId: (req) => req.header("x-test-user") ?? null,
    getWorkspaceForUser: async (_userId, workspaceId) => ({
      id: workspaceId ?? "isp-owner",
      name: "Test ISP",
      kind: workspaceId === "provider-owner" ? "provider" : workspaceKind,
      role: workspaceId === "isp-member" ? "member" : role,
    }),
    isEmailDeliveryConfigured: () => true,
    now: () => new Date(currentTime),
    sendTransactionalEmail: async (message) => {
      sentEmails.push(message);
      await sendEmail(message);
    },
  }));

  const server = createServer(app);

  return {
    get contact() {
      return contact && { ...contact };
    },
    get deleteCount() {
      return deleteCount;
    },
    sentEmails,
    seedContact(value) {
      contact = { lastVerificationRequestAt: null, ...value };
    },
    advanceTime(ms) {
      currentTime = new Date(currentTime.getTime() + ms);
    },
    async start() {
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      const address = server.address();
      return `http://127.0.0.1:${address.port}`;
    },
    async stop() {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    },
  };
}

async function withHarness(options, run) {
  const harness = createHarness(options);
  const baseUrl = await harness.start();
  try {
    await run(harness, baseUrl);
  } finally {
    await harness.stop();
  }
}

const ownerHeaders = {
  "content-type": "application/json",
  "x-test-user": "test-user",
};

test("a verified billing contact receives transfer decisions instead of workspace members", () => {
  assert.deepEqual(
    bankTransferDecisionRecipients(" Billing@Example.com ", ["owner@example.com", "admin@example.com"]),
    ["billing@example.com"],
  );
});

test("workspaces without a verified billing contact retain verified owner and admin recipients", () => {
  assert.deepEqual(
    bankTransferDecisionRecipients(null, ["Owner@Example.com", "owner@example.com", "admin@example.com"]),
    ["owner@example.com", "admin@example.com"],
  );
});

test("non-owner ISP members and provider owners cannot request or remove billing contacts", async () => {
  await withHarness({}, async (harness, baseUrl) => {
    for (const workspaceId of ["isp-member", "provider-owner"]) {
      const headers = { ...ownerHeaders, "x-fibra-workspace-id": workspaceId };
      const request = await fetch(`${baseUrl}/api/workspace/billing-contact`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email: "billing@example.com" }),
      });
      assert.equal(request.status, 403, `${workspaceId} request must be forbidden`);

      const removal = await fetch(`${baseUrl}/api/workspace/billing-contact`, {
        method: "DELETE",
        headers,
      });
      assert.equal(removal.status, 403, `${workspaceId} removal must be forbidden`);
    }
    assert.equal(harness.sentEmails.length, 0);
    assert.equal(harness.deleteCount, 0);
  });
});

test("opening a valid verification link does not consume its token before confirmation", async () => {
  await withHarness({}, async (harness, baseUrl) => {
    const request = await fetch(`${baseUrl}/api/workspace/billing-contact`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({ email: "billing@example.com" }),
    });
    assert.equal(request.status, 200);
    assert.equal(harness.contact?.verifiedEmail, null);
    assert.equal(harness.contact?.pendingEmail, "billing@example.com");

    const verificationUrl = harness.sentEmails[0].text.match(/https:\/\/\S+/)?.[0];
    assert.ok(verificationUrl, "verification email contains a usable link");
    const token = new URL(verificationUrl).searchParams.get("token");
    assert.ok(token);

    const firstUse = await fetch(
      `${baseUrl}/api/workspace/billing-contact/verify?token=${encodeURIComponent(token)}`,
      { redirect: "manual" },
    );
    assert.equal(firstUse.status, 200);
    assert.match(firstUse.headers.get("content-type"), /text\/html/);
    assert.match(await firstUse.text(), /Confirm billing email/);
    assert.equal(firstUse.headers.get("cache-control"), "no-store");
    assert.equal(harness.contact?.verifiedEmail, null);
    assert.equal(harness.contact?.pendingEmail, "billing@example.com");
    assert.equal(harness.contact?.verificationTokenHash, createHash("sha256").update(token).digest("hex"));

    const confirmed = await fetch(`${baseUrl}/api/workspace/billing-contact/verify`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
      redirect: "manual",
    });
    assert.equal(confirmed.status, 302);
    assert.match(confirmed.headers.get("location"), /billingContact=verified$/);
    assert.equal(harness.contact?.verifiedEmail, "billing@example.com");
    assert.equal(harness.contact?.pendingEmail, null);
    assert.equal(harness.contact?.verificationTokenHash, null);

    const reused = await fetch(
      `${baseUrl}/api/workspace/billing-contact/verify?token=${encodeURIComponent(token)}`,
      { redirect: "manual" },
    );
    assert.equal(reused.status, 400);
    assert.match(await reused.text(), /invalid, expired, or has already been used/i);
    assert.equal(harness.contact?.verifiedEmail, "billing@example.com");
  });
});

test("repeated billing verification requests wait five minutes and retries replace the single-use link", async () => {
  await withHarness({}, async (harness, baseUrl) => {
    harness.seedContact({
      organizationId: "isp-owner",
      verifiedEmail: "current@example.com",
      pendingEmail: null,
      verificationTokenHash: null,
      verificationExpiresAt: null,
      updatedAt: new Date(),
    });
    const submit = (email) => fetch(`${baseUrl}/api/workspace/billing-contact`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({ email }),
    });

    const firstRequest = await submit("first@example.com");
    assert.equal(firstRequest.status, 200);
    assert.equal(harness.sentEmails.length, 2);
    const firstUrl = harness.sentEmails[0].text.match(/https:\/\/\S+/)?.[0];
    assert.ok(firstUrl);
    const firstToken = new URL(firstUrl).searchParams.get("token");
    const firstTokenHash = createHash("sha256").update(firstToken).digest("hex");

    const repeatedRequest = await submit("second@example.com");
    assert.equal(repeatedRequest.status, 429);
    assert.equal(Number(repeatedRequest.headers.get("retry-after")), 300);
    assert.match((await repeatedRequest.json()).error, /try again in about 5 minutes/i);
    assert.equal(harness.sentEmails.length, 2);
    assert.equal(harness.contact?.verifiedEmail, "current@example.com");
    assert.equal(harness.contact?.pendingEmail, "first@example.com");
    assert.equal(harness.contact?.verificationTokenHash, firstTokenHash);

    harness.advanceTime(5 * 60 * 1000);
    const retry = await submit("second@example.com");
    assert.equal(retry.status, 200);
    assert.equal(harness.sentEmails.length, 4);
    const secondUrl = harness.sentEmails[2].text.match(/https:\/\/\S+/)?.[0];
    assert.ok(secondUrl);
    const secondToken = new URL(secondUrl).searchParams.get("token");
    assert.notEqual(secondToken, firstToken);
    assert.notEqual(harness.contact?.verificationTokenHash, firstTokenHash);
    assert.equal(harness.contact?.verifiedEmail, "current@example.com");

    const freshToken = await fetch(
      `${baseUrl}/api/workspace/billing-contact/verify?token=${encodeURIComponent(secondToken)}`,
      { redirect: "manual" },
    );
    assert.equal(freshToken.status, 200);
    assert.equal(harness.contact?.verifiedEmail, "current@example.com");
    const freshConfirmation = await fetch(`${baseUrl}/api/workspace/billing-contact/verify`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: secondToken }),
      redirect: "manual",
    });
    assert.match(freshConfirmation.headers.get("location"), /billingContact=verified$/);
    assert.equal(harness.contact?.verifiedEmail, "second@example.com");
    assert.equal(harness.contact?.pendingEmail, null);

    const reusedFreshToken = await fetch(
      `${baseUrl}/api/workspace/billing-contact/verify?token=${encodeURIComponent(secondToken)}`,
      { redirect: "manual" },
    );
    assert.equal(reusedFreshToken.status, 400);
    assert.match(await reusedFreshToken.text(), /invalid, expired, or has already been used/i);
  });
});

test("a replacement request notifies the current billing contact", async () => {
  await withHarness({}, async (harness, baseUrl) => {
    harness.seedContact({
      organizationId: "isp-owner",
      verifiedEmail: "current@example.com",
      pendingEmail: null,
      verificationTokenHash: null,
      verificationExpiresAt: null,
      updatedAt: new Date(),
    });

    const response = await fetch(`${baseUrl}/api/workspace/billing-contact`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({ email: "replacement@example.com" }),
    });

    assert.equal(response.status, 200);
    assert.equal(harness.sentEmails.length, 2);
    assert.equal(harness.sentEmails[1].to, "current@example.com");
    assert.match(harness.sentEmails[1].subject, /change requested/i);
    assert.match(harness.sentEmails[1].text, /replacement@example\.com/);
    assert.match(harness.sentEmails[1].text, /pending verification/i);
    assert.equal(harness.contact?.verifiedEmail, "current@example.com");
    assert.equal(harness.contact?.pendingEmail, "replacement@example.com");
  });
});

test("a failed replacement security notice does not block the request", async () => {
  await withHarness({
    sendEmail: async (message) => {
      if (message.to === "current@example.com") throw new Error("SMTP unavailable");
    },
  }, async (harness, baseUrl) => {
    harness.seedContact({
      organizationId: "isp-owner",
      verifiedEmail: "current@example.com",
      pendingEmail: null,
      verificationTokenHash: null,
      verificationExpiresAt: null,
      updatedAt: new Date(),
    });

    const response = await fetch(`${baseUrl}/api/workspace/billing-contact`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({ email: "replacement@example.com" }),
    });

    assert.equal(response.status, 200);
    assert.equal(harness.contact?.verifiedEmail, "current@example.com");
    assert.equal(harness.contact?.pendingEmail, "replacement@example.com");
  });
});

test("removing a billing contact notifies the removed address", async () => {
  await withHarness({}, async (harness, baseUrl) => {
    harness.seedContact({
      organizationId: "isp-owner",
      verifiedEmail: "removed@example.com",
      pendingEmail: null,
      verificationTokenHash: null,
      verificationExpiresAt: null,
      updatedAt: new Date(),
    });

    const response = await fetch(`${baseUrl}/api/workspace/billing-contact`, {
      method: "DELETE",
      headers: ownerHeaders,
    });

    assert.equal(response.status, 204);
    assert.equal(harness.sentEmails.length, 1);
    assert.equal(harness.sentEmails[0].to, "removed@example.com");
    assert.match(harness.sentEmails[0].subject, /removed/i);
    assert.match(harness.sentEmails[0].text, /removed from Test ISP/i);
    assert.equal(harness.contact?.verifiedEmail, null);
  });
});

test("a failed removal notice does not block contact removal", async () => {
  await withHarness({
    sendEmail: async () => {
      throw new Error("SMTP unavailable");
    },
  }, async (harness, baseUrl) => {
    harness.seedContact({
      organizationId: "isp-owner",
      verifiedEmail: "removed@example.com",
      pendingEmail: null,
      verificationTokenHash: null,
      verificationExpiresAt: null,
      updatedAt: new Date(),
    });

    const response = await fetch(`${baseUrl}/api/workspace/billing-contact`, {
      method: "DELETE",
      headers: ownerHeaders,
    });

    assert.equal(response.status, 204);
    assert.equal(harness.contact?.verifiedEmail, null);
  });
});

test("an expired verification token does not verify its pending address", async () => {
  const token = "expired-token";
  await withHarness({}, async (harness, baseUrl) => {
    harness.seedContact({
      organizationId: "isp-owner",
      verifiedEmail: "current@example.com",
      pendingEmail: "pending@example.com",
      verificationTokenHash: createHash("sha256").update(token).digest("hex"),
      verificationExpiresAt: new Date(Date.now() - 1_000),
      updatedAt: new Date(),
    });

    const response = await fetch(
      `${baseUrl}/api/workspace/billing-contact/verify?token=${encodeURIComponent(token)}`,
      { redirect: "manual" },
    );
    assert.equal(response.status, 400);
    assert.match(await response.text(), /invalid, expired, or has already been used/i);
    assert.equal(harness.contact?.verifiedEmail, "current@example.com");
    assert.equal(harness.contact?.pendingEmail, "pending@example.com");
  });
});

test("failed verification email delivery leaves the previously verified contact unchanged", async () => {
  await withHarness({
    sendEmail: async () => {
      throw new Error("SMTP unavailable");
    },
  }, async (harness, baseUrl) => {
    harness.seedContact({
      organizationId: "isp-owner",
      verifiedEmail: "current@example.com",
      pendingEmail: null,
      verificationTokenHash: null,
      verificationExpiresAt: null,
      updatedAt: new Date(),
    });

    const response = await fetch(`${baseUrl}/api/workspace/billing-contact`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({ email: "replacement@example.com" }),
    });
    assert.equal(response.status, 502);
    assert.equal(harness.contact?.verifiedEmail, "current@example.com");
    assert.equal(harness.contact?.pendingEmail, null);
    assert.equal(harness.contact?.verificationTokenHash, null);
  });
});
