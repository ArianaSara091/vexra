import nodemailer, { Transporter } from 'nodemailer';
import { getSmtpConfig, SmtpRuntimeConfig } from './config';

export interface MailResult {
  sent: boolean;
  configured: boolean;
  error?: string;
  code?: string;
  responseCode?: number;
  messageId?: string;
}

export interface SmtpStatusSummary {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  requireTls: boolean;
  from: string;
  hasUser: boolean;
  hasPass: boolean;
  missingVars: string[];
}

export interface SmtpDiagnosticResult extends SmtpStatusSummary {
  ok: boolean;
  error?: string;
  code?: string;
  responseCode?: number;
  command?: string;
  checkedAt: string;
}

function getMissingSmtpVars(smtp: SmtpRuntimeConfig): string[] {
  const missing: string[] = [];
  if (!smtp.host) missing.push('SMTP_HOST');
  if (!smtp.user) missing.push('SMTP_USER');
  if (!smtp.pass) missing.push('SMTP_PASS');
  return missing;
}

export function getSmtpStatus(): SmtpStatusSummary {
  const smtp = getSmtpConfig();
  const missingVars = getMissingSmtpVars(smtp);
  return {
    configured: missingVars.length === 0,
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    requireTls: smtp.requireTls,
    from: smtp.from,
    hasUser: Boolean(smtp.user),
    hasPass: Boolean(smtp.pass),
    missingVars,
  };
}

function sanitizeSmtpError(
  err: unknown,
  smtp: SmtpRuntimeConfig
): { message: string; code?: string; responseCode?: number; command?: string } {
  const raw = err as {
    message?: string;
    code?: string;
    responseCode?: number;
    command?: string;
    response?: string;
  } | null;

  let msg =
    raw && typeof raw.message === 'string' && raw.message.trim()
      ? raw.message.trim()
      : 'SMTP connection or delivery failed.';

  if (smtp.pass) {
    msg = msg.split(smtp.pass).join('[REDACTED]');
  }
  if (smtp.user) {
    msg = msg.split(smtp.user).join('[REDACTED_USER]');
  }

  // Strip any base64 auth payloads or secret-like key=value substrings
  msg = msg.replace(/AUTH\s+(PLAIN|LOGIN)\s+[A-Za-z0-9+/=]+/gi, 'AUTH $1 [REDACTED]');
  msg = msg.replace(/(pass(word)?|secret|token|api[-_]?key)\s*[:=]\s*\S+/gi, '$1=[REDACTED]');

  if (raw?.responseCode === 525 || /unauthorized ip/i.test(msg)) {
    msg = `${msg} (Brevo's Authorized IPs filter is blocking this server's outbound IP.)`;
  }

  if (msg.length > 260) {
    msg = `${msg.slice(0, 257)}...`;
  }

  return {
    message: msg,
    code: typeof raw?.code === 'string' ? raw.code : undefined,
    responseCode: typeof raw?.responseCode === 'number' ? raw.responseCode : undefined,
    command: typeof raw?.command === 'string' ? raw.command : undefined,
  };
}

function getTransporter(): {
  transporter: Transporter | null;
  smtp: SmtpRuntimeConfig;
  missingVars: string[];
} {
  const smtp = getSmtpConfig();
  const missingVars = getMissingSmtpVars(smtp);
  if (missingVars.length > 0) {
    return { transporter: null, smtp, missingVars };
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    requireTLS: smtp.requireTls,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
    tls: {
      minVersion: 'TLSv1.2',
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  return { transporter, smtp, missingVars };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function verifySmtpConnection(): Promise<SmtpDiagnosticResult> {
  const checkedAt = new Date().toISOString();
  const { transporter, smtp, missingVars } = getTransporter();
  const status: SmtpStatusSummary = {
    configured: missingVars.length === 0,
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    requireTls: smtp.requireTls,
    from: smtp.from,
    hasUser: Boolean(smtp.user),
    hasPass: Boolean(smtp.pass),
    missingVars,
  };

  if (!transporter) {
    return {
      ...status,
      ok: false,
      error: `Missing SMTP environment variables in backend runtime: ${missingVars.join(', ')}.`,
      checkedAt,
    };
  }

  try {
    await transporter.verify();
    return {
      ...status,
      ok: true,
      checkedAt,
    };
  } catch (err) {
    const safe = sanitizeSmtpError(err, smtp);
    console.error('[mailer] SMTP verify failed:', {
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      code: safe.code,
      responseCode: safe.responseCode,
      command: safe.command,
      error: safe.message,
    });
    return {
      ...status,
      ok: false,
      error: safe.message,
      code: safe.code,
      responseCode: safe.responseCode,
      command: safe.command,
      checkedAt,
    };
  }
}

export async function sendVerificationEmail(
  toEmail: string,
  username: string,
  verifyUrl: string
): Promise<MailResult> {
  const { transporter, smtp, missingVars } = getTransporter();
  if (!transporter) {
    const error = `Missing SMTP environment variables in backend runtime: ${missingVars.join(', ')}.`;
    console.warn(`[mailer] ${error}`);
    return { sent: false, configured: false, error };
  }

  const safeUser = escapeHtml(username);
  const safeUrl = escapeHtml(verifyUrl);

  try {
    const info = await transporter.sendMail({
      from: `"vexra.wtf" <${smtp.from}>`,
      replyTo: smtp.from,
      to: toEmail,
      subject: 'Verify your vexra.wtf account',
      text: `Hello ${username},\n\nConfirm your email address to activate verification on your vexra.wtf/${username} profile:\n${verifyUrl}\n\nThis link expires in 24 hours.\n\n— vexra.wtf`,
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

    if (Array.isArray(info.rejected) && info.rejected.length > 0 && (!info.accepted || info.accepted.length === 0)) {
      console.error('[mailer] Verification email rejected by SMTP server');
      return {
        sent: false,
        configured: true,
        error: 'Verification email was rejected by the SMTP server.',
      };
    }

    return { sent: true, configured: true, messageId: info.messageId };
  } catch (err) {
    const safe = sanitizeSmtpError(err, smtp);
    console.error('[mailer] Failed to send verification email:', {
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      code: safe.code,
      responseCode: safe.responseCode,
      command: safe.command,
      error: safe.message,
    });
    return {
      sent: false,
      configured: true,
      error: safe.message,
      code: safe.code,
      responseCode: safe.responseCode,
    };
  }
}

export async function sendVerificationCodeEmail(toEmail: string, username: string, code: string): Promise<MailResult> {
  const { transporter, smtp, missingVars } = getTransporter();
  if (!transporter) return { sent: false, configured: false, error: `Missing SMTP environment variables in backend runtime: ${missingVars.join(', ')}.` };
  try {
    const info = await transporter.sendMail({
      from: `"vexra.wtf" <${smtp.from}>`, replyTo: smtp.from, to: toEmail,
      subject: 'Your vexra.wtf verification code',
      text: `Hello ${username},\n\nYour verification code is ${code}. It expires in 10 minutes.\n\n— vexra.wtf`,
      html: `<div style="background:#080808;color:#fff;padding:36px;font-family:Arial,sans-serif"><div style="max-width:460px;margin:auto;background:#15100f;border:1px solid #57302e;border-radius:18px;padding:30px"><b style="font-size:20px">vexra.wtf</b><h1>Verify your email address</h1><p>Hi ${escapeHtml(username)}, enter this code to finish creating your account.</p><div style="background:#090707;border:1px solid #57302e;border-radius:12px;padding:20px;text-align:center;color:#ff4169;font-size:32px;font-weight:bold;letter-spacing:12px">${code}</div><p style="color:#aaa;margin-top:22px">This code expires in 10 minutes.</p></div></div>`
    });
    if (Array.isArray(info.rejected) && info.rejected.length && (!info.accepted || !info.accepted.length)) return { sent: false, configured: true, error: 'Verification email was rejected by the SMTP server.' };
    return { sent: true, configured: true, messageId: info.messageId };
  } catch (err) {
    const safe = sanitizeSmtpError(err, smtp);
    console.error('[mailer] Verification code delivery failed:', safe);
    return { sent: false, configured: true, error: safe.message, code: safe.code, responseCode: safe.responseCode };
  }
}

export async function sendPasswordResetEmail(
  toEmail: string,
  username: string,
  resetUrl: string
): Promise<MailResult> {
  const { transporter, smtp, missingVars } = getTransporter();
  if (!transporter) {
    const error = `Missing SMTP environment variables in backend runtime: ${missingVars.join(', ')}.`;
    console.warn(`[mailer] ${error}`);
    return { sent: false, configured: false, error };
  }

  const safeUser = escapeHtml(username);
  const safeUrl = escapeHtml(resetUrl);

  try {
    const info = await transporter.sendMail({
      from: `"vexra.wtf" <${smtp.from}>`,
      replyTo: smtp.from,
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

    if (Array.isArray(info.rejected) && info.rejected.length > 0 && (!info.accepted || info.accepted.length === 0)) {
      console.error('[mailer] Password reset email rejected by SMTP server');
      return {
        sent: false,
        configured: true,
        error: 'Password reset email was rejected by the SMTP server.',
      };
    }

    return { sent: true, configured: true, messageId: info.messageId };
  } catch (err) {
    const safe = sanitizeSmtpError(err, smtp);
    console.error('[mailer] Failed to send reset email:', {
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      code: safe.code,
      responseCode: safe.responseCode,
      command: safe.command,
      error: safe.message,
    });
    return {
      sent: false,
      configured: true,
      error: safe.message,
      code: safe.code,
      responseCode: safe.responseCode,
    };
  }
}
