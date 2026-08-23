// Server-only Gmail mailer. Never import this from route files or *.functions.ts
// directly at the top level — load it inside a server handler, same rule as the
// old Supabase admin client.
//
// Required environment variables (set these in Vercel → Project Settings → Environment Variables):
//   GMAIL_USER          the Gmail address you're sending from, e.g. you@gmail.com
//   GMAIL_APP_PASSWORD  a 16-character Gmail "App Password" (NOT your normal Gmail password)
//   ADMIN_EMAIL         where booking requests should be delivered (can be the same as GMAIL_USER)
//
// How to get a Gmail App Password:
//   1. Turn on 2-Step Verification on the Gmail account: https://myaccount.google.com/security
//   2. Go to https://myaccount.google.com/apppasswords
//   3. Create an app password (name it anything, e.g. "Brinco website")
//   4. Copy the 16-character password it gives you — that's GMAIL_APP_PASSWORD

import nodemailer from "nodemailer";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing environment variable: ${name}. Set it in your hosting provider's project settings.`,
    );
  }
  return value;
}

function createTransport() {
  const user = requireEnv("GMAIL_USER");
  const pass = requireEnv("GMAIL_APP_PASSWORD");

  return nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });
}

let _transporter: ReturnType<typeof createTransport> | undefined;

function getTransporter() {
  if (!_transporter) _transporter = createTransport();
  return _transporter;
}

export async function sendBookingEmail(params: {
  fullName: string;
  contact: string;
  projectDetails: string;
  serviceTitle: string;
  items: { groupName: string; name: string; description: string }[];
  dueText: string;
}) {
  const adminEmail = requireEnv("ADMIN_EMAIL");
  const gmailUser = requireEnv("GMAIL_USER");
  const transporter = getTransporter();

  const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(params.contact);

  const itemsHtml = params.items
    .map(
      (i) =>
        `<li style="margin-bottom:12px;"><strong>${escapeHtml(i.groupName)}</strong> — ${escapeHtml(i.name)}<br/><span style="color:#666;font-size:13px;">${escapeHtml(i.description)}</span></li>`,
    )
    .join("");

  const itemsText = params.items
    .map((i) => `• [${i.groupName}] ${i.name} — ${i.description}`)
    .join("\n");

  await transporter.sendMail({
    from: `"Brinco Website" <${gmailUser}>`,
    to: adminEmail,
    ...(looksLikeEmail ? { replyTo: params.contact } : {}),
    subject: `New booking request — ${params.serviceTitle}`,
    text: [
      `New booking request`,
      ``,
      `Name: ${params.fullName}`,
      `Email/Phone: ${params.contact}`,
      `Service: ${params.serviceTitle}`,
      `Needed by: ${params.dueText || "Not specified"}`,
      params.projectDetails ? `\nProject details:\n${params.projectDetails}` : "",
      ``,
      `Selected items:`,
      itemsText,
    ].join("\n"),
    html: `
      <div style="font-family:sans-serif;max-width:560px;">
        <h2 style="margin-bottom:4px;">New booking request</h2>
        <p style="color:#666;margin-top:0;">${escapeHtml(params.serviceTitle)}</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;">
          <tr><td style="padding:4px 0;color:#666;">Name</td><td style="padding:4px 0;">${escapeHtml(params.fullName)}</td></tr>
          <tr><td style="padding:4px 0;color:#666;">Email/Phone</td><td style="padding:4px 0;">${escapeHtml(params.contact)}</td></tr>
          <tr><td style="padding:4px 0;color:#666;">Needed by</td><td style="padding:4px 0;">${escapeHtml(params.dueText || "Not specified")}</td></tr>
        </table>
        ${
          params.projectDetails
            ? `<h3 style="margin-bottom:8px;">Project details</h3><p style="white-space:pre-wrap;">${escapeHtml(params.projectDetails)}</p>`
            : ""
        }
        <h3 style="margin-bottom:8px;">Selected items</h3>
        <ul style="padding-left:18px;margin:0;">${itemsHtml}</ul>
      </div>
    `,
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
