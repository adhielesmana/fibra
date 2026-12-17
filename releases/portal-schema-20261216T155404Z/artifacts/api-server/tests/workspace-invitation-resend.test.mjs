import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { build } from "esbuild";
import express from "express";

process.env.DATABASE_URL ??= "postgresql://localhost:5432/fibra-route-tests";
process.env.APP_ORIGIN = "https://fibra.test";
const testDirectory = await mkdtemp(join(dirname(fileURLToPath(import.meta.url)), ".invitation-resend-test-"));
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
const { createWorkspaceInvitationResendRouter } = await import(pathToFileURL(bundledRoute).href);
after(async () => {
  await rm(testDirectory, { recursive: true, force: true });
});

const fixedNow = new Date("2026-12-14T12:00:00.000Z");

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function createHarness({
  status = "delivery_failed",
  expiresAt = new Date(fixedNow.getTime() - 60_000),
  role = "admin",
  pendingConflict = null,
  sendEmail = async () => {},
} = {}) {
  let invitation = {
    id: "860c9e32-3f98-4a9c-8f2d-cd44ef5d17f1",
    organizationId: "workspace-a",
    email: "teammate@example.com",
    role: "member",
    tokenHash: hashToken("previous-invitation-token"),
    status,
    invitedByUserId: "original-inviter",
    acceptedByUserId: null,
    expiresAt,
    acceptedAt: null,
    createdAt: new Date(fixedNow.getTime() - 86_400_000),
  };
  let otherInvitation = pendingConflict;
  let selectCount = 0;
  const sentEmails = [];

  const fakeDb = {
    select() {
      const selectedQuery = ++selectCount;
      const query = {
        from() { return query; },
        where() { return query; },
        for() { return query; },
        async limit() {
          if (selectedQuery === 1) return invitation ? [{ ...invitation }] : [];
          return otherInvitation ? [{ ...otherInvitation }] : [];
        },
      };
      return query;
    },
    async transaction(callback) {
      return callback(fakeDb);
    },
    update() {
      let changes;
      return {
        set(nextChanges) {
          changes = nextChanges;
          const apply = () => {
            if (changes.tokenHash || changes.status === "delivery_failed") {
              if (invitation) invitation = { ...invitation, ...changes };
            } else if (changes.status === "expired" && otherInvitation) {
              otherInvitation = { ...otherInvitation, ...changes };
            }
            return invitation ? [{ ...invitation }] : [];
          };
          return {
            where() {
              return {
                async returning() { return apply(); },
                then(resolve, reject) {
                  return Promise.resolve(apply()).then(resolve, reject);
                },
              };
            },
          };
        },
      };
    },
  };

  const app = express();
  app.use(express.json());
  app.use("/api", createWorkspaceInvitationResendRouter({
    db: fakeDb,
    getUserId: (req) => req.header("x-test-user") ?? null,
    getWorkspaceForUser: async (_userId, workspaceId) => ({
      id: workspaceId ?? "workspace-a",
      name: "Test workspace",
      kind: "provider",
      role,
    }),
    isEmailDeliveryConfigured: () => true,
    now: () => new Date(fixedNow),
    sendTransactionalEmail: async (message) => {
      sentEmails.push(message);
      await sendEmail(message);
    },
  }));
  const server = createServer(app);

  return {
    sentEmails,
    get invitation() { return { ...invitation }; },
    get otherInvitation() { return otherInvitation && { ...otherInvitation }; },
    async start() {
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      return `http://127.0.0.1:${server.address().port}`;
    },
    async stop() {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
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

const headers = { "x-test-user": "workspace-admin" };

test("an admin can resend a failed invitation with a new token and seven-day expiry", async () => {
  await withHarness({}, async (harness, baseUrl) => {
    const oldHash = harness.invitation.tokenHash;
    const response = await fetch(
      `${baseUrl}/api/workspace/invitations/${harness.invitation.id}/resend`,
      { method: "POST", headers },
    );

    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.status, "pending");
    assert.equal(harness.invitation.status, "pending");
    assert.equal(harness.invitation.expiresAt.getTime(), fixedNow.getTime() + 7 * 24 * 60 * 60 * 1000);
    assert.notEqual(harness.invitation.tokenHash, oldHash);
    assert.equal(harness.sentEmails.length, 1);
    assert.equal(harness.sentEmails[0].to, "teammate@example.com");
    const token = new URL(harness.sentEmails[0].text.match(/https:\/\/\S+/)[0]).searchParams.get("token");
    assert.ok(token);
    assert.equal(harness.invitation.tokenHash, hashToken(token));
    assert.notEqual(harness.invitation.tokenHash, oldHash);
  });
});

test("an expired pending invitation can be resent", async () => {
  await withHarness({
    status: "pending",
    expiresAt: new Date(fixedNow.getTime() - 1),
    role: "owner",
  }, async (harness, baseUrl) => {
    const response = await fetch(
      `${baseUrl}/api/workspace/invitations/${harness.invitation.id}/resend`,
      { method: "POST", headers },
    );

    assert.equal(response.status, 200);
    assert.equal(harness.invitation.status, "pending");
    assert.ok(harness.invitation.expiresAt > fixedNow);
    assert.equal(harness.sentEmails.length, 1);
    assert.match(harness.sentEmails[0].text, /as a member/);
  });
});

test("failed resend delivery leaves the invitation marked delivery_failed", async () => {
  await withHarness({
    sendEmail: async () => { throw new Error("SMTP unavailable"); },
  }, async (harness, baseUrl) => {
    const oldHash = harness.invitation.tokenHash;
    const response = await fetch(
      `${baseUrl}/api/workspace/invitations/${harness.invitation.id}/resend`,
      { method: "POST", headers },
    );

    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /could not be emailed/i);
    assert.equal(harness.invitation.status, "delivery_failed");
    assert.notEqual(harness.invitation.tokenHash, oldHash);
  });
});

test("members cannot resend invitations and pending invitations cannot be resent", async () => {
  await withHarness({ role: "member" }, async (harness, baseUrl) => {
    const response = await fetch(
      `${baseUrl}/api/workspace/invitations/${harness.invitation.id}/resend`,
      { method: "POST", headers },
    );
    assert.equal(response.status, 403);
    assert.equal(harness.sentEmails.length, 0);
  });

  await withHarness({ status: "pending", expiresAt: new Date(fixedNow.getTime() + 60_000) }, async (harness, baseUrl) => {
    const response = await fetch(
      `${baseUrl}/api/workspace/invitations/${harness.invitation.id}/resend`,
      { method: "POST", headers },
    );
    assert.equal(response.status, 409);
    assert.equal(harness.sentEmails.length, 0);
  });
});

test("resending an older failed invitation cannot replace another live invitation", async () => {
  await withHarness({
    pendingConflict: {
      id: "3ddae27b-0c6c-4c4b-9f4e-1d0ad45d52db",
      expiresAt: new Date(fixedNow.getTime() + 60_000),
    },
  }, async (harness, baseUrl) => {
    const response = await fetch(
      `${baseUrl}/api/workspace/invitations/${harness.invitation.id}/resend`,
      { method: "POST", headers },
    );
    assert.equal(response.status, 409);
    assert.equal(harness.invitation.status, "delivery_failed");
    assert.equal(harness.sentEmails.length, 0);
  });
});
