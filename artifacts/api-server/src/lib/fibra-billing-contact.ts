export function bankTransferDecisionRecipients(
  verifiedBillingEmail: string | null | undefined,
  verifiedOwnerAndAdminEmails: string[],
): string[] {
  const billingEmail = verifiedBillingEmail?.trim().toLowerCase();
  if (billingEmail) return [billingEmail];
  return [...new Set(verifiedOwnerAndAdminEmails.map((email) => email.trim().toLowerCase()).filter(Boolean))];
}
