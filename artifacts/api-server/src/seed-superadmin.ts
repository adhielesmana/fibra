import { clerkClient } from "@clerk/express";
import { db, platformAdminsTable, pool } from "@workspace/db";

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const email = (option("--email") ?? process.env.SUPERADMIN_EMAIL ?? "").trim().toLowerCase();
const username = (option("--username") ?? process.env.SUPERADMIN_USERNAME ?? "").trim();

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error("Provide a valid --email or SUPERADMIN_EMAIL.");
}
if (username && !/^[a-zA-Z0-9_-]{3,64}$/.test(username)) {
  throw new Error("Username must be 3–64 characters and contain only letters, numbers, underscores, or hyphens.");
}
if (!process.env.CLERK_SECRET_KEY) {
  throw new Error("CLERK_SECRET_KEY must be available to connect to this Clerk instance.");
}

try {
  const page = await clerkClient.users.getUserList({ emailAddress: [email], limit: 100 });
  const exactMatches = page.data.filter((user) =>
    user.emailAddresses.some((address) => address.emailAddress.toLowerCase() === email),
  );
  if (exactMatches.length > 1) {
    throw new Error("More than one exact email match was returned; no account was changed.");
  }

  let user = exactMatches[0];
  if (!user) {
    if (!username) throw new Error("Provide --username when creating a new Clerk user.");
    user = await clerkClient.users.createUser({
      emailAddress: [email],
      emailAddressIdentificationStatus: ["reserved"],
      username,
      skipPasswordRequirement: true,
    });
    console.log("Created the Clerk account without setting a password.");
    console.log("Complete the account's email verification, then run this command again to grant superadmin access.");
  }

  const verifiedEmail = user.emailAddresses.some(
    (address) =>
      address.emailAddress.toLowerCase() === email &&
      address.verification?.status === "verified",
  );
  if (!verifiedEmail) {
    console.log("No superadmin role was granted because the email is not verified yet.");
  } else {
    await db
      .insert(platformAdminsTable)
      .values({ userId: user.id, email })
      .onConflictDoUpdate({
        target: platformAdminsTable.userId,
        set: { email },
      });
    console.log("Verified Clerk user granted Fibra platform superadmin access.");
  }
} finally {
  await pool.end();
}
