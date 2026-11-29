import nodemailer from 'nodemailer';
import { config } from './config';

export interface MailResult {
  sent: boolean;
  configured: boolean;
  error?: string;
}

function getTransporter() {
  if (!config.smtp.pass) {
    return null;
  }
  return nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass,
    },
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendVerificationEmail(
  toEmail: string,
  username: string,
  verifyUrl: string
): Promise<MailResult> {
  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[mailer] SMTP_PASS is not configured; verification email was not sent.');
    return { sent: false, configured: false };
  }

  const safeUser = escapeHtml(username);
  const safeUrl = escapeHtml(verifyUrl);

  try {
    await transporter.sendMail({
      from: `"vexra.wtf" <${config.smtp.user}>`,
      to: toEmail,
      subject: 'Verify your vexra.wtf account',
      text: `Hello ${username},\n\nConfirm your email address to activate verification on your vexra.wtf/@${username} profile:\n${verifyUrl}\n\nThis link expires in 24 hours.\n\n— vexra.wtf`,
      html: `
        <div style="background:#080808;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:40px 24px;">
          <div style="max-width:480px;margin:0 auto;background:#111216;border:1px solid #222631;border-radius:14px;padding:32px;">
            <div style="font-size:18px;font-weight:700;letter-spacing:-0.02em;color:#FFFFFF;margin-bottom:20px;">vexra.wtf</div>
            <h1 style="font-size:20px;font-weight:600;margin:0 0 12px;color:#FFFFFF;">Verify your email address</h1>
            <p style="font-size:14px;line-height:1.6;color:#A1A7B3;margin:0 0 24px;">
              Your handle <strong style="color:#FFFFFF;">vexra.wtf/${safeUser}</strong> is reserved. Confirm your email address below to verify your account.
            </p>
            <a href="${safeUrl}" style="display:inline-block;background:#168BFF;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:10px;">
              Verify Email
            </a>
            <p style="font-size:12px;line-height:1.6;color:#6E7685;margin:24px 0 0;">
              This link expires in 24 hours. If you did not create a vexra.wtf account, you can safely ignore this message.
            </p>
          </div>
        </div>
      `,
    });
    return { sent: true, configured: true };
  } catch (err) {
    console.error('[mailer] Failed to send verification email:', err instanceof Error ? err.message : 'Unknown error');
    return { sent: false, configured: true, error: 'Failed to deliver verification email.' };
  }
}

export async function sendPasswordResetEmail(
  toEmail: string,
  username: string,
  resetUrl: string
): Promise<MailResult> {
  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[mailer] SMTP_PASS is not configured; password reset email was not sent.');
    return { sent: false, configured: false };
  }

  const safeUser = escapeHtml(username);
  const safeUrl = escapeHtml(resetUrl);

  try {
    await transporter.sendMail({
      from: `"vexra.wtf" <${config.smtp.user}>`,
      to: toEmail,
      subject: 'Reset your vexra.wtf password',
      text: `Hello ${username},\n\nReset your vexra.wtf password using the link below:\n${resetUrl}\n\nThis link expires in 1 hour.\n\n— vexra.wtf`,
      html: `
        <div style="background:#080808;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:40px 24px;">
          <div style="max-width:480px;margin:0 auto;background:#111216;border:1px solid #222631;border-radius:14px;padding:32px;">
            <div style="font-size:18px;font-weight:700;letter-spacing:-0.02em;color:#FFFFFF;margin-bottom:20px;">vexra.wtf</div>
            <h1 style="font-size:20px;font-weight:600;margin:0 0 12px;color:#FFFFFF;">Password reset request</h1>
            <p style="font-size:14px;line-height:1.6;color:#A1A7B3;margin:0 0 24px;">
              We received a request to reset the password for <strong style="color:#FFFFFF;">@${safeUser}</strong>.
            </p>
            <a href="${safeUrl}" style="display:inline-block;background:#168BFF;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:10px;">
              Reset Password
            </a>
            <p style="font-size:12px;line-height:1.6;color:#6E7685;margin:24px 0 0;">
              This link expires in 1 hour. If you didn't request this, no action is needed.
            </p>
          </div>
        </div>
      `,
    });
    return { sent: true, configured: true };
  } catch (err) {
    console.error('[mailer] Failed to send reset email:', err instanceof Error ? err.message : 'Unknown error');
    return { sent: false, configured: true, error: 'Failed to deliver password reset email.' };
  }
}
