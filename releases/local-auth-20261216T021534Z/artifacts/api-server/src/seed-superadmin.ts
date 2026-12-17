import { eq } from "drizzle-orm";
import { db, platformAdminsTable, pool, usersTable } from "@workspace/db";

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const email = (option("--email") ?? process.env.SUPERADMIN_EMAIL ?? "").trim().toLowerCase();

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error("Provide a valid --email or SUPERADMIN_EMAIL.");
}

try {
  const [user] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);
  if (!user) {
    throw new Error("Create a Fibra account with this email before granting superadmin access.");
  }
  await db
    .insert(platformAdminsTable)
    .values({ userId: user.id, email })
    .onConflictDoUpdate({
      target: platformAdminsTable.userId,
      set: { email },
    });
  process.stdout.write("Fibra account granted platform superadmin access.\n");
} finally {
  await pool.end();
}
