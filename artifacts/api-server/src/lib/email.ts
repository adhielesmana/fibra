import { createTransport, type MailOptions } from "nodemailer";
import { db } from "@workspace/db";
import { fibraWorkspaceBillingContactsTable } from "@workspace/db";
import { fibraWorkspaceInvitationsTable } from "@workspace/db";
import { organizationsTable } from "@workspace/db";
import { sessionUser } from "../lib/auth";
import { getWorkspaceForUser } from "../lib/fibra-data";
import type { Response } from "express";

const transporter = createTransport({
  host: process.env.SMTP_HOST || "smtp.example.com",
  port: parseInt(process.env.SMTP_PORT || "587"),
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  secure: process.env.SMTP_SECURE === "true",
});

function fail(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

/** Send a billing email verification link */
export async function sendBillingVerificationEmail(
  organizationId: string,
  pendingEmail: string,
  userEmail: string
): Promise<void> {
  const verificationToken = await randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h TTL

  await db
    .insert(fibraWorkspaceBillingContactsTable)
    .values({
      organizationId,
      pendingEmail,
      verificationTokenHash: verificationToken,
      verificationExpiresAt: expiresAt,
    })
    .onConflictDoNothing();

  const verificationUrl = `${process.env.PUBLIC_URL}/workspace/billing-contacts/verify?token=${verificationToken}`;

  await transporter.sendMail({
    from: `"Fibra" <no-reply@${process.env.DOMAIN || "example.com"}>`,
    to: pendingEmail,
    subject: "Verify your billing email – Fibra",
    text: `Please verify your billing email by clicking the link below,\n\n${verificationUrl}\n\nThis link will expire in 24 hours.`,
    html: `<p>Please verify your billing email by clicking the link below:</p><p><a href="${verificationUrl}">Verify email</a></p><p>This link will expire in 24 hours.</p>`,
  });
}

/** Send an invitation email */
export async function sendInvitationEmail(
  organizationId: string,
  email: string,
  role: string,
  inviterName: string,
  acceptToken: string
): Promise<void> {
  const invitationUrl = `${process.env.PUBLIC_URL}/workspace/invitations/accept?token=${acceptToken}`;

  await transporter.sendMail({
    from: `"Fibra" <no-reply@${process.env.DOMAIN || "example.com"}>`,
    to: email,
    subject: `You're invited to join ${organizationId} on Fibra`,
    text: `${inviterName} has invited you to join their Fibra workspace as a ${role}.\n\nAccept the invitation here: ${invitationUrl}\n\nIf you didn't expect this invitation, please ignore this email.`,
    html: `<p>${inviterName} has invited you to join their Fibra workspace as a <strong>${role}</strong>.</p><p>Accept the invitation here: <a href="${invitationUrl}">Accept invitation</a></p><p>If you didn't expect this invitation, please ignore this email.</p>`,
  });
}

/** Send a top-up review decision email */
export async function sendTopupReviewEmail(
  organizationId: string,
  email: string,
  topupAmount: number,
  decision: "approved" | "rejected",
  note?: string
): Promise<void) {
  const status = decision === "approved" ? "approved" : "rejected";
  const action = decision === "approved" ? "credited" : "rejected";

  await transporter.sendMail({
    from: `"Fibra" <no-reply@${process.env.DOMAIN || "example.com"}>`,
    to: email,
    subject: `Top-up ${status} – Fibra`,
    text: `Your top-up of IDR ${topupAmount} has been ${action}.\n\nNote: ${note || "No additional notes."}`,
    html: `<p>Your top-up of <strong>IDR ${topupAmount}</strong> has been <strong>${status}</strong>.</p><p><em>${note || "No additional notes."}</em></p>`,
  });
}

/** Send an invoice payment notification email */
export async function sendInvoicePaymentEmail(
  organizationId: string,
  invoiceId: string,
  amount: number,
  currency: string,
  payerEmail: string
): Promise<void> {
  await transporter.sendMail({
    from: `"Fibra" <no-reply@${process.env.DOMAIN || "example.com"}>`,
    to: payerEmail,
    subject: `Invoice payment received – Fibra`,
    text: `Your invoice payment of ${currency} ${amount} has been received.\n\nInvoice ID: ${invoiceId}\n\nThank you for your payment.`,
    html: `<p>Your invoice payment of <strong>${currency} ${amount}</strong> has been <strong>received</strong>.</p><p>Invoice ID: <strong>${invoiceId}</strong></p><p>Thank you for your payment.</p>`,
  });
}

export type { MailOptions } from "nodemailer";