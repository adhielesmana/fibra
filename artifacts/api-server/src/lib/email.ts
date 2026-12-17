import nodemailer, { type Transporter } from "nodemailer";

export type TransactionalEmail = {
  to: string | string[];
  subject: string;
  text: string;
  html: string;
  messageId?: string;
};

type BillingContactSecurityNotice =
  | {
      to: string;
      workspaceName: string;
      change: "replacement_requested";
      replacementEmail: string;
    }
  | {
      to: string;
      workspaceName: string;
      change: "contact_removed";
    };

let transport: Transporter | null = null;

export function isEmailDeliveryConfigured(): boolean {
  return Boolean(process.env.EMAIL_SMTP_URL?.trim() && process.env.EMAIL_FROM?.trim());
}

export async function sendTransactionalEmail(message: TransactionalEmail): Promise<void> {
  const smtpUrl = process.env.EMAIL_SMTP_URL?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!smtpUrl || !from) {
    throw new Error("Email delivery is not configured.");
  }
  transport ??= nodemailer.createTransport(smtpUrl);
  await transport.sendMail({
    from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
    ...(message.messageId ? { messageId: message.messageId } : {}),
  });
}

export function createBillingContactSecurityNotice(
  notice: BillingContactSecurityNotice,
): Omit<TransactionalEmail, "messageId"> {
  const workspaceName = escapeHtml(notice.workspaceName);
  if (notice.change === "replacement_requested") {
    const replacementEmail = escapeHtml(notice.replacementEmail);
    return {
      to: notice.to,
      subject: `Billing email change requested for ${notice.workspaceName}`,
      text: `Someone requested to change the billing email for ${notice.workspaceName} to ${notice.replacementEmail}. This change is pending verification, and the current billing email remains active until the new address is confirmed. If you did not request this, contact your workspace owner.`,
      html: `<main><h1>Billing email change requested</h1><p>Someone requested to change the billing email for <strong>${workspaceName}</strong> to <strong>${replacementEmail}</strong>.</p><p>This change is pending verification. The current billing email remains active until the new address is confirmed.</p><p>If you did not request this, contact your workspace owner.</p></main>`,
    };
  }

  return {
    to: notice.to,
    subject: `Billing email removed for ${notice.workspaceName}`,
    text: `The billing email address ${notice.to} was removed from ${notice.workspaceName}. If you did not expect this, contact a workspace owner.`,
    html: `<main><h1>Billing email removed</h1><p>The billing email address <strong>${escapeHtml(notice.to)}</strong> was removed from <strong>${workspaceName}</strong>.</p><p>If you did not expect this, contact a workspace owner.</p></main>`,
  };
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}
