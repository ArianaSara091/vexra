import path from 'path';
import dotenv from 'dotenv';

dotenv.config();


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

export const REQUIRED_ENV_VARS = [
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRICE_PREMIUM',
  'STRIPE_PRICE_IMAGE_HOST',
  'TOKEN_PACK_500_TOKENS',
  'TOKEN_PACK_500_PRICE_EUR',
  'TOKEN_PACK_1500_TOKENS',
  'TOKEN_PACK_1500_PRICE_EUR',
  'TOKEN_PACK_3500_TOKENS',
  'TOKEN_PACK_3500_PRICE_EUR',
  'TOKEN_PACK_8000_TOKENS',
  'TOKEN_PACK_8000_PRICE_EUR',
  'TOKEN_PACK_20000_TOKENS',
  'TOKEN_PACK_20000_PRICE_EUR',
  'DISCORD_URL',
  'FRONTEND_URL',
  'JWT_SECRET',
  'DB_PATH',
  'UPLOAD_DIR',
] as const;

export function validateEnvironment(): { valid: boolean; missing: string[] } {
  const missing: string[] = [];
  for (const key of REQUIRED_ENV_VARS) {
    const val = cleanEnv(process.env[key]);
    if (!val) {
      missing.push(key);
    }
  }
  if (!cleanEnv(process.env.OWNER_USER_ID) && !cleanEnv(process.env.OWNER_USER_IDS)) {
    missing.push('OWNER_USER_ID or OWNER_USER_IDS');
  }
  if (cleanEnv(process.env.JWT_SECRET).length < 32 && !missing.includes('JWT_SECRET')) {
    missing.push('JWT_SECRET (minimum 32 characters)');
  }
  return {
    valid: missing.length === 0,
    missing,
  };
}

function sanitizeDiscordUrl(raw: string | undefined): string {
  const cleaned = cleanEnv(raw);
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export const config = {
  port: Number(process.env.PORT || 3000),
  backendPort: Number(process.env.PORT || 8080),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: (cleanEnv(process.env.APP_URL) || cleanEnv(process.env.FRONTEND_URL) || 'http://localhost:3000').replace(
    /\/+$/,
    ''
  ),
  frontendUrl: cleanEnv(process.env.FRONTEND_URL).replace(/\/+$/, ''),
  dbPath: path.resolve(process.cwd(), cleanEnv(process.env.DB_PATH) || './data/vexra.db'),
  uploadDir: path.resolve(process.cwd(), cleanEnv(process.env.UPLOAD_DIR) || './uploads'),
  jwtSecret: cleanEnv(process.env.JWT_SECRET),
  get smtp(): SmtpRuntimeConfig {
    return getSmtpConfig();
  },
  ownerUserIds: Array.from(new Set([
    cleanEnv(process.env.OWNER_USER_ID),
    ...cleanEnv(process.env.OWNER_USER_IDS).split(','),
  ].map((id) => id.trim()).filter(Boolean))),
  ownerUserId: cleanEnv(process.env.OWNER_USER_ID) || cleanEnv(process.env.OWNER_USER_IDS).split(',').map((id) => id.trim()).filter(Boolean)[0] || '',
  adminEmails: (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  discordUrl: sanitizeDiscordUrl(process.env.DISCORD_URL),
  discordClientId: cleanEnv(process.env.DISCORD_CLIENT_ID),
  discordClientSecret: cleanEnv(process.env.DISCORD_CLIENT_SECRET),
  discordRedirectUri: cleanEnv(process.env.DISCORD_REDIRECT_URI) || `${(cleanEnv(process.env.APP_URL) || cleanEnv(process.env.FRONTEND_URL) || 'https://vexra.wtf').replace(/\/+$/, '')}/api/auth/discord/callback`,
  geminiApiKey: cleanEnv(process.env.GEMINI_API_KEY),
  paymentWebhookSecret: cleanEnv(process.env.PAYMENT_WEBHOOK_SECRET),
  stripeSecretKey: cleanEnv(process.env.STRIPE_SECRET_KEY),
  stripeWebhookSecret: cleanEnv(process.env.STRIPE_WEBHOOK_SECRET),
  stripePricePremium: cleanEnv(process.env.STRIPE_PRICE_PREMIUM),
  stripePriceImageHost: cleanEnv(process.env.STRIPE_PRICE_IMAGE_HOST),

  tokenPacks: [
    { id: 'tokens-500', tokens: Number(cleanEnv(process.env.TOKEN_PACK_500_TOKENS)), priceCents: Math.round(Number(cleanEnv(process.env.TOKEN_PACK_500_PRICE_EUR)) * 100), label: `${Number(cleanEnv(process.env.TOKEN_PACK_500_TOKENS)).toLocaleString('en-US')} Tokens` },
    { id: 'tokens-1500', tokens: Number(cleanEnv(process.env.TOKEN_PACK_1500_TOKENS)), priceCents: Math.round(Number(cleanEnv(process.env.TOKEN_PACK_1500_PRICE_EUR)) * 100), label: `${Number(cleanEnv(process.env.TOKEN_PACK_1500_TOKENS)).toLocaleString('en-US')} Tokens` },
    { id: 'tokens-3500', tokens: Number(cleanEnv(process.env.TOKEN_PACK_3500_TOKENS)), priceCents: Math.round(Number(cleanEnv(process.env.TOKEN_PACK_3500_PRICE_EUR)) * 100), label: `${Number(cleanEnv(process.env.TOKEN_PACK_3500_TOKENS)).toLocaleString('en-US')} Tokens` },
    { id: 'tokens-8000', tokens: Number(cleanEnv(process.env.TOKEN_PACK_8000_TOKENS)), priceCents: Math.round(Number(cleanEnv(process.env.TOKEN_PACK_8000_PRICE_EUR)) * 100), label: `${Number(cleanEnv(process.env.TOKEN_PACK_8000_TOKENS)).toLocaleString('en-US')} Tokens` },
    { id: 'tokens-20000', tokens: Number(cleanEnv(process.env.TOKEN_PACK_20000_TOKENS)), priceCents: Math.round(Number(cleanEnv(process.env.TOKEN_PACK_20000_PRICE_EUR)) * 100), label: `${Number(cleanEnv(process.env.TOKEN_PACK_20000_TOKENS)).toLocaleString('en-US')} Tokens` },
  ],
  allowedOrigins: Array.from(
    new Set(
      [
        cleanEnv(process.env.APP_URL),
        cleanEnv(process.env.FRONTEND_URL),
        'https://vexra.wtf',
        'https://www.vexra.wtf',
        'http://localhost:3000',
        'http://localhost:5173',
        'http://127.0.0.1:3000',
        'capacitor://localhost',
        'http://localhost',
        'https://localhost',
      ]
        .filter((v): v is string => Boolean(v))
        .map((v) => v.replace(/\/+$/, ''))
    )
  ),
};
