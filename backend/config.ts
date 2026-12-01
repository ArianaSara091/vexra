import crypto from 'crypto';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const fallbackJwtSecret = crypto.randomBytes(32).toString('hex');

export interface SmtpRuntimeConfig {
  host: string;
  port: number;
  secure: boolean;
  requireTls: boolean;
  user: string;
  pass: string;
  from: string;
}

function cleanEnv(val: string | undefined): string {
  const trimmed = (val || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function getSmtpConfig(): SmtpRuntimeConfig {
  const host = cleanEnv(process.env.SMTP_HOST) || 'smtp-relay.brevo.com';
  const rawPort = Number(cleanEnv(process.env.SMTP_PORT) || 587);
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 587;
  const rawSecure = cleanEnv(process.env.SMTP_SECURE).toLowerCase();

  // Port 587 uses STARTTLS (secure: false, requireTLS: true).
  // Port 465 uses implicit TLS (secure: true).
  const secure =
    port === 587
      ? false
      : rawSecure
      ? rawSecure === 'true' || rawSecure === '1'
      : port === 465;

  const user = cleanEnv(process.env.SMTP_USER);
  const pass = (process.env.SMTP_PASS || '').trim();
  const from = cleanEnv(process.env.SMTP_FROM) || 'noreply@vexra.wtf';

  return {
    host,
    port,
    secure,
    requireTls: !secure,
    user,
    pass,
    from,
  };
}

export const config = {
  port: Number(process.env.PORT || 3000),
  backendPort: Number(process.env.PORT || 8080),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: (process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  frontendUrl: (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, ''),
  dbPath: path.resolve(process.cwd(), process.env.DB_PATH || './data/vexra.db'),
  uploadDir: path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads'),
  jwtSecret:
    process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
      ? process.env.JWT_SECRET.trim()
      : fallbackJwtSecret,
  get smtp(): SmtpRuntimeConfig {
    return getSmtpConfig();
  },
  adminEmails: (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  discordInviteUrl: cleanEnv(process.env.DISCORD_INVITE_URL) || 'https://discord.gg/vexra',
  paymentWebhookSecret: cleanEnv(process.env.PAYMENT_WEBHOOK_SECRET),
  allowedOrigins: Array.from(
    new Set(
      [
        process.env.APP_URL,
        process.env.FRONTEND_URL,
        'https://vexra.wtf',
        'https://www.vexra.wtf',
        'http://localhost:3000',
        'http://localhost:5173',
        'http://127.0.0.1:3000',
      ]
        .filter((v): v is string => Boolean(v && v.trim()))
        .map((v) => v.replace(/\/+$/, ''))
    )
  ),
};
