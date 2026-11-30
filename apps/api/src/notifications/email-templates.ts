import type { EmailMessage } from "./email-provider.js";

export type EmailTemplateData = {
  supplierName?: string;
  branchName?: string | null;
  roleName?: string;
  invitationUrl?: string;
  expiresAt?: string;
  title?: string;
  message?: string;
  actionUrl?: string;
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

const copy: Record<string, { subject: string; heading: string; body: string; button: string }> = {
  "supplier-application-submitted": {
    subject: "Supplier application submitted",
    heading: "Application received",
    body: "A supplier application is ready for review in the AeLPG workspace.",
    button: "Review application",
  },
  "supplier-application-approved": {
    subject: "Supplier application approved",
    heading: "Application update",
    body: "Your supplier application was approved. Sign in to review your supplier workspace.",
    button: "Open supplier workspace",
  },
  "supplier-application-rejected": {
    subject: "Supplier application update",
    heading: "Application update",
    body: "Your supplier application has a review update. Sign in to view the details.",
    button: "Open supplier workspace",
  },
  "supplier-application-requested": {
    subject: "Supplier application update",
    heading: "Action requested",
    body: "Please sign in to review the requested changes to your supplier application.",
    button: "Review application",
  },
  "compliance-document-approved": {
    subject: "Compliance document reviewed",
    heading: "Document review update",
    body: "A supplier compliance document was reviewed. Sign in to view its status.",
    button: "Open supplier workspace",
  },
  "compliance-document-rejected": {
    subject: "Compliance document needs attention",
    heading: "Document review update",
    body: "A supplier compliance document needs attention. Sign in to review the status and next steps.",
    button: "Open supplier workspace",
  },
  "compliance-document-expiring": {
    subject: "Compliance document expiring soon",
    heading: "Document expiration reminder",
    body: "A supplier compliance record expires within 30 days. Sign in to review it.",
    button: "Open supplier workspace",
  },
  "compliance-document-expired": {
    subject: "Compliance document expired",
    heading: "Document expiration update",
    body: "A supplier compliance record has expired. Sign in to review its eligibility status.",
    button: "Open supplier workspace",
  },
  "compliance-document-revoked": {
    subject: "Compliance document status changed",
    heading: "Document status update",
    body: "A supplier compliance document status changed. Sign in to review the current status.",
    button: "Open supplier workspace",
  },
  "staff-invitation-accepted": {
    subject: "Staff invitation accepted",
    heading: "Invitation update",
    body: "An invited person accepted a supplier team invitation.",
    button: "Open supplier workspace",
  },
  "staff-invitation-declined": {
    subject: "Staff invitation declined",
    heading: "Invitation update",
    body: "An invited person declined a supplier team invitation.",
    button: "Open supplier workspace",
  },
  "staff-invitation-revoked": {
    subject: "Supplier invitation revoked",
    heading: "Invitation update",
    body: "A supplier team invitation was revoked. Contact the supplier administrator if you have questions.",
    button: "Open AeLPG",
  },
  "staff-membership-revoked": {
    subject: "Supplier staff access changed",
    heading: "Membership update",
    body: "Your supplier staff access changed. Contact the supplier administrator if you have questions.",
    button: "Open AeLPG",
  },
};

function renderHtml(title: string, body: string, actionUrl?: string, actionLabel?: string): string {
  const action =
    actionUrl && actionLabel
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 16px"><tr><td bgcolor="#c2410c" style="border-radius:6px"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:13px 20px;color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:700;text-decoration:none">${escapeHtml(actionLabel)}</a></td></tr></table><p style="margin:0;color:#64748b;font-size:14px;line-height:1.6;word-break:break-word">If the button does not work, copy this address into your browser:<br>${escapeHtml(actionUrl)}</p>`
      : "";
  const safeTitle = escapeHtml(title);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${safeTitle}</title></head><body style="margin:0;padding:0;background:#f8fafc;color:#0f172a;font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${safeTitle}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f8fafc"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px"><tr><td style="padding:24px 24px 12px;border-bottom:1px solid #e2e8f0"><span style="font-size:20px;font-weight:700;color:#0f172a">Ae<span style="color:#c2410c">LPG</span></span></td></tr><tr><td style="padding:24px"><h1 style="margin:0 0 16px;color:#0f172a;font-size:24px;line-height:1.3">${safeTitle}</h1>${body}${action}</td></tr><tr><td style="padding:16px 24px;border-top:1px solid #e2e8f0;color:#64748b;font-size:13px;line-height:1.5">This message was sent by AeLPG. Sign in to your account to review private business information. Do not reply with passwords or verification codes.</td></tr></table></td></tr></table></body></html>`;
}

export function renderEmailTemplate(
  templateKey: string,
  data: EmailTemplateData,
  recipientEmail: string,
): EmailMessage {
  if (templateKey === "staff-invitation" || templateKey === "staff-invitation-resend") {
    const supplierName = data.supplierName ?? "your supplier team";
    const roleName = data.roleName ?? "staff";
    const branch = data.branchName ? ` at ${data.branchName}` : "";
    const url = data.invitationUrl ?? "";
    const expiry = data.expiresAt
      ? new Date(data.expiresAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })
      : "";
    const resend = templateKey === "staff-invitation-resend" ? "Reminder: " : "";
    const text = `${resend}You have been invited to join ${supplierName}${branch} as ${roleName}.\n\nAccept or decline the invitation: ${url}\n\nThe invitation expires ${expiry}. You must sign in with the invited email address. Membership is created only after you accept.`;
    return {
      to: recipientEmail,
      subject: `${resend}AeLPG supplier staff invitation`,
      text,
      html: renderHtml(
        `${resend}You’re invited to AeLPG`,
        `<p style="margin:0;color:#334155;font-size:16px;line-height:1.6">You have been invited to join <strong>${escapeHtml(supplierName)}</strong>${data.branchName ? ` at <strong>${escapeHtml(data.branchName)}</strong>` : ""} as <strong>${escapeHtml(roleName)}</strong>.</p><p style="margin:16px 0 0;color:#334155;font-size:16px;line-height:1.6">This invitation expires ${escapeHtml(expiry)}. Sign in with the invited email address. Membership is created only after you accept.</p>`,
        url,
        "Review invitation",
      ),
    };
  }

  const template = copy[templateKey] ?? {
    subject: data.title ?? "AeLPG account update",
    heading: data.title ?? "AeLPG account update",
    body: data.message ?? "Sign in to the AeLPG workspace to view this update.",
    button: "Open AeLPG",
  };
  const actionUrl = data.actionUrl ?? "";
  const body = data.message ?? template.body;
  const title = data.title ?? template.heading;
  const text = `${data.title ?? template.heading}\n\n${data.message ?? template.body}${actionUrl ? `\n\n${template.button}: ${actionUrl}` : ""}`;
  return {
    to: recipientEmail,
    subject: template.subject,
    text,
    html: renderHtml(
      title,
      `<p style="margin:0;color:#334155;font-size:16px;line-height:1.6">${escapeHtml(body)}</p><p style="margin:16px 0 0;color:#64748b;font-size:14px;line-height:1.6">No compliance document is attached. Sign in to AeLPG to view the current status and next steps.</p>`,
      actionUrl,
      template.button,
    ),
  };
}
