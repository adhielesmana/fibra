import { createHash } from "node:crypto";

type InvitationEmailAddress = {
  emailAddress: string;
  verification?: { status?: string | null } | null;
};

export function hashWorkspaceInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function hasVerifiedWorkspaceInvitationEmail(
  invitationEmail: string,
  emailAddresses: InvitationEmailAddress[],
): boolean {
  const normalizedInvitationEmail = invitationEmail.trim().toLowerCase();
  return emailAddresses.some((address) =>
    address.verification?.status === "verified" &&
    address.emailAddress.trim().toLowerCase() === normalizedInvitationEmail,
  );
}
