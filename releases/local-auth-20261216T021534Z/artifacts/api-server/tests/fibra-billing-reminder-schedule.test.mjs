import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { build } from "esbuild";
import express from "express";

process.env.DATABASE_URL ??= "postgresql://localhost:5432/fibra-route-tests";
const testDirectory = await mkdtemp(join(dirname(fileURLToPath(import.meta.url)), ".billing-reminder-test-"));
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
const { createWorkspaceBillingReminderScheduleRouter } = await import(pathToFileURL(bundledRoute).href);
after(async () => {
  await rm(testDirectory, { recursive: true, force: true });
});

function createHarness() {
  let schedule = null;
  const fakeDb = {
    select() {
      let builder;
      builder = {
        from() {
          return builder;
        },
        where() {
          return builder;
        },
        async limit() {
          return schedule ? [{ ...schedule, checkpoints: [...schedule.checkpoints] }] : [];
        },
      };
      return builder;
    },
    insert() {
      return {
        values(values) {
          return {
            onConflictDoUpdate({ set }) {
              schedule = { ...values, ...set, checkpoints: [...set.checkpoints] };
              return {
                async returning() {
                  return [{ ...schedule, checkpoints: [...schedule.checkpoints] }];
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
  app.use("/api", createWorkspaceBillingReminderScheduleRouter({
    db: fakeDb,
    getUserId: (req) => req.header("x-test-user") ?? null,
    getWorkspaceForUser: async (_userId, workspaceId) => ({
      id: "isp-workspace",
      name: "Test ISP",
      kind: workspaceId === "provider" ? "provider" : "isp",
      role: workspaceId === "member" ? "member" : workspaceId === "admin" ? "admin" : "owner",
    }),
    now: () => new Date("2026-12-13T12:00:00.000Z"),
  }));
  const server = createServer(app);

  return {
    async start() {
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      return `http://127.0.0.1:${server.address().port}`;
    },
    async stop() {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    },
  };
}

test("ISP owners and admins can read and update reminder checkpoints", async () => {
  const harness = createHarness();
  const baseUrl = await harness.start();
  try {
    const get = () => fetch(`${baseUrl}/api/workspace/billing-reminder-schedule`, {
      headers: { "x-test-user": "user-1" },
    });
    const defaults = await get();
    assert.equal(defaults.status, 200);
    assert.deepEqual(await defaults.json(), { checkpoints: [-3, 0, 7, 14] });

    const update = await fetch(`${baseUrl}/api/workspace/billing-reminder-schedule`, {
      method: "PUT",
      headers: { "content-type": "application/json", "x-test-user": "user-1", "x-fibra-workspace-id": "admin" },
      body: JSON.stringify({ checkpoints: [10, -5, 0] }),
    });
    assert.equal(update.status, 200);
    assert.deepEqual(await update.json(), { checkpoints: [-5, 0, 10] });
    const persisted = await get();
    assert.deepEqual(await persisted.json(), { checkpoints: [-5, 0, 10] });
  } finally {
    await harness.stop();
  }
});

test("only ISP owners and admins can manage reminder schedules", async () => {
  const harness = createHarness();
  const baseUrl = await harness.start();
  try {
    const member = await fetch(`${baseUrl}/api/workspace/billing-reminder-schedule`, {
      headers: { "x-test-user": "user-1", "x-fibra-workspace-id": "member" },
    });
    assert.equal(member.status, 403);
    const provider = await fetch(`${baseUrl}/api/workspace/billing-reminder-schedule`, {
      headers: { "x-test-user": "user-1", "x-fibra-workspace-id": "provider" },
    });
    assert.equal(provider.status, 403);
    const unauthenticated = await fetch(`${baseUrl}/api/workspace/billing-reminder-schedule`);
    assert.equal(unauthenticated.status, 401);
  } finally {
    await harness.stop();
  }
});

test("invalid and duplicate reminder checkpoints are rejected", async () => {
  const harness = createHarness();
  const baseUrl = await harness.start();
  try {
    for (const checkpoints of [[1, 1], [-31], [366], []]) {
      const response = await fetch(`${baseUrl}/api/workspace/billing-reminder-schedule`, {
        method: "PUT",
        headers: { "content-type": "application/json", "x-test-user": "user-1" },
        body: JSON.stringify({ checkpoints }),
      });
      assert.equal(response.status, 400);
    }
  } finally {
    await harness.stop();
  }
});
