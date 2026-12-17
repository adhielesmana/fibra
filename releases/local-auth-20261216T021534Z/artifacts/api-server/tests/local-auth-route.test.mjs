import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { build } from "esbuild";

const testDirectory = await mkdtemp(join(dirname(fileURLToPath(import.meta.url)), ".local-auth-test-"));
const bundledApp = join(testDirectory, "local-auth-app.mjs");
const dbStub = new URL("./local-auth-db-stub.mjs", import.meta.url).pathname;
const drizzleStub = new URL("./drizzle-test-stub.mjs", import.meta.url).pathname;

await build({
  entryPoints: [new URL("./local-auth-app-entry.mjs", import.meta.url).pathname],
  outfile: bundledApp,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  external: ["express", "cookie-parser"],
  plugins: [{
    name: "local-auth-test-dependencies",
    setup(builder) {
      builder.onResolve({ filter: /^@workspace\/db$/ }, () => ({ path: dbStub }));
      builder.onResolve({ filter: /^drizzle-orm$/ }, () => ({ path: drizzleStub }));
    },
  }],
});

const { default: app } = await import(pathToFileURL(bundledApp).href);
const { resetAuthTestData } = await import(pathToFileURL(dbStub).href);
const server = createServer(app);

async function startServer() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await rm(testDirectory, { recursive: true, force: true });
});

test("local accounts sign up, sign in, expose the session, and sign out", async () => {
  resetAuthTestData();
  const baseUrl = await startServer();
  const email = `auth-${crypto.randomUUID()}@example.test`;

  const signup = await fetch(`${baseUrl}/api/auth/sign-up`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: ` ${email.toUpperCase()} `, username: "local_user", password: "correct horse battery staple" }),
  });
  assert.equal(signup.status, 201);
  const signedUp = await signup.json();
  assert.equal(signedUp.user.email, email);
  assert.equal(signedUp.user.username, "local_user");
  const signupCookie = signup.headers.get("set-cookie");
  assert.match(signupCookie, /HttpOnly/i);
  assert.match(signupCookie, /SameSite=Lax/i);
  const cookie = signupCookie.split(";")[0];
  const currentSession = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } });
  assert.deepEqual(await currentSession.json(), { user: signedUp.user });

  const duplicate = await fetch(`${baseUrl}/api/auth/sign-up`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, username: "another_user", password: "correct horse battery staple" }),
  });
  assert.equal(duplicate.status, 409);

  const wrongPassword = await fetch(`${baseUrl}/api/auth/sign-in`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "not the password" }),
  });
  assert.equal(wrongPassword.status, 401);

  const signin = await fetch(`${baseUrl}/api/auth/sign-in`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "correct horse battery staple" }),
  });
  assert.equal(signin.status, 200);
  assert.deepEqual((await signin.json()).user, signedUp.user);

  const signout = await fetch(`${baseUrl}/api/auth/sign-out`, {
    method: "POST",
    headers: { cookie },
  });
  assert.equal(signout.status, 204);
  const signedOut = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } });
  assert.deepEqual(await signedOut.json(), { user: null });
});
