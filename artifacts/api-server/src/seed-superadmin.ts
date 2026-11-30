import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, platformAdminsTable, pool, usersTable } from "@workspace/db";
import { hashPassword, normalizeEmail } from "./lib/auth";

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const email = normalizeEmail(option("--email") ?? process.env.SUPERADMIN_EMAIL ?? "");
const username = (option("--username") ?? process.env.SUPERADMIN_USERNAME ?? "").trim();
const explicitPassword = option("--password") ?? process.env.SUPERADMIN_PASSWORD ?? "";

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error("Provide a valid --email or SUPERADMIN_EMAIL.");
}
if (username && !/^[a-zA-Z0-9_-]{3,64}$/.test(username)) {
  throw new Error("Username must be 3–64 characters and contain only letters, numbers, underscores, or hyphens.");
}

let password = explicitPassword;
let generatedPassword = false;
if (!password) {
  password = randomBytes(18).toString("base64url");
  generatedPassword = true;
}
if (password.length < 8) {
  throw new Error("The superadmin password must be at least 8 characters.");
}

try {
  const [existing] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  let userId: string;
  if (!existing) {
    if (!username) throw new Error("Provide --username when creating a new account.");
    const [created] = await db
      .insert(usersTable)
      .values({ email, username, passwordHash: await hashPassword(password) })
      .returning({ id: usersTable.id });
    userId = created.id;
    console.log(`Created the Fibra account for ${email}.`);
  } else {
    userId = existing.id;
    if (explicitPassword) {
      await db
        .update(usersTable)
        .set({ passwordHash: await hashPassword(password) })
        .where(eq(usersTable.id, userId));
      console.log("Replaced the existing account password.");
    }
  }

  await db
    .insert(platformAdminsTable)
    .values({ userId, email })
    .onConflictDoUpdate({
      target: platformAdminsTable.userId,
      set: { email },
    });
  console.log("Granted Fibra platform superadmin access.");

  if (!existing && generatedPassword) {
    console.log(`Initial password (shown once): ${password}`);
  } else if (existing && generatedPassword) {
    console.log("Password was left unchanged. Pass --password to replace it.");
  }
} finally {
  await pool.end();
}
