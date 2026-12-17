import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { build } from "esbuild";
import express from "express";

process.env.DATABASE_URL ??= "postgresql://localhost:5432/fibra-route-tests";
const testDirectory = await mkdtemp(join(dirname(fileURLToPath(import.meta.url)), ".workspace-member-admin-test-"));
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
const { createWorkspaceMemberAdminRouter } = await import(pathToFileURL(bundledRoute).href);
after(async () => {
  await rm(testDirectory, { recursive: true, force: true });
});

function tableName(table) {
  return table[Symbol.for("drizzle:Name")];
}

function conditionPairs(condition) {
  const pairs = [];
  const visited = new WeakSet();
  function visit(value) {
    if (!value || typeof value !== "object" || visited.has(value)) return;
    visited.add(value);
    const chunks = value.queryChunks;
    if (Array.isArray(chunks)) {
      for (let index = 0; index < chunks.length; index += 1) {
        const column = chunks[index];
        if (column?.table && typeof column.name === "string") {
          for (let next = index + 1; next < chunks.length; next += 1) {
            if (chunks[next]?.encoder) {
              pairs.push([column.name, chunks[next].value]);
              break;
            }
            if (chunks[next]?.table) break;
          }
        }
        visit(column);
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
    }
  }
  visit(condition);
  return pairs;
}

function createHarness(seed) {
  const memberships = seed.map((membership) => ({ ...membership }));
  const organizations = [...new Set(memberships.map((membership) => membership.organizationId))]
    .map((id) => ({ id }));

  function select(selection) {
    let table;
    let condition;
    let limitValue = Infinity;
    const builder = {
      from(nextTable) {
        table = nextTable;
        return builder;
      },
      where(nextCondition) {
        condition = nextCondition;
        return builder;
      },
      for() {
        return builder;
      },
      async limit(value) {
        limitValue = value;
        return readRows();
      },
      then(resolve, reject) {
        return Promise.resolve(readRows()).then(resolve, reject);
      },
    };
    function readRows() {
      const source = tableName(table) === "fibra_organizations" ? organizations : memberships;
      const filters = conditionPairs(condition);
      return source
        .filter((row) => filters.every(([column, value]) => {
          if (column === "id" && tableName(table) === "fibra_organizations") return row.id === value;
          if (column === "organization_id") return row.organizationId === value;
          if (column === "user_id") return row.userId === value;
          if (column === "role") return row.role === value;
          return true;
        }))
        .slice(0, limitValue)
        .map((row) => selection
          ? Object.fromEntries(Object.entries(selection).map(([key, column]) => [key, row[column.name === "organization_id" ? "organizationId" : column.name === "user_id" ? "userId" : column.name === "created_at" ? "createdAt" : column.name]]))
          : { ...row });
    }
    return builder;
  }

  const fakeDb = {
    select,
    async transaction(callback) {
      return callback(fakeDb);
    },
    update(table) {
      let changes;
      return {
        set(nextChanges) {
          changes = nextChanges;
          return {
            where(condition) {
              return {
                async returning(selection) {
                  const filters = conditionPairs(condition);
                  const rows = memberships.filter((row) => filters.every(([column, value]) => {
                    if (column === "organization_id") return row.organizationId === value;
                    if (column === "user_id") return row.userId === value;
                    if (column === "role") return row.role === value;
                    return true;
                  }));
                  for (const row of rows) Object.assign(row, changes);
                  return rows.map((row) => Object.fromEntries(Object.entries(selection).map(([key, column]) => [key, row[column.name === "user_id" ? "userId" : column.name]])));
                },
              };
            },
          };
        },
      };
    },
    delete(table) {
      return {
        where(condition) {
          return {
            async returning(selection) {
              const filters = conditionPairs(condition);
              const deleted = memberships.filter((row) => filters.every(([column, value]) => {
                if (column === "organization_id") return row.organizationId === value;
                if (column === "user_id") return row.userId === value;
                if (column === "role") return row.role === value;
                return true;
              }));
              for (const row of deleted) memberships.splice(memberships.indexOf(row), 1);
              return deleted.map((row) => Object.fromEntries(Object.entries(selection).map(([key, column]) => [key, row[column.name === "user_id" ? "userId" : column.name]])));
            },
          };
        },
      };
    },
  };

  const app = express();
  app.use(express.json());
  app.use("/api", createWorkspaceMemberAdminRouter({
    db: fakeDb,
    getUserId: (req) => req.header("x-test-user") ?? null,
    getWorkspaceForUser: async (_userId, workspaceId) => ({
      id: workspaceId ?? "workspace-a",
      name: "Test workspace",
      kind: "provider",
      role: "owner",
    }),
  }));
  const server = createServer(app);

  return {
    memberships,
    async start() {
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      return `http://127.0.0.1:${server.address().port}`;
    },
    async stop() {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    },
  };
}

async function withHarness(seed, run) {
  const harness = createHarness(seed);
  const baseUrl = await harness.start();
  try {
    await run(harness, baseUrl);
  } finally {
    await harness.stop();
  }
}

const owner = { organizationId: "workspace-a", userId: "owner", role: "owner", createdAt: new Date() };
const member = { organizationId: "workspace-a", userId: "teammate", role: "member", createdAt: new Date() };

test("workspace owners can switch member and admin roles", async () => {
  await withHarness([owner, member], async (harness, baseUrl) => {
    const response = await fetch(`${baseUrl}/api/workspace/members/teammate`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify({ role: "admin" }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { userId: "teammate", role: "admin" });
    assert.equal(harness.memberships.find((row) => row.userId === "teammate").role, "admin");

    const demotion = await fetch(`${baseUrl}/api/workspace/members/teammate`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify({ role: "member" }),
    });
    assert.equal(demotion.status, 200);
    assert.equal(harness.memberships.find((row) => row.userId === "teammate").role, "member");
  });
});

test("non-owners cannot change member roles", async () => {
  await withHarness([owner, { ...member, userId: "admin", role: "admin" }], async (_harness, baseUrl) => {
    const response = await fetch(`${baseUrl}/api/workspace/members/teammate`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "admin" },
      body: JSON.stringify({ role: "admin" }),
    });
    assert.equal(response.status, 403);
  });
});

test("removing a member affects only the active workspace membership", async () => {
  await withHarness([
    owner,
    member,
    { ...member, organizationId: "workspace-b" },
  ], async (harness, baseUrl) => {
    const response = await fetch(`${baseUrl}/api/workspace/members/teammate`, {
      method: "DELETE",
      headers: { "x-test-user": "owner" },
    });
    assert.equal(response.status, 204);
    assert.deepEqual(harness.memberships.filter((row) => row.userId === "teammate").map((row) => row.organizationId), ["workspace-b"]);
  });
});

test("the final workspace owner cannot be removed or demoted", async () => {
  await withHarness([owner, member], async (harness, baseUrl) => {
    const remove = await fetch(`${baseUrl}/api/workspace/members/owner`, {
      method: "DELETE",
      headers: { "x-test-user": "owner" },
    });
    assert.equal(remove.status, 409);
    assert.match((await remove.json()).error, /last workspace owner/i);

    const demote = await fetch(`${baseUrl}/api/workspace/members/owner`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-test-user": "owner" },
      body: JSON.stringify({ role: "member" }),
    });
    assert.equal(demote.status, 409);
    assert.equal(harness.memberships.find((row) => row.userId === "owner").role, "owner");
  });
});
