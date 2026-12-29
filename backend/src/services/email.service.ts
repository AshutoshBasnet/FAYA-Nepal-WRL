import nodemailer, { Transporter } from 'nodemailer';

export interface ApplicationAlertPayload {
  vacancyTitle: string;
  applicantName: string;
  applicantEmail: string;
  phone: string;
  resumeUrl: string;
}

export interface ContactInquiryAlertPayload {
  fullName: string;
  email: string;
  phone?: string | null;
  subject: string;
  message: string;
}

let cachedTransporter: Transporter | null = null;
let hasWarnedMissingSmtp = false;

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim() || '';
  const rawPort = process.env.SMTP_PORT?.trim() || '587';
  const port = Number.parseInt(rawPort, 10);
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_PASS?.trim() || '';
  const from = process.env.SMTP_FROM?.trim() || 'no-reply@fayanepal.org';
  const hrEmail =
    process.env.HR_NOTIFICATION_EMAIL?.trim() || 'hr@fayanepal.org';

  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 587,
    user,
    pass,
    from,
    hrEmail,
    isConfigured: Boolean(host && user && pass),
  };
}

function getTransporter(): Transporter | null {
  const config = getSmtpConfig();

  if (!config.isConfigured) {
    if (!hasWarnedMissingSmtp) {
      hasWarnedMissingSmtp = true;
      console.warn(
        '[EmailService] SMTP credentials are not configured (SMTP_HOST, SMTP_USER, SMTP_PASS). Email notifications will be skipped in this environment.'
      );
    }
    return null;
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: {
        user: config.user,
        pass: config.pass,
      },
    });
  }

  return cachedTransporter;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sends an HR email alert when a candidate submits a job application.
 * Gracefully skips with a warning if SMTP credentials are not configured.
 */
export async function sendApplicationAlert(
  payload: ApplicationAlertPayload
): Promise<boolean> {
  const config = getSmtpConfig();
  const transporter = getTransporter();

  if (!transporter) {
    console.warn(
      `[EmailService] Skipped application alert for "${payload.vacancyTitle}" (${payload.applicantEmail}).`
    );
    return false;
  }

  const subject = `New Job Application: ${payload.vacancyTitle} - ${payload.applicantName}`;
  const text = [
    `A new job application has been submitted on the FAYA Nepal portal.`,
    ``,
    `Vacancy: ${payload.vacancyTitle}`,
    `Applicant: ${payload.applicantName}`,
    `Email: ${payload.applicantEmail}`,
    `Phone: ${payload.phone}`,
    `Resume URL: ${payload.resumeUrl}`,
  ].join('\n');

  const html = `
    <h2>New Job Application Received</h2>
    <p>A new application has been submitted on the FAYA Nepal portal.</p>
    <ul>
      <li><strong>Vacancy:</strong> ${escapeHtml(payload.vacancyTitle)}</li>
      <li><strong>Applicant:</strong> ${escapeHtml(payload.applicantName)}</li>
      <li><strong>Email:</strong> ${escapeHtml(payload.applicantEmail)}</li>
      <li><strong>Phone:</strong> ${escapeHtml(payload.phone)}</li>
      <li><strong>Resume:</strong> <a href="${escapeHtml(payload.resumeUrl)}" target="_blank" rel="noopener noreferrer">View / Download PDF</a></li>
    </ul>
  `.trim();

  await transporter.sendMail({
    from: config.from,
    to: config.hrEmail,
    replyTo: payload.applicantEmail,
    subject,
    text,
    html,
  });

  return true;
}

/**
 * Sends an email alert to HR/admin when a visitor submits a contact inquiry.
 * Gracefully skips with a warning if SMTP credentials are not configured.
 */
export async function sendContactInquiryAlert(
  payload: ContactInquiryAlertPayload
): Promise<boolean> {
  const config = getSmtpConfig();
  const transporter = getTransporter();

  if (!transporter) {
    console.warn(
      `[EmailService] Skipped contact inquiry alert from ${payload.email} ("${payload.subject}").`
    );
    return false;
  }

  const subject = `New Contact Inquiry: ${payload.subject}`;
  const phoneDisplay = payload.phone?.trim() || 'Not provided';
  const text = [
    `A new contact inquiry has been submitted on the FAYA Nepal portal.`,
    ``,
    `Name: ${payload.fullName}`,
    `Email: ${payload.email}`,
    `Phone: ${phoneDisplay}`,
    `Subject: ${payload.subject}`,
    ``,
    `Message:`,
    payload.message,
  ].join('\n');

  const html = `
    <h2>New Contact Inquiry Received</h2>
    <p>A new contact message has been submitted on the FAYA Nepal portal.</p>
    <ul>
      <li><strong>Name:</strong> ${escapeHtml(payload.fullName)}</li>
      <li><strong>Email:</strong> ${escapeHtml(payload.email)}</li>
      <li><strong>Phone:</strong> ${escapeHtml(phoneDisplay)}</li>
      <li><strong>Subject:</strong> ${escapeHtml(payload.subject)}</li>
    </ul>
    <p><strong>Message:</strong></p>
    <p style="white-space: pre-wrap;">${escapeHtml(payload.message)}</p>
  `.trim();

  await transporter.sendMail({
    from: config.from,
    to: config.hrEmail,
    replyTo: payload.email,
    subject,
    text,
    html,
  });

  return true;
}
