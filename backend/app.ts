import crypto from 'crypto';
import fs from 'fs';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import path from 'path';
import Stripe from 'stripe';
import { config } from './config';
import { BadgeRequestRow, BadgeRow, CustomButtonRow, db, ProfileRow, SocialLinkRow, UserRow } from './db';
import { getSmtpStatus, sendPasswordResetEmail, sendVerificationEmail, verifySmtpConnection } from './mailer';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  sanitizeUrl,
  signSessionJwt,
  validateAndSanitizeSvg,
  validateBadgeId,
  validateEmail,
  validateUsername,
  verifyPassword,
  verifySessionJwt,
} from './security';
import {
  createUploadMiddleware,
  deleteUploadedFileByUrl,
  isValidCategory,
  resolveSafeUploadPath,
} from './storage';

const ALLOWED_FONTS = new Set([
  'Outfit',
  'Plus Jakarta Sans',
  'Syne',
  'JetBrains Mono',
  'Cormorant Garamond',
  'Oswald',
  'Space Mono',
]);

const ALLOWED_EFFECTS = new Set(['none', 'snow', 'rain', 'starfield', 'embers', 'scanlines']);
const ALLOWED_CURSORS = new Set(['default', 'ring', 'dot', 'crosshair', 'spark', 'custom']);
const ALLOWED_PLATFORMS = new Set([
  'discord',
  'x',
  'github',
  'instagram',
  'youtube',
  'tiktok',
  'twitch',
  'spotify',
  'steam',
  'telegram',
  'soundcloud',
  'linkedin',
  'email',
  'website',
]);

interface AuthedRequest extends Request {
  authUser?: {
    id: string;
    username: string;
    email: string;
    emailVerified: boolean;
    isAdmin: boolean;
    sessionId: string;
    authSource: 'bearer' | 'cookie';
  };
}

function isUserAdmin(row: { email: string; is_admin?: number }): boolean {
  return Boolean(row.is_admin) || config.adminEmails.includes(row.email.toLowerCase());
}

const ALLOWED_BADGE_CATEGORIES = new Set([
  'general',
  'staff',
  'community',
  'verified',
  'event',
  'supporter',
  'creator',
  'achievement',
]);

const ALLOWED_AWARD_RULES = new Set([
  'manual',
  'staff_role',
  'helper_eligibility',
  'premium_purchase',
  'verified_approval',
  'donor_threshold',
  'gift_confirmation',
  'image_host_purchase',
]);

const svgUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 128 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (ext !== '.svg' && mime !== 'image/svg+xml') {
      cb(new Error('Only .svg files are allowed.'));
      return;
    }
    cb(null, true);
  },
}).single('file');

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function setSessionCookie(res: Response, req: Request, token: string): void {
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  const parts = [
    `vexra_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24 * 7}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response, req: Request): void {
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  const parts = ['vexra_session=', 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function extractAuth(req: Request): { token: string; source: 'bearer' | 'cookie' } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, source: 'bearer' };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.vexra_session) {
    return { token: cookies.vexra_session, source: 'cookie' };
  }
  return null;
}

function verifyCsrfForCookie(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
      if (config.allowedOrigins.includes(origin.replace(/\/+$/, ''))) return true;
    } catch {
      return false;
    }
  }
  if (req.get('x-requested-with') === 'vexra-client') {
    return true;
  }
  return false;
}

function resolveOptionalUser(req: AuthedRequest): AuthedRequest['authUser'] | undefined {
  const extracted = extractAuth(req);
  if (!extracted) return undefined;
  const payload = verifySessionJwt(extracted.token);
  if (!payload) return undefined;

  const tokenHash = hashOpaqueToken(extracted.token);
  const row = db
    .prepare(
      `SELECT s.id AS session_id, s.expires_at, u.id, u.username, u.email, u.email_verified, u.is_admin
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.token_hash = ?`
    )
    .get(payload.sid, tokenHash) as
    | {
        session_id: string;
        expires_at: string;
        id: string;
        username: string;
        email: string;
        email_verified: number;
        is_admin: number;
      }
    | undefined;

  if (!row) return undefined;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
    return undefined;
  }

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    emailVerified: Boolean(row.email_verified),
    isAdmin: isUserAdmin(row),
    sessionId: row.session_id,
    authSource: extracted.source,
  };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = resolveOptionalUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (user.authSource === 'cookie' && !verifyCsrfForCookie(req)) {
    res.status(403).json({ error: 'Origin verification failed.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.authUser?.isAdmin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
}

function getRequestOrigin(req: Request): string {
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  const host = req.get('x-forwarded-host') || req.get('host');
  if (host) return `${proto}://${host}`;
  return config.appUrl;
}

function getFrontendBaseUrl(req: Request): string {
  const reqOrigin = req.get('origin')?.replace(/\/+$/, '');
  if (reqOrigin) {
    if (config.allowedOrigins.includes(reqOrigin) || /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(reqOrigin)) {
      return reqOrigin;
    }
  }
  if (config.frontendUrl) {
    return config.frontendUrl;
  }
  return getRequestOrigin(req);
}

function detectDeviceType(ua: string | undefined): 'desktop' | 'mobile' | 'tablet' {
  if (!ua) return 'desktop';
  const lower = ua.toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(lower)) return 'tablet';
  if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile/.test(lower)) return 'mobile';
  return 'desktop';
}

function normalizeReferrer(rawRef: unknown): string {
  if (typeof rawRef !== 'string' || !rawRef.trim()) return 'Direct';
  try {
    const parsed = new URL(rawRef);
    return parsed.hostname.replace(/^www\./, '') || 'Direct';
  } catch {
    return 'Direct';
  }
}

function serializeProfile(user: Pick<UserRow, 'username' | 'email_verified' | 'created_at'>, profile: ProfileRow) {
  return {
    username: user.username,
    emailVerified: Boolean(user.email_verified),
    createdAt: user.created_at,
    displayName: profile.display_name,
    bio: profile.bio,
    avatarUrl: profile.avatar_url,
    backgroundUrl: profile.background_url,
    backgroundType: profile.background_type,
    backgroundBlur: profile.background_blur,
    backgroundOpacity: profile.background_opacity,
    musicUrl: profile.music_url,
    musicTitle: profile.music_title,
    musicArtist: profile.music_artist,
    musicCoverUrl: profile.music_cover_url,
    musicAutoplay: Boolean(profile.music_autoplay),
    musicVisible: Boolean(profile.music_visible),
    cursorPreset: profile.cursor_preset,
    cursorUrl: profile.cursor_url,
    cursorTrail: Boolean(profile.cursor_trail),
    fontFamily: profile.font_family,
    accentColor: profile.accent_color,
    cardOpacity: profile.card_opacity,
    cardBlur: profile.card_blur,
    cardRadius: profile.card_radius,
    cardBorderGlow: Boolean(profile.card_border_glow),
    layoutAlign: profile.layout_align,
    profileEffect: profile.profile_effect,
    clickToEnter: Boolean(profile.click_to_enter),
    enterText: profile.enter_text,
    showViews: Boolean(profile.show_views),
    isPublished: Boolean(profile.is_published),
    viewsCount: profile.views_count,
    updatedAt: profile.updated_at,
  };
}

function serializeSocialLink(row: SocialLinkRow) {
  return {
    id: row.id,
    platform: row.platform,
    url: row.url,
    label: row.label,
    sortOrder: row.sort_order,
    enabled: Boolean(row.enabled),
    clicksCount: row.clicks_count,
  };
}

function serializeCustomButton(row: CustomButtonRow) {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    url: row.url,
    icon: row.icon,
    style: row.style,
    sortOrder: row.sort_order,
    enabled: Boolean(row.enabled),
    clicksCount: row.clicks_count,
  };
}

function serializeBadge(row: BadgeRow & { awarded_count?: number }) {
  const effectiveActionUrl =
    row.award_rule === 'helper_eligibility' ? config.discordUrl : row.action_url || '';
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    requirement: row.requirement || '',
    actionLabel: row.action_label || '',
    actionUrl: effectiveActionUrl,
    awardRule: row.award_rule || 'manual',
    awardText: row.award_text || '',
    svgIcon: row.svg_icon,
    category: row.category,
    color: row.color,
    sortOrder: row.sort_order ?? 100,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(typeof row.awarded_count === 'number' ? { awardedCount: row.awarded_count } : {}),
  };
}

function getAwardedBadgesForUser(userId: string) {
  const rows = db
    .prepare(
      `SELECT b.id, b.name, b.description, b.requirement, b.action_label, b.action_url,
              b.award_rule, b.award_text, b.svg_icon, b.category, b.color, b.sort_order,
              b.created_at, b.updated_at, ub.awarded_at
       FROM user_badges ub
       JOIN badges b ON b.id = ub.badge_id
       WHERE ub.user_id = ?
       ORDER BY b.sort_order ASC, ub.awarded_at DESC, b.name ASC`
    )
    .all(userId) as Array<BadgeRow & { awarded_at: string }>;

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    requirement: row.requirement || '',
    actionLabel: row.action_label || '',
    actionUrl: row.action_url || '',
    awardRule: row.award_rule || 'manual',
    awardText: row.award_text || '',
    svgIcon: row.svg_icon,
    category: row.category,
    color: row.color,
    createdAt: row.created_at,
    awardedAt: row.awarded_at,
  }));
}

interface UserEntitlements {
  staffRole: boolean;
  helperEligible: boolean;
  hasPremium: boolean;
  creatorVerified: boolean;
  donatedEur: number;
  giftedCount: number;
  hasImageHost: boolean;
}

function serializeEntitlements(row: Partial<UserRow>): UserEntitlements {
  return {
    staffRole: Boolean(row.staff_role),
    helperEligible: Boolean(row.helper_eligible),
    hasPremium: Boolean(row.has_premium),
    creatorVerified: Boolean(row.creator_verified),
    donatedEur: Number(row.donated_eur || 0),
    giftedCount: Number(row.gifted_count || 0),
    hasImageHost: Boolean(row.has_image_host),
  };
}

function doesUserQualifyForRule(rule: string, ent: UserEntitlements): boolean {
  switch (rule) {
    case 'staff_role':
      return ent.staffRole;
    case 'helper_eligibility':
      return ent.helperEligible;
    case 'premium_purchase':
      return ent.hasPremium;
    case 'verified_approval':
      return ent.creatorVerified;
    case 'donor_threshold':
      return ent.donatedEur >= 10;
    case 'gift_confirmation':
      return ent.giftedCount >= 1;
    case 'image_host_purchase':
      return ent.hasImageHost;
    default:
      return false;
  }
}

function syncAutomaticBadgesForUser(userId: string, awardedBy = 'system'): string[] {
  const userRow = db
    .prepare(
      `SELECT id, staff_role, helper_eligible, has_premium, creator_verified, donated_eur, gifted_count, has_image_host
       FROM users WHERE id = ?`
    )
    .get(userId) as Partial<UserRow> | undefined;
  if (!userRow) return [];

  const ent = serializeEntitlements(userRow);
  const badges = db.prepare('SELECT id, award_rule FROM badges').all() as Array<{
    id: string;
    award_rule: string;
  }>;

  const now = new Date().toISOString();
  const newlyAwarded: string[] = [];

  for (const badge of badges) {
    if (!doesUserQualifyForRule(badge.award_rule, ent)) continue;
    const res = db
      .prepare(
        `INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, awarded_by, awarded_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(crypto.randomUUID(), userId, badge.id, awardedBy, now);
    if (res.changes > 0) {
      newlyAwarded.push(badge.id);
    }
  }

  return newlyAwarded;
}

type StripePaidProduct = 'premium' | 'image-host';
type NormalizedStripeProduct = StripePaidProduct | 'verified' | 'donor' | 'gifter';

function getStripeClient(): Stripe | null {
  if (!config.stripeSecretKey) return null;
  return new Stripe(config.stripeSecretKey);
}

function normalizePaidStripeProduct(raw: unknown): StripePaidProduct | null {
  if (typeof raw !== 'string') return null;
  const val = raw.trim().toLowerCase();
  if (val === 'premium') return 'premium';
  if (val === 'image-host') return 'image-host';
  return null;
}

function resolveTrustedStripeUser(session: Stripe.Checkout.Session): UserRow | undefined {
  const metaUserId =
    typeof session.metadata?.vexraUserId === 'string' && session.metadata.vexraUserId.trim()
      ? session.metadata.vexraUserId.trim()
      : typeof session.metadata?.userId === 'string' && session.metadata.userId.trim()
        ? session.metadata.userId.trim()
        : typeof session.client_reference_id === 'string' && session.client_reference_id.trim()
          ? session.client_reference_id.trim()
          : '';

  if (!metaUserId) return undefined;
  return db.prepare('SELECT * FROM users WHERE id = ?').get(metaUserId) as UserRow | undefined;
}

function resolveTrustedStripeProduct(session: Stripe.Checkout.Session): StripePaidProduct | null {
  return (
    normalizePaidStripeProduct(session.metadata?.product) ||
    normalizePaidStripeProduct(session.metadata?.badgeId)
  );
}

function getStripePaymentIntentId(session: Stripe.Checkout.Session): string {
  if (typeof session.payment_intent === 'string') return session.payment_intent;
  if (session.payment_intent && typeof session.payment_intent === 'object') {
    return session.payment_intent.id || '';
  }
  return '';
}

function recordStripeWebhookEvent(params: {
  eventId: string;
  eventType: string;
  sessionId?: string;
  paymentIntentId?: string;
  userId?: string;
  product?: string;
  paymentStatus?: string;
  fulfillmentStatus: string;
  amountTotal?: number;
  currency?: string;
  now: string;
}): void {
  db.prepare(
    `INSERT OR IGNORE INTO stripe_webhook_events
     (event_id, event_type, checkout_session_id, payment_intent_id, user_id, product, payment_status, fulfillment_status, amount_total, currency, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.eventId,
    params.eventType,
    params.sessionId || '',
    params.paymentIntentId || '',
    params.userId || '',
    params.product || '',
    params.paymentStatus || '',
    params.fulfillmentStatus,
    Number(params.amountTotal || 0),
    params.currency || '',
    params.now
  );
}

function fulfillConfirmedStripeSession(params: {
  eventId: string;
  eventType: string;
  session: Stripe.Checkout.Session;
  user: UserRow;
  product: StripePaidProduct;
}): {
  duplicate: boolean;
  fulfilled: boolean;
  userId: string;
  product: StripePaidProduct;
  awardedBadges: string[];
} {
  const { eventId, eventType, session, user, product } = params;
  const now = new Date().toISOString();
  const paymentIntentId = getStripePaymentIntentId(session);
  const amountTotal = Number(session.amount_total || 0);
  const currency = String(session.currency || '').toLowerCase();
  const paymentStatus = String(session.payment_status || '');

  return db.transaction(() => {
    const existingEvent = db
      .prepare('SELECT event_id FROM stripe_webhook_events WHERE event_id = ?')
      .get(eventId);
    if (existingEvent) {
      return {
        duplicate: true,
        fulfilled: false,
        userId: user.id,
        product,
        awardedBadges: [],
      };
    }

    const existingFulfillment = db
      .prepare('SELECT checkout_session_id FROM stripe_fulfillments WHERE checkout_session_id = ?')
      .get(session.id);
    if (existingFulfillment) {
      recordStripeWebhookEvent({
        eventId,
        eventType,
        sessionId: session.id,
        paymentIntentId,
        userId: user.id,
        product,
        paymentStatus,
        fulfillmentStatus: 'duplicate_session',
        amountTotal,
        currency,
        now,
      });
      return {
        duplicate: true,
        fulfilled: false,
        userId: user.id,
        product,
        awardedBadges: [],
      };
    }

    // Reserve unique fulfillment lock on checkout_session_id before granting entitlements
    db.prepare(
      `INSERT INTO stripe_fulfillments
       (checkout_session_id, payment_intent_id, user_id, product, amount_total, currency, status, awarded_badges_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'fulfilled', '[]', ?)`
    ).run(session.id, paymentIntentId, user.id, product, amountTotal, currency, now);

    if (product === 'premium') {
      db.prepare('UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?').run(now, user.id);
    } else if (product === 'image-host') {
      db.prepare('UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?').run(now, user.id);
    }

    const awardedBadges = syncAutomaticBadgesForUser(user.id, 'stripe_webhook');

    // Confirm linked badge request if present
    const requestId = typeof session.metadata?.requestId === 'string' ? session.metadata.requestId.trim() : '';
    if (requestId) {
      db.prepare(
        "UPDATE badge_requests SET status = 'confirmed', stripe_session_id = ?, reviewed_by = 'stripe_webhook', reviewed_at = ?, updated_at = ? WHERE id = ?"
      ).run(session.id, now, now, requestId);
    } else {
      db.prepare(
        "UPDATE badge_requests SET status = 'confirmed', reviewed_by = 'stripe_webhook', reviewed_at = ?, updated_at = ? WHERE stripe_session_id = ? AND status = 'pending'"
      ).run(now, now, session.id);
    }

    db.prepare('UPDATE stripe_fulfillments SET awarded_badges_json = ? WHERE checkout_session_id = ?').run(
      JSON.stringify(awardedBadges),
      session.id
    );

    recordStripeWebhookEvent({
      eventId,
      eventType,
      sessionId: session.id,
      paymentIntentId,
      userId: user.id,
      product,
      paymentStatus,
      fulfillmentStatus: 'fulfilled',
      amountTotal,
      currency,
      now,
    });

    return {
      duplicate: false,
      fulfilled: true,
      userId: user.id,
      product,
      awardedBadges,
    };
  })();
}

function resolveFrontendDistDir(): string | null {
  const baseDir = typeof __dirname !== 'undefined' ? __dirname : process.cwd();
  const candidates = [
    process.env.FRONTEND_DIST_DIR ? path.resolve(process.cwd(), process.env.FRONTEND_DIST_DIR) : null,
    path.resolve(process.cwd(), 'dist'),
    path.resolve(baseDir, '../dist'),
    path.resolve(baseDir, 'dist'),
    path.resolve(process.cwd(), '../dist'),
  ].filter((dir): dir is string => Boolean(dir));

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

export function createBackendApp(options?: { serveFrontend?: boolean }): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, '');
        if (config.allowedOrigins.includes(normalized) || normalized.endsWith('.run.app')) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS origin not allowed'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    })
  );

  // Stripe Webhook MUST receive the raw unparsed request Buffer before express.json()
  app.post('/api/webhooks/stripe', express.raw({ type: 'application/json', limit: '2mb' }), (req, res) => {
    const missingConfig: string[] = [];
    if (!config.stripeSecretKey) missingConfig.push('STRIPE_SECRET_KEY');
    if (!config.stripeWebhookSecret) missingConfig.push('STRIPE_WEBHOOK_SECRET');
    if (missingConfig.length > 0) {
      res.status(503).json({
        error: `Missing required Stripe webhook configuration: ${missingConfig.join(', ')}`,
      });
      return;
    }

    const stripe = getStripeClient()!;
    const signature = req.get('stripe-signature');
    if (!signature || !Buffer.isBuffer(req.body)) {
      res.status(400).json({ error: 'Missing Stripe signature or raw request body.' });
      return;
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(req.body, signature, config.stripeWebhookSecret);
    } catch {
      res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
      return;
    }

    const existingEvent = db
      .prepare('SELECT event_id, fulfillment_status FROM stripe_webhook_events WHERE event_id = ?')
      .get(event.id) as { event_id: string; fulfillment_status: string } | undefined;
    if (existingEvent) {
      res.json({ received: true, duplicate: true, fulfilled: false, status: existingEvent.fulfillment_status });
      return;
    }

    const now = new Date().toISOString();

    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object as Stripe.Checkout.Session;
      const user = resolveTrustedStripeUser(session);
      if (!user) {
        res.status(400).json({ error: 'Invalid or missing user metadata.' });
        return;
      }

      const product = resolveTrustedStripeProduct(session);
      if (!product) {
        res.status(400).json({ error: 'Unsupported or missing product metadata.' });
        return;
      }

      // For checkout.session.completed, confirm payment_status === 'paid' before granting entitlement
      if (event.type === 'checkout.session.completed' && session.payment_status !== 'paid') {
        recordStripeWebhookEvent({
          eventId: event.id,
          eventType: event.type,
          sessionId: session.id,
          paymentIntentId: getStripePaymentIntentId(session),
          userId: user.id,
          product,
          paymentStatus: String(session.payment_status || 'unpaid'),
          fulfillmentStatus: 'awaiting_async_payment',
          amountTotal: Number(session.amount_total || 0),
          currency: String(session.currency || ''),
          now,
        });
        res.json({ received: true, fulfilled: false, status: 'awaiting_payment' });
        return;
      }

      const result = fulfillConfirmedStripeSession({
        eventId: event.id,
        eventType: event.type,
        session,
        user,
        product,
      });

      res.json({
        received: true,
        duplicate: result.duplicate,
        fulfilled: result.fulfilled,
        product: result.product,
        awardedBadges: result.awardedBadges,
      });
      return;
    }

    if (event.type === 'checkout.session.async_payment_failed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const user = resolveTrustedStripeUser(session);
      const product = resolveTrustedStripeProduct(session);
      const requestId = typeof session.metadata?.requestId === 'string' ? session.metadata.requestId.trim() : '';

      db.transaction(() => {
        const dup = db.prepare('SELECT event_id FROM stripe_webhook_events WHERE event_id = ?').get(event.id);
        if (dup) return;

        recordStripeWebhookEvent({
          eventId: event.id,
          eventType: event.type,
          sessionId: session.id,
          paymentIntentId: getStripePaymentIntentId(session),
          userId: user?.id || '',
          product: product || '',
          paymentStatus: String(session.payment_status || 'unpaid'),
          fulfillmentStatus: 'payment_failed',
          amountTotal: Number(session.amount_total || 0),
          currency: String(session.currency || ''),
          now,
        });

        if (requestId) {
          db.prepare(
            "UPDATE badge_requests SET status = 'rejected', stripe_session_id = ?, reviewed_by = 'stripe_webhook', reviewed_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'"
          ).run(session.id, now, now, requestId);
        } else if (session.id) {
          db.prepare(
            "UPDATE badge_requests SET status = 'rejected', reviewed_by = 'stripe_webhook', reviewed_at = ?, updated_at = ? WHERE stripe_session_id = ? AND status = 'pending'"
          ).run(now, now, session.id);
        }
      })();

      res.json({ received: true, fulfilled: false, status: 'payment_failed' });
      return;
    }

    recordStripeWebhookEvent({
      eventId: event.id,
      eventType: event.type,
      fulfillmentStatus: 'ignored',
      now,
    });
    res.json({ received: true, ignored: true });
  });

  app.use(express.json({ limit: '1mb' }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again shortly.' },
  });

  const checkoutLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many checkout requests. Please wait a few minutes.' },
  });

  const uploadLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 50,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Upload rate limit exceeded. Please wait a few minutes.' },
  });

  const publicEventLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Serve uploaded media safely with path confinement
  app.get('/uploads/:category/:filename', (req, res) => {
    const { category, filename } = req.params;
    if (!isValidCategory(category) || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Invalid media path.' });
      return;
    }
    const safePath = resolveSafeUploadPath(path.join(category, filename));
    if (!safePath) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(safePath, (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: 'Media not found.' });
      }
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'vexra.wtf-api',
      timestamp: new Date().toISOString(),
    });
  });

  // Safe SMTP configuration presence check (never returns credentials)
  app.get('/api/auth/smtp-status', (_req, res) => {
    res.json(getSmtpStatus());
  });

  // Authenticated live SMTP connection check (runs STARTTLS/auth handshake without exposing secrets)
  app.get('/api/dashboard/smtp-diagnostic', authLimiter, requireAuth, async (_req, res) => {
    const result = await verifySmtpConnection();
    res.json(result);
  });

  // Check username availability
  app.get('/api/auth/check-username/:username', (req, res) => {
    const check = validateUsername(req.params.username);
    if (!check.valid) {
      res.json({ available: false, normalized: check.normalized, error: check.error });
      return;
    }
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(check.normalized);
    res.json({
      available: !existing,
      normalized: check.normalized,
      error: existing ? 'Username is already taken.' : undefined,
    });
  });

  // Register
  app.post('/api/auth/register', authLimiter, async (req, res) => {
    try {
      const { username, email, password, displayName } = req.body ?? {};
      const userCheck = validateUsername(username);
      if (!userCheck.valid) {
        res.status(400).json({ error: userCheck.error });
        return;
      }
      const emailCheck = validateEmail(email);
      if (!emailCheck.valid) {
        res.status(400).json({ error: emailCheck.error });
        return;
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
        return;
      }

      const existingUser = db
        .prepare('SELECT username, email FROM users WHERE username = ? OR email = ?')
        .get(userCheck.normalized, emailCheck.normalized) as { username: string; email: string } | undefined;

      if (existingUser) {
        if (existingUser.username.toLowerCase() === userCheck.normalized) {
          res.status(409).json({ error: 'This username is already claimed.' });
          return;
        }
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const passwordHash = await hashPassword(password);
      const userId = crypto.randomUUID();
      const sessionId = crypto.randomUUID();
      const now = new Date().toISOString();
      const sessionExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const rawVerifyToken = generateOpaqueToken();
      const verifyTokenHash = hashOpaqueToken(rawVerifyToken);
      const verifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      const token = signSessionJwt(userId, sessionId, userCheck.normalized);
      const sessionTokenHash = hashOpaqueToken(token);
      const cleanDisplayName =
        typeof displayName === 'string' && displayName.trim()
          ? displayName.trim().slice(0, 48)
          : userCheck.normalized;

      const createAccountTx = db.transaction(() => {
        db.prepare(
          `INSERT INTO users (id, username, email, password_hash, email_verified, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, ?, ?)`
        ).run(userId, userCheck.normalized, emailCheck.normalized, passwordHash, now, now);

        db.prepare(
          `INSERT INTO profiles (user_id, display_name, bio, updated_at)
           VALUES (?, ?, ?, ?)`
        ).run(userId, cleanDisplayName, 'Minimalist digital space on vexra.wtf', now);

        db.prepare(
          `INSERT INTO email_tokens (id, user_id, token_hash, type, expires_at, created_at)
           VALUES (?, ?, ?, 'verify', ?, ?)`
        ).run(crypto.randomUUID(), userId, verifyTokenHash, verifyExpires, now);

        db.prepare(
          `INSERT INTO sessions (id, user_id, token_hash, user_agent, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(sessionId, userId, sessionTokenHash, String(req.get('user-agent') || '').slice(0, 200), sessionExpires, now);
      });

      createAccountTx();

      const baseUrl = getFrontendBaseUrl(req);
      const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
      const mailResult = await sendVerificationEmail(emailCheck.normalized, userCheck.normalized, verifyUrl);

      const isAdminEmail = config.adminEmails.includes(emailCheck.normalized);

      setSessionCookie(res, req, token);
      res.status(201).json({
        token,
        user: {
          id: userId,
          username: userCheck.normalized,
          email: emailCheck.normalized,
          emailVerified: false,
          isAdmin: isAdminEmail,
          createdAt: now,
        },
        emailSent: mailResult.sent,
        smtpConfigured: mailResult.configured,
        emailError: mailResult.sent ? undefined : mailResult.error,
        code: mailResult.code,
        responseCode: mailResult.responseCode,
        message: mailResult.sent
          ? `Verification email sent to ${emailCheck.normalized} from noreply@vexra.wtf.`
          : mailResult.error || 'Account created, but verification email could not be delivered.',
      });
    } catch (err) {
      console.error('[auth/register]', err);
      res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  // Login
  app.post('/api/auth/login', authLimiter, async (req, res) => {
    try {
      const { identifier, password } = req.body ?? {};
      if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier.trim() || !password) {
        res.status(400).json({ error: 'Username or email and password are required.' });
        return;
      }

      const normalized = identifier.trim().toLowerCase();
      const user = db
        .prepare('SELECT * FROM users WHERE username = ? OR email = ?')
        .get(normalized, normalized) as UserRow | undefined;

      if (!user) {
        res.status(401).json({ error: 'Invalid credentials.' });
        return;
      }

      const valid = await verifyPassword(password, user.password_hash);
      if (!valid) {
        res.status(401).json({ error: 'Invalid credentials.' });
        return;
      }

      const sessionId = crypto.randomUUID();
      const token = signSessionJwt(user.id, sessionId, user.username);
      const tokenHash = hashOpaqueToken(token);
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      db.prepare(
        `INSERT INTO sessions (id, user_id, token_hash, user_agent, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(sessionId, user.id, tokenHash, String(req.get('user-agent') || '').slice(0, 200), expiresAt, now);

      setSessionCookie(res, req, token);
      res.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          emailVerified: Boolean(user.email_verified),
          isAdmin: isUserAdmin(user),
          createdAt: user.created_at,
        },
      });
    } catch (err) {
      console.error('[auth/login]', err);
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  // Current user
  app.get('/api/auth/me', (req: AuthedRequest, res) => {
    const user = resolveOptionalUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    const row = db
      .prepare('SELECT id, username, email, email_verified, is_admin, created_at FROM users WHERE id = ?')
      .get(user.id) as Pick<UserRow, 'id' | 'username' | 'email' | 'email_verified' | 'is_admin' | 'created_at'> | undefined;

    if (!row) {
      res.status(401).json({ error: 'Session invalid.' });
      return;
    }

    res.json({
      user: {
        id: row.id,
        username: row.username,
        email: row.email,
        emailVerified: Boolean(row.email_verified),
        isAdmin: isUserAdmin(row),
        createdAt: row.created_at,
      },
    });
  });

  // Logout
  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    const user = resolveOptionalUser(req);
    if (user) {
      db.prepare('DELETE FROM sessions WHERE id = ?').run(user.sessionId);
    }
    clearSessionCookie(res, req);
    res.json({ success: true });
  });

  // Resend email verification
  app.post('/api/auth/resend-verification', authLimiter, requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.emailVerified) {
      res.json({
        success: true,
        alreadyVerified: true,
        emailSent: false,
        smtpConfigured: getSmtpStatus().configured,
        message: 'Email address is already verified.',
      });
      return;
    }

    const rawToken = generateOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    db.prepare(`DELETE FROM email_tokens WHERE user_id = ? AND type = 'verify' AND used_at IS NULL`).run(user.id);
    db.prepare(
      `INSERT INTO email_tokens (id, user_id, token_hash, type, expires_at, created_at)
       VALUES (?, ?, ?, 'verify', ?, ?)`
    ).run(crypto.randomUUID(), user.id, tokenHash, expiresAt, now);

    const baseUrl = getFrontendBaseUrl(req);
    const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
    const mailResult = await sendVerificationEmail(user.email, user.username, verifyUrl);

    if (!mailResult.configured) {
      res.status(503).json({
        success: false,
        emailSent: false,
        smtpConfigured: false,
        error: mailResult.error || 'SMTP credentials are not configured in the backend runtime.',
        message: mailResult.error || 'SMTP credentials are not configured in the backend runtime.',
      });
      return;
    }

    if (!mailResult.sent) {
      res.status(502).json({
        success: false,
        emailSent: false,
        smtpConfigured: true,
        error: mailResult.error || 'Failed to deliver verification email.',
        code: mailResult.code,
        responseCode: mailResult.responseCode,
        message: mailResult.error || 'Failed to deliver verification email.',
      });
      return;
    }

    res.json({
      success: true,
      emailSent: true,
      smtpConfigured: true,
      message: `Verification email sent to ${user.email} from noreply@vexra.wtf.`,
    });
  });

  // Verify email token
  app.post('/api/auth/verify-email', authLimiter, (req, res) => {
    const { token } = req.body ?? {};
    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({ error: 'Verification token is required.' });
      return;
    }
    const tokenHash = hashOpaqueToken(token.trim());
    const row = db
      .prepare(
        `SELECT id, user_id, expires_at, used_at FROM email_tokens
         WHERE token_hash = ? AND type = 'verify'`
      )
      .get(tokenHash) as { id: string; user_id: string; expires_at: string; used_at: string | null } | undefined;

    if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Verification link is invalid or has expired.' });
      return;
    }

    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare('UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?').run(now, row.user_id);
      db.prepare('UPDATE email_tokens SET used_at = ? WHERE id = ?').run(now, row.id);
    })();

    res.json({ success: true, message: 'Email verified successfully.' });
  });

  // Forgot password
  app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
    const emailCheck = validateEmail(req.body?.email);
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }

    const smtpStatus = getSmtpStatus();
    if (!smtpStatus.configured) {
      res.status(503).json({
        success: false,
        emailSent: false,
        smtpConfigured: false,
        error: `Email delivery unavailable: missing ${smtpStatus.missingVars.join(', ')} in the backend runtime.`,
      });
      return;
    }

    const user = db
      .prepare('SELECT id, username, email FROM users WHERE email = ?')
      .get(emailCheck.normalized) as { id: string; username: string; email: string } | undefined;

    if (user) {
      const rawToken = generateOpaqueToken();
      const tokenHash = hashOpaqueToken(rawToken);
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

      db.prepare(`DELETE FROM email_tokens WHERE user_id = ? AND type = 'reset' AND used_at IS NULL`).run(user.id);
      db.prepare(
        `INSERT INTO email_tokens (id, user_id, token_hash, type, expires_at, created_at)
         VALUES (?, ?, ?, 'reset', ?, ?)`
      ).run(crypto.randomUUID(), user.id, tokenHash, expiresAt, now);

      const baseUrl = getFrontendBaseUrl(req);
      const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
      const mailResult = await sendPasswordResetEmail(user.email, user.username, resetUrl);

      if (!mailResult.sent) {
        res.status(502).json({
          success: false,
          emailSent: false,
          smtpConfigured: mailResult.configured,
          error: mailResult.error || 'Failed to deliver password reset email.',
          code: mailResult.code,
          responseCode: mailResult.responseCode,
        });
        return;
      }
    }

    res.json({
      success: true,
      emailSent: Boolean(user),
      smtpConfigured: true,
      message: 'If an account matches that email, a password reset link was sent from noreply@vexra.wtf.',
    });
  });

  // Reset password
  app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
    const { token, newPassword } = req.body ?? {};
    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({ error: 'Reset token is required.' });
      return;
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }

    const tokenHash = hashOpaqueToken(token.trim());
    const row = db
      .prepare(
        `SELECT id, user_id, expires_at, used_at FROM email_tokens
         WHERE token_hash = ? AND type = 'reset'`
      )
      .get(tokenHash) as { id: string; user_id: string; expires_at: string; used_at: string | null } | undefined;

    if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Reset link is invalid or has expired.' });
      return;
    }

    const newHash = await hashPassword(newPassword);
    const now = new Date().toISOString();

    db.transaction(() => {
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(newHash, now, row.user_id);
      db.prepare('UPDATE email_tokens SET used_at = ? WHERE id = ?').run(now, row.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
    })();

    clearSessionCookie(res, req);
    res.json({ success: true, message: 'Password updated. You can now sign in.' });
  });

  // Change password (authenticated)
  app.post('/api/auth/change-password', authLimiter, requireAuth, async (req: AuthedRequest, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      res.status(400).json({ error: 'Current and new passwords are required.' });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }

    const user = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.authUser!.id) as
      | { id: string; password_hash: string }
      | undefined;

    if (!user || !(await verifyPassword(currentPassword, user.password_hash))) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const newHash = await hashPassword(newPassword);
    const now = new Date().toISOString();
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(newHash, now, user.id);
    res.json({ success: true });
  });

  // Delete account
  app.delete('/api/auth/account', authLimiter, requireAuth, async (req: AuthedRequest, res) => {
    const { password } = req.body ?? {};
    if (typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Password confirmation is required.' });
      return;
    }
    const user = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.authUser!.id) as
      | { id: string; password_hash: string }
      | undefined;
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      res.status(401).json({ error: 'Incorrect password.' });
      return;
    }

    const files = db
      .prepare('SELECT url FROM uploaded_files WHERE user_id = ?')
      .all(user.id) as { url: string }[];
    for (const f of files) {
      deleteUploadedFileByUrl(f.url);
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    clearSessionCookie(res, req);
    res.json({ success: true });
  });

  // Dashboard: Get full profile bundle
  app.get('/api/dashboard/profile', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const user = db
      .prepare('SELECT id, username, email, email_verified, is_admin, created_at FROM users WHERE id = ?')
      .get(userId) as Pick<UserRow, 'id' | 'username' | 'email' | 'email_verified' | 'is_admin' | 'created_at'>;
    const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as ProfileRow;
    const socialLinks = db
      .prepare('SELECT * FROM social_links WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC')
      .all(userId) as SocialLinkRow[];
    const customButtons = db
      .prepare('SELECT * FROM custom_buttons WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC')
      .all(userId) as CustomButtonRow[];
    const uploadedFiles = db
      .prepare(
        'SELECT id, category, original_name, mime_type, size_bytes, url, created_at FROM uploaded_files WHERE user_id = ? ORDER BY created_at DESC'
      )
      .all(userId);
    const badges = getAwardedBadgesForUser(userId);

    res.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        emailVerified: Boolean(user.email_verified),
        isAdmin: isUserAdmin(user),
        createdAt: user.created_at,
      },
      profile: serializeProfile(user, profile),
      socialLinks: socialLinks.map(serializeSocialLink),
      customButtons: customButtons.map(serializeCustomButton),
      uploadedFiles,
      badges,
    });
  });

  // Dashboard: Update profile settings
  app.put('/api/dashboard/profile', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const body = req.body ?? {};
    const now = new Date().toISOString();

    const currentUser = db
      .prepare('SELECT id, username, email, email_verified, is_admin, created_at FROM users WHERE id = ?')
      .get(userId) as Pick<UserRow, 'id' | 'username' | 'email' | 'email_verified' | 'is_admin' | 'created_at'>;
    const currentProfile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as ProfileRow;

    let nextUsername = currentUser.username;
    if (typeof body.username === 'string' && body.username.trim().toLowerCase() !== currentUser.username.toLowerCase()) {
      const check = validateUsername(body.username);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
      const conflict = db
        .prepare('SELECT id FROM users WHERE username = ? AND id != ?')
        .get(check.normalized, userId);
      if (conflict) {
        res.status(409).json({ error: 'Username is already taken.' });
        return;
      }
      nextUsername = check.normalized;
    }

    const clamp = (val: unknown, min: number, max: number, fallback: number) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.round(n)));
    };

    const avatarUrl =
      body.avatarUrl !== undefined ? sanitizeUrl(body.avatarUrl, true) : currentProfile.avatar_url;
    const backgroundUrl =
      body.backgroundUrl !== undefined ? sanitizeUrl(body.backgroundUrl, true) : currentProfile.background_url;
    const musicUrl =
      body.musicUrl !== undefined ? sanitizeUrl(body.musicUrl, true) : currentProfile.music_url;
    const musicCoverUrl =
      body.musicCoverUrl !== undefined ? sanitizeUrl(body.musicCoverUrl, true) : currentProfile.music_cover_url;
    const cursorUrl =
      body.cursorUrl !== undefined ? sanitizeUrl(body.cursorUrl, true) : currentProfile.cursor_url;

    if (
      avatarUrl === null ||
      backgroundUrl === null ||
      musicUrl === null ||
      musicCoverUrl === null ||
      cursorUrl === null
    ) {
      res.status(400).json({ error: 'One or more media URLs use an unsupported protocol.' });
      return;
    }

    const displayName =
      typeof body.displayName === 'string'
        ? body.displayName.trim().slice(0, 48)
        : currentProfile.display_name;
    const bio = typeof body.bio === 'string' ? body.bio.trim().slice(0, 280) : currentProfile.bio;
    const backgroundType =
      body.backgroundType === 'image' || body.backgroundType === 'video' || body.backgroundType === 'none'
        ? body.backgroundType
        : currentProfile.background_type;
    const backgroundBlur = clamp(body.backgroundBlur, 0, 24, currentProfile.background_blur);
    const backgroundOpacity = clamp(body.backgroundOpacity, 10, 100, currentProfile.background_opacity);
    const musicTitle =
      typeof body.musicTitle === 'string' ? body.musicTitle.trim().slice(0, 80) : currentProfile.music_title;
    const musicArtist =
      typeof body.musicArtist === 'string' ? body.musicArtist.trim().slice(0, 80) : currentProfile.music_artist;
    const musicAutoplay =
      typeof body.musicAutoplay === 'boolean' ? (body.musicAutoplay ? 1 : 0) : currentProfile.music_autoplay;
    const musicVisible =
      typeof body.musicVisible === 'boolean' ? (body.musicVisible ? 1 : 0) : currentProfile.music_visible;
    const cursorPreset =
      typeof body.cursorPreset === 'string' && ALLOWED_CURSORS.has(body.cursorPreset)
        ? body.cursorPreset
        : currentProfile.cursor_preset;
    const cursorTrail =
      typeof body.cursorTrail === 'boolean' ? (body.cursorTrail ? 1 : 0) : currentProfile.cursor_trail;
    const fontFamily =
      typeof body.fontFamily === 'string' && ALLOWED_FONTS.has(body.fontFamily)
        ? body.fontFamily
        : currentProfile.font_family;
    const accentColor =
      typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor.trim())
        ? body.accentColor.trim().toUpperCase()
        : currentProfile.accent_color;
    const cardOpacity = clamp(body.cardOpacity, 20, 100, currentProfile.card_opacity);
    const cardBlur = clamp(body.cardBlur, 0, 32, currentProfile.card_blur);
    const cardRadius = clamp(body.cardRadius, 0, 28, currentProfile.card_radius);
    const cardBorderGlow =
      typeof body.cardBorderGlow === 'boolean' ? (body.cardBorderGlow ? 1 : 0) : currentProfile.card_border_glow;
    const layoutAlign =
      body.layoutAlign === 'center' || body.layoutAlign === 'left'
        ? body.layoutAlign
        : currentProfile.layout_align;
    const profileEffect =
      typeof body.profileEffect === 'string' && ALLOWED_EFFECTS.has(body.profileEffect)
        ? body.profileEffect
        : currentProfile.profile_effect;
    const clickToEnter =
      typeof body.clickToEnter === 'boolean' ? (body.clickToEnter ? 1 : 0) : currentProfile.click_to_enter;
    const enterText =
      typeof body.enterText === 'string'
        ? (body.enterText.trim().slice(0, 40) || 'Click to enter')
        : currentProfile.enter_text;
    const showViews =
      typeof body.showViews === 'boolean' ? (body.showViews ? 1 : 0) : currentProfile.show_views;
    const isPublished =
      typeof body.isPublished === 'boolean' ? (body.isPublished ? 1 : 0) : currentProfile.is_published;

    db.transaction(() => {
      if (nextUsername !== currentUser.username) {
        db.prepare('UPDATE users SET username = ?, updated_at = ? WHERE id = ?').run(nextUsername, now, userId);
      }
      db.prepare(
        `UPDATE profiles SET
          display_name = ?, bio = ?, avatar_url = ?, background_url = ?, background_type = ?,
          background_blur = ?, background_opacity = ?, music_url = ?, music_title = ?, music_artist = ?,
          music_cover_url = ?, music_autoplay = ?, music_visible = ?, cursor_preset = ?, cursor_url = ?,
          cursor_trail = ?, font_family = ?, accent_color = ?, card_opacity = ?, card_blur = ?,
          card_radius = ?, card_border_glow = ?, layout_align = ?, profile_effect = ?,
          click_to_enter = ?, enter_text = ?, show_views = ?, is_published = ?, updated_at = ?
         WHERE user_id = ?`
      ).run(
        displayName,
        bio,
        avatarUrl,
        backgroundUrl,
        backgroundType,
        backgroundBlur,
        backgroundOpacity,
        musicUrl,
        musicTitle,
        musicArtist,
        musicCoverUrl,
        musicAutoplay,
        musicVisible,
        cursorPreset,
        cursorUrl,
        cursorTrail,
        fontFamily,
        accentColor,
        cardOpacity,
        cardBlur,
        cardRadius,
        cardBorderGlow,
        layoutAlign,
        profileEffect,
        clickToEnter,
        enterText,
        showViews,
        isPublished,
        now,
        userId
      );
    })();

    const updatedUser = db
      .prepare('SELECT id, username, email, email_verified, is_admin, created_at FROM users WHERE id = ?')
      .get(userId) as Pick<UserRow, 'id' | 'username' | 'email' | 'email_verified' | 'is_admin' | 'created_at'>;
    const updatedProfile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as ProfileRow;

    res.json({
      user: {
        id: updatedUser.id,
        username: updatedUser.username,
        email: updatedUser.email,
        emailVerified: Boolean(updatedUser.email_verified),
        isAdmin: isUserAdmin(updatedUser),
        createdAt: updatedUser.created_at,
      },
      profile: serializeProfile(updatedUser, updatedProfile),
    });
  });

  // Dashboard: Replace/save ordered social links
  app.put('/api/dashboard/social-links', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const links = req.body?.links;
    if (!Array.isArray(links) || links.length > 30) {
      res.status(400).json({ error: 'Invalid social links payload.' });
      return;
    }

    const existingRows = db
      .prepare('SELECT id, clicks_count, created_at FROM social_links WHERE user_id = ?')
      .all(userId) as { id: string; clicks_count: number; created_at: string }[];
    const existingMap = new Map(existingRows.map((r) => [r.id, r]));
    const now = new Date().toISOString();

    const sanitized: Array<{
      id: string;
      platform: string;
      url: string;
      label: string;
      sortOrder: number;
      enabled: number;
      clicksCount: number;
      createdAt: string;
    }> = [];

    for (let i = 0; i < links.length; i++) {
      const item = links[i] ?? {};
      const platform = typeof item.platform === 'string' && ALLOWED_PLATFORMS.has(item.platform) ? item.platform : 'website';
      const cleanUrl = sanitizeUrl(item.url, false);
      if (!cleanUrl) {
        res.status(400).json({ error: `Invalid URL on social link #${i + 1}. Use https://, http://, or mailto:.` });
        return;
      }
      const existing = typeof item.id === 'string' ? existingMap.get(item.id) : undefined;
      sanitized.push({
        id: existing ? existing.id : crypto.randomUUID(),
        platform,
        url: cleanUrl,
        label: typeof item.label === 'string' ? item.label.trim().slice(0, 48) : '',
        sortOrder: i,
        enabled: item.enabled === false ? 0 : 1,
        clicksCount: existing ? existing.clicks_count : 0,
        createdAt: existing ? existing.created_at : now,
      });
    }

    db.transaction(() => {
      db.prepare('DELETE FROM social_links WHERE user_id = ?').run(userId);
      const insert = db.prepare(
        `INSERT INTO social_links (id, user_id, platform, url, label, sort_order, enabled, clicks_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of sanitized) {
        insert.run(s.id, userId, s.platform, s.url, s.label, s.sortOrder, s.enabled, s.clicksCount, s.createdAt);
      }
    })();

    const updated = db
      .prepare('SELECT * FROM social_links WHERE user_id = ? ORDER BY sort_order ASC')
      .all(userId) as SocialLinkRow[];
    res.json({ socialLinks: updated.map(serializeSocialLink) });
  });

  // Dashboard: Replace/save ordered custom buttons
  app.put('/api/dashboard/custom-buttons', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const buttons = req.body?.buttons;
    if (!Array.isArray(buttons) || buttons.length > 30) {
      res.status(400).json({ error: 'Invalid custom buttons payload.' });
      return;
    }

    const existingRows = db
      .prepare('SELECT id, clicks_count, created_at FROM custom_buttons WHERE user_id = ?')
      .all(userId) as { id: string; clicks_count: number; created_at: string }[];
    const existingMap = new Map(existingRows.map((r) => [r.id, r]));
    const now = new Date().toISOString();

    const sanitized: Array<{
      id: string;
      title: string;
      subtitle: string;
      url: string;
      icon: string;
      style: 'glass' | 'solid' | 'outline';
      sortOrder: number;
      enabled: number;
      clicksCount: number;
      createdAt: string;
    }> = [];

    for (let i = 0; i < buttons.length; i++) {
      const item = buttons[i] ?? {};
      const title = typeof item.title === 'string' ? item.title.trim().slice(0, 60) : '';
      if (!title) {
        res.status(400).json({ error: `Button #${i + 1} requires a title.` });
        return;
      }
      const cleanUrl = sanitizeUrl(item.url, false);
      if (!cleanUrl) {
        res.status(400).json({ error: `Button "${title}" requires a valid http(s) URL.` });
        return;
      }
      const style = item.style === 'solid' || item.style === 'outline' ? item.style : 'glass';
      const existing = typeof item.id === 'string' ? existingMap.get(item.id) : undefined;
      sanitized.push({
        id: existing ? existing.id : crypto.randomUUID(),
        title,
        subtitle: typeof item.subtitle === 'string' ? item.subtitle.trim().slice(0, 80) : '',
        url: cleanUrl,
        icon: typeof item.icon === 'string' ? item.icon.trim().slice(0, 24) : 'link',
        style,
        sortOrder: i,
        enabled: item.enabled === false ? 0 : 1,
        clicksCount: existing ? existing.clicks_count : 0,
        createdAt: existing ? existing.created_at : now,
      });
    }

    db.transaction(() => {
      db.prepare('DELETE FROM custom_buttons WHERE user_id = ?').run(userId);
      const insert = db.prepare(
        `INSERT INTO custom_buttons (id, user_id, title, subtitle, url, icon, style, sort_order, enabled, clicks_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const b of sanitized) {
        insert.run(b.id, userId, b.title, b.subtitle, b.url, b.icon, b.style, b.sortOrder, b.enabled, b.clicksCount, b.createdAt);
      }
    })();

    const updated = db
      .prepare('SELECT * FROM custom_buttons WHERE user_id = ? ORDER BY sort_order ASC')
      .all(userId) as CustomButtonRow[];
    res.json({ customButtons: updated.map(serializeCustomButton) });
  });

  // Dashboard: Upload media (avatar, background, music, music_cover, cursor)
  app.post('/api/dashboard/upload/:category', uploadLimiter, requireAuth, (req: AuthedRequest, res) => {
    const category = req.params.category;
    if (!isValidCategory(category)) {
      res.status(400).json({ error: 'Invalid upload category.' });
      return;
    }

    const upload = createUploadMiddleware(category).single('file');
    upload(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Upload failed.' });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file uploaded.' });
        return;
      }

      const userId = req.authUser!.id;
      const url = `/uploads/${category}/${file.filename}`;
      const fileId = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO uploaded_files (id, user_id, category, filename, original_name, mime_type, size_bytes, url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(fileId, userId, category, file.filename, file.originalname.slice(0, 120), file.mimetype, file.size, url, now);

      const applyToProfile = req.query.apply !== 'false';
      if (applyToProfile) {
        if (category === 'avatar') {
          db.prepare('UPDATE profiles SET avatar_url = ?, updated_at = ? WHERE user_id = ?').run(url, now, userId);
        } else if (category === 'background') {
          const bgType = file.mimetype.startsWith('video/') ? 'video' : 'image';
          db.prepare('UPDATE profiles SET background_url = ?, background_type = ?, updated_at = ? WHERE user_id = ?').run(
            url,
            bgType,
            now,
            userId
          );
        } else if (category === 'music') {
          const cleanTitle = path.basename(file.originalname, path.extname(file.originalname)).slice(0, 80);
          db.prepare(
            `UPDATE profiles
             SET music_url = ?,
                 music_title = CASE WHEN music_title = '' THEN ? ELSE music_title END,
                 updated_at = ?
             WHERE user_id = ?`
          ).run(url, cleanTitle, now, userId);
        } else if (category === 'music_cover') {
          db.prepare('UPDATE profiles SET music_cover_url = ?, updated_at = ? WHERE user_id = ?').run(url, now, userId);
        } else if (category === 'cursor') {
          db.prepare("UPDATE profiles SET cursor_url = ?, cursor_preset = 'custom', updated_at = ? WHERE user_id = ?").run(
            url,
            now,
            userId
          );
        }
      }

      res.status(201).json({
        file: {
          id: fileId,
          category,
          originalName: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          url,
          createdAt: now,
        },
        url,
      });
    });
  });

  // Dashboard: Delete uploaded file
  app.delete('/api/dashboard/files/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const row = db
      .prepare('SELECT id, url FROM uploaded_files WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId) as { id: string; url: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    deleteUploadedFileByUrl(row.url);
    db.prepare('DELETE FROM uploaded_files WHERE id = ?').run(row.id);
    res.json({ success: true });
  });

  // Dashboard: Real Analytics
  app.get('/api/dashboard/analytics', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const rangeParam = String(req.query.range || '7d');
    const days = rangeParam === '30d' ? 30 : rangeParam === 'all' ? 90 : 7;

    const sinceDate = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
    sinceDate.setUTCHours(0, 0, 0, 0);
    const sinceIso = sinceDate.toISOString();

    const profile = db.prepare('SELECT views_count FROM profiles WHERE user_id = ?').get(userId) as { views_count: number };
    const socialLinks = db
      .prepare('SELECT id, platform, label, url, clicks_count FROM social_links WHERE user_id = ? ORDER BY clicks_count DESC')
      .all(userId) as Array<{ id: string; platform: string; label: string; url: string; clicks_count: number }>;
    const customButtons = db
      .prepare('SELECT id, title, url, clicks_count FROM custom_buttons WHERE user_id = ? ORDER BY clicks_count DESC')
      .all(userId) as Array<{ id: string; title: string; url: string; clicks_count: number }>;

    const totalClicksRow = db
      .prepare(
        `SELECT COUNT(*) AS count FROM analytics_events
         WHERE user_id = ? AND event_type IN ('social_click', 'button_click')`
      )
      .get(userId) as { count: number };

    const periodViewsRow = db
      .prepare(
        `SELECT COUNT(*) AS count FROM analytics_events
         WHERE user_id = ? AND event_type = 'view' AND created_at >= ?`
      )
      .get(userId, sinceIso) as { count: number };

    const periodClicksRow = db
      .prepare(
        `SELECT COUNT(*) AS count FROM analytics_events
         WHERE user_id = ? AND event_type IN ('social_click', 'button_click') AND created_at >= ?`
      )
      .get(userId, sinceIso) as { count: number };

    const dailyRows = db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS day,
                SUM(CASE WHEN event_type = 'view' THEN 1 ELSE 0 END) AS views,
                SUM(CASE WHEN event_type IN ('social_click', 'button_click') THEN 1 ELSE 0 END) AS clicks
         FROM analytics_events
         WHERE user_id = ? AND created_at >= ?
         GROUP BY day
         ORDER BY day ASC`
      )
      .all(userId, sinceIso) as Array<{ day: string; views: number; clicks: number }>;

    const dailyMap = new Map(dailyRows.map((r) => [r.day, r]));
    const series: Array<{ date: string; views: number; clicks: number }> = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(sinceDate.getTime() + i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      const found = dailyMap.get(key);
      series.push({
        date: key,
        views: found ? found.views : 0,
        clicks: found ? found.clicks : 0,
      });
    }

    const deviceRows = db
      .prepare(
        `SELECT device_type AS device, COUNT(*) AS count
         FROM analytics_events
         WHERE user_id = ? AND event_type = 'view' AND created_at >= ?
         GROUP BY device_type`
      )
      .all(userId, sinceIso) as Array<{ device: string; count: number }>;

    const referrerRows = db
      .prepare(
        `SELECT referrer, COUNT(*) AS count
         FROM analytics_events
         WHERE user_id = ? AND event_type = 'view' AND created_at >= ?
         GROUP BY referrer
         ORDER BY count DESC
         LIMIT 8`
      )
      .all(userId, sinceIso) as Array<{ referrer: string; count: number }>;

    const recentEvents = db
      .prepare(
        `SELECT id, event_type AS eventType, target_label AS targetLabel, referrer, device_type AS deviceType, created_at AS createdAt
         FROM analytics_events
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 20`
      )
      .all(userId);

    const totalViews = profile.views_count;
    const totalClicks = totalClicksRow.count;
    const ctr = totalViews > 0 ? Number(((totalClicks / totalViews) * 100).toFixed(1)) : 0;

    const topTargets = [
      ...socialLinks.map((l) => ({
        id: l.id,
        type: 'social' as const,
        name: l.label || l.platform,
        url: l.url,
        clicks: l.clicks_count,
      })),
      ...customButtons.map((b) => ({
        id: b.id,
        type: 'button' as const,
        name: b.title,
        url: b.url,
        clicks: b.clicks_count,
      })),
    ].sort((a, b) => b.clicks - a.clicks);

    res.json({
      range: rangeParam,
      summary: {
        totalViews,
        totalClicks,
        ctr,
        periodViews: periodViewsRow.count,
        periodClicks: periodClicksRow.count,
      },
      series,
      topTargets,
      devices: deviceRows,
      referrers: referrerRows,
      recentEvents,
    });
  });

  // Dashboard: Export JSON
  app.get('/api/dashboard/export', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const user = db
      .prepare('SELECT username, email_verified, created_at FROM users WHERE id = ?')
      .get(userId) as Pick<UserRow, 'username' | 'email_verified' | 'created_at'>;
    const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as ProfileRow;
    const socialLinks = db
      .prepare('SELECT * FROM social_links WHERE user_id = ? ORDER BY sort_order ASC')
      .all(userId) as SocialLinkRow[];
    const customButtons = db
      .prepare('SELECT * FROM custom_buttons WHERE user_id = ? ORDER BY sort_order ASC')
      .all(userId) as CustomButtonRow[];
    const badges = getAwardedBadgesForUser(userId);

    res.json({
      exportedAt: new Date().toISOString(),
      profile: serializeProfile(user, profile),
      socialLinks: socialLinks.map(serializeSocialLink),
      customButtons: customButtons.map(serializeCustomButton),
      badges,
    });
  });

  // Authenticated User: Badges catalog, requirements, status, and actions (English only)
  app.get('/api/badges', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const userRow = db
      .prepare(
        `SELECT staff_role, helper_eligible, has_premium, creator_verified, donated_eur, gifted_count, has_image_host
         FROM users WHERE id = ?`
      )
      .get(userId) as Partial<UserRow> | undefined;

    const allBadges = db
      .prepare('SELECT * FROM badges ORDER BY sort_order ASC, created_at ASC')
      .all() as BadgeRow[];

    const earnedRows = db
      .prepare('SELECT badge_id, awarded_at FROM user_badges WHERE user_id = ?')
      .all(userId) as Array<{ badge_id: string; awarded_at: string }>;
    const earnedMap = new Map(earnedRows.map((r) => [r.badge_id, r.awarded_at]));

    const reqRows = db
      .prepare(
        `SELECT badge_id, status, amount_eur, recipient_username, gift_product, updated_at
         FROM badge_requests
         WHERE user_id = ?
         ORDER BY created_at DESC`
      )
      .all(userId) as Array<{
      badge_id: string;
      status: 'pending' | 'confirmed' | 'rejected';
      amount_eur: number;
      recipient_username: string;
      gift_product: string;
      updated_at: string;
    }>;

    const latestRequestByBadge = new Map<
      string,
      {
        status: 'pending' | 'confirmed' | 'rejected';
        amountEur: number;
        recipientUsername: string;
        giftProduct: string;
        updatedAt: string;
      }
    >();
    for (const r of reqRows) {
      if (!latestRequestByBadge.has(r.badge_id)) {
        latestRequestByBadge.set(r.badge_id, {
          status: r.status,
          amountEur: Number(r.amount_eur || 0),
          recipientUsername: r.recipient_username,
          giftProduct: r.gift_product,
          updatedAt: r.updated_at,
        });
      }
    }

    res.json({
      entitlements: serializeEntitlements(userRow || {}),
      badges: allBadges.map((b) => {
        const awardedAt = earnedMap.get(b.id) || null;
        const latestReq = latestRequestByBadge.get(b.id);
        return {
          ...serializeBadge(b),
          earned: Boolean(awardedAt),
          awardedAt,
          requestStatus: awardedAt ? 'confirmed' : latestReq?.status || 'none',
          latestRequest: latestReq || null,
        };
      }),
    });
  });

  async function handleCreateStripeCheckout(
    req: AuthedRequest,
    res: Response,
    forcedProduct?: StripePaidProduct
  ): Promise<void> {
    const body = req.body ?? {};
    if (
      body.priceId !== undefined ||
      body.price !== undefined ||
      body.amount !== undefined ||
      body.unitAmount !== undefined ||
      body.userId !== undefined ||
      body.vexraUserId !== undefined ||
      body.metadata !== undefined ||
      body.successUrl !== undefined ||
      body.cancelUrl !== undefined
    ) {
      res.status(400).json({ error: 'Client-controlled prices, Price IDs, user IDs, or URLs are not permitted.' });
      return;
    }

    const product = forcedProduct ?? normalizePaidStripeProduct(body.product);
    if (!product) {
      res.status(400).json({ error: 'Unsupported product identifier. Supported products: premium, image-host.' });
      return;
    }

    const missingVars: string[] = [];
    if (!config.stripeSecretKey) missingVars.push('STRIPE_SECRET_KEY');
    if (!config.frontendUrl) missingVars.push('FRONTEND_URL');
    const serverPriceId = product === 'premium' ? config.stripePricePremium : config.stripePriceImageHost;
    if (!serverPriceId) {
      missingVars.push(product === 'premium' ? 'STRIPE_PRICE_PREMIUM' : 'STRIPE_PRICE_IMAGE_HOST');
    }

    if (missingVars.length > 0) {
      res.status(503).json({
        error: `Missing required Stripe configuration: ${missingVars.join(', ')}`,
      });
      return;
    }

    const userId = req.authUser!.id;
    const badgeId = product;
    const alreadyEarned = db
      .prepare('SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?')
      .get(userId, badgeId);
    if (alreadyEarned) {
      res.status(409).json({
        error: `You have already unlocked the ${product === 'premium' ? 'Premium' : 'Image Host'} badge.`,
      });
      return;
    }

    const stripe = getStripeClient()!;
    const now = new Date().toISOString();
    const requestType = product === 'premium' ? 'premium_purchase' : 'image_host_purchase';
    const existingPending = db
      .prepare("SELECT id FROM badge_requests WHERE user_id = ? AND badge_id = ? AND status = 'pending'")
      .get(userId, badgeId) as { id: string } | undefined;
    const requestId = existingPending?.id || crypto.randomUUID();

    try {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        client_reference_id: userId,
        customer_email: req.authUser!.email,
        line_items: [{ price: serverPriceId, quantity: 1 }],
        success_url: `${config.frontendUrl}/dashboard?tab=badges&checkout=success`,
        cancel_url: `${config.frontendUrl}/dashboard?tab=badges&checkout=cancelled`,
        metadata: {
          vexraUserId: userId,
          userId,
          product,
          badgeId,
          requestId,
        },
      });

      if (!session.url) {
        res.status(502).json({ error: 'Stripe Checkout session did not return a redirect URL.' });
        return;
      }

      if (existingPending) {
        db.prepare('UPDATE badge_requests SET stripe_session_id = ?, updated_at = ? WHERE id = ?').run(
          session.id,
          now,
          requestId
        );
      } else {
        db.prepare(
          `INSERT INTO badge_requests (id, user_id, badge_id, request_type, stripe_session_id, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`
        ).run(requestId, userId, badgeId, requestType, session.id, now, now);
      }

      res.status(201).json({ url: session.url });
    } catch {
      res.status(502).json({ error: 'Unable to create Stripe Checkout session.' });
    }
  }

  // Authenticated User: Create Stripe Checkout Session (server-controlled prices & user metadata)
  app.post('/api/stripe/checkout', checkoutLimiter, requireAuth, async (req: AuthedRequest, res) => {
    await handleCreateStripeCheckout(req, res);
  });

  app.post('/api/stripe/checkout/premium', checkoutLimiter, requireAuth, async (req: AuthedRequest, res) => {
    await handleCreateStripeCheckout(req, res, 'premium');
  });

  app.post('/api/stripe/checkout/image-host', checkoutLimiter, requireAuth, async (req: AuthedRequest, res) => {
    await handleCreateStripeCheckout(req, res, 'image-host');
  });

  // Authenticated User: Trigger badge action (Join Discord / Unlock / Donate / Gift)
  app.post('/api/badges/:id/action', authLimiter, requireAuth, async (req: AuthedRequest, res) => {
    const idCheck = validateBadgeId(req.params.id);
    if (!idCheck.valid) {
      res.status(400).json({ error: 'Invalid badge identifier.' });
      return;
    }

    const badge = db.prepare('SELECT * FROM badges WHERE id = ?').get(idCheck.normalized) as BadgeRow | undefined;
    if (!badge) {
      res.status(404).json({ error: 'Badge not found.' });
      return;
    }

    if (!badge.action_label) {
      res.status(400).json({
        error: `The ${badge.name} badge cannot be requested manually. ${badge.award_text || 'Assigned automatically by role.'}`,
      });
      return;
    }

    if (badge.award_rule === 'premium_purchase') {
      await handleCreateStripeCheckout(req, res, 'premium');
      return;
    }

    if (badge.award_rule === 'image_host_purchase') {
      await handleCreateStripeCheckout(req, res, 'image-host');
      return;
    }

    const userId = req.authUser!.id;
    const alreadyEarned = db
      .prepare('SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?')
      .get(userId, badge.id);

    if (alreadyEarned && badge.award_rule !== 'donor_threshold' && badge.award_rule !== 'gift_confirmation') {
      res.status(409).json({ error: `You have already unlocked the ${badge.name} badge.` });
      return;
    }

    const existingPending = db
      .prepare("SELECT id, stripe_session_id FROM badge_requests WHERE user_id = ? AND badge_id = ? AND status = 'pending'")
      .get(userId, badge.id) as { id: string; stripe_session_id: string } | undefined;

    const now = new Date().toISOString();
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 300) : '';

    if (badge.award_rule === 'helper_eligibility') {
      if (!config.discordUrl) {
        res.status(503).json({ error: 'Missing required configuration: DISCORD_URL' });
        return;
      }
      if (!existingPending) {
        db.prepare(
          `INSERT INTO badge_requests (id, user_id, badge_id, request_type, notes, status, created_at, updated_at)
           VALUES (?, ?, ?, 'helper_eligibility', ?, 'pending', ?, ?)`
        ).run(crypto.randomUUID(), userId, badge.id, notes, now, now);
      }
      res.json({
        status: 'pending',
        actionUrl: config.discordUrl,
        message: 'Your Helper eligibility check has been submitted. The Helper badge will be awarded automatically once verified.',
      });
      return;
    }

    if (badge.award_rule === 'verified_approval') {
      if (existingPending) {
        res.json({
          status: 'pending',
          message: 'Your verification request is already pending review. The Verified badge will be awarded automatically after approval.',
        });
        return;
      }
      db.prepare(
        `INSERT INTO badge_requests (id, user_id, badge_id, request_type, notes, status, created_at, updated_at)
         VALUES (?, ?, ?, 'verified_approval', ?, 'pending', ?, ?)`
      ).run(crypto.randomUUID(), userId, badge.id, notes, now, now);

      res.status(201).json({
        status: 'pending',
        message: 'Verification request submitted. The Verified badge will be awarded automatically after verification approval.',
      });
      return;
    }

    if (badge.award_rule === 'donor_threshold') {
      const rawAmount = req.body?.amountEur !== undefined ? Number(req.body.amountEur) : 10;
      if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 10000) {
        res.status(400).json({ error: 'Please enter a valid donation amount between €1 and €10,000.' });
        return;
      }
      const amountEur = Math.round(rawAmount * 100) / 100;
      db.prepare(
        `INSERT INTO badge_requests (id, user_id, badge_id, request_type, amount_eur, notes, status, created_at, updated_at)
         VALUES (?, ?, ?, 'donor_threshold', ?, ?, 'pending', ?, ?)`
      ).run(crypto.randomUUID(), userId, badge.id, amountEur, notes, now, now);

      res.status(201).json({
        status: 'pending',
        message: `Donation of €${amountEur.toFixed(2)} recorded and awaiting confirmation. The Donor badge is awarded automatically once confirmed donations total at least €10.`,
      });
      return;
    }

    if (badge.award_rule === 'gift_confirmation') {
      const recipientCheck = validateUsername(req.body?.recipientUsername);
      if (!recipientCheck.valid) {
        res.status(400).json({ error: 'Please enter a valid recipient username.' });
        return;
      }
      if (recipientCheck.normalized === req.authUser!.username.toLowerCase()) {
        res.status(400).json({ error: 'Please enter another user account to send a gift.' });
        return;
      }
      const recipient = db
        .prepare('SELECT id, username FROM users WHERE username = ?')
        .get(recipientCheck.normalized) as { id: string; username: string } | undefined;
      if (!recipient) {
        res.status(404).json({ error: `User @${recipientCheck.normalized} was not found.` });
        return;
      }
      const rawProduct = typeof req.body?.giftProduct === 'string' ? req.body.giftProduct.trim().toLowerCase() : 'premium';
      const giftProduct = rawProduct === 'image-host' ? 'image-host' : 'premium';

      db.prepare(
        `INSERT INTO badge_requests (id, user_id, badge_id, request_type, recipient_username, gift_product, notes, status, created_at, updated_at)
         VALUES (?, ?, ?, 'gift_confirmation', ?, ?, ?, 'pending', ?, ?)`
      ).run(crypto.randomUUID(), userId, badge.id, recipient.username, giftProduct, notes, now, now);

      res.status(201).json({
        status: 'pending',
        message: `Gift order for @${recipient.username} recorded and awaiting confirmation. The Gifter badge will be awarded automatically after gift confirmation.`,
      });
      return;
    }

    if (existingPending) {
      res.json({
        status: 'pending',
        message: `Your request for ${badge.name} is already pending review.`,
      });
      return;
    }

    db.prepare(
      `INSERT INTO badge_requests (id, user_id, badge_id, request_type, notes, status, created_at, updated_at)
       VALUES (?, ?, ?, 'manual', ?, 'pending', ?, ?)`
    ).run(crypto.randomUUID(), userId, badge.id, notes, now, now);

    res.status(201).json({
      status: 'pending',
      message: `Request submitted for ${badge.name}.`,
    });
  });

  // Payment / Confirmation Webhook (secured by PAYMENT_WEBHOOK_SECRET)
  app.post('/api/webhooks/payment', (req, res) => {
    const secret = config.paymentWebhookSecret;
    if (!secret) {
      res.status(503).json({ error: 'Payment webhook secret is not configured.' });
      return;
    }
    const provided = String(req.get('x-webhook-secret') || '');
    const expectedBuf = Buffer.from(secret);
    const providedBuf = Buffer.from(provided);
    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const { requestId, userId, eventType, amountEur, recipientUsername, giftProduct } = req.body ?? {};
    const now = new Date().toISOString();
    let targetUserId = typeof userId === 'string' ? userId.trim() : '';
    let awarded: string[] = [];

    try {
      db.transaction(() => {
        if (typeof requestId === 'string' && requestId.trim()) {
          const reqRow = db
            .prepare('SELECT * FROM badge_requests WHERE id = ?')
            .get(requestId.trim()) as BadgeRequestRow | undefined;
          if (!reqRow) {
            throw new Error('Request not found.');
          }
          if (reqRow.status === 'confirmed') {
            targetUserId = reqRow.user_id;
            return;
          }
          targetUserId = reqRow.user_id;
          db.prepare(
            "UPDATE badge_requests SET status = 'confirmed', reviewed_by = 'webhook', reviewed_at = ?, updated_at = ? WHERE id = ?"
          ).run(now, now, reqRow.id);

          if (reqRow.request_type === 'premium_purchase') {
            db.prepare('UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?').run(now, reqRow.user_id);
          } else if (reqRow.request_type === 'image_host_purchase') {
            db.prepare('UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?').run(now, reqRow.user_id);
          } else if (reqRow.request_type === 'donor_threshold') {
            db.prepare('UPDATE users SET donated_eur = donated_eur + ?, updated_at = ? WHERE id = ?').run(
              Number(reqRow.amount_eur || 0),
              now,
              reqRow.user_id
            );
          } else if (reqRow.request_type === 'gift_confirmation') {
            db.prepare('UPDATE users SET gifted_count = gifted_count + 1, updated_at = ? WHERE id = ?').run(
              now,
              reqRow.user_id
            );
            if (reqRow.recipient_username) {
              const rec = db
                .prepare('SELECT id FROM users WHERE username = ?')
                .get(reqRow.recipient_username) as { id: string } | undefined;
              if (rec) {
                if (reqRow.gift_product === 'image-host') {
                  db.prepare('UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?').run(now, rec.id);
                } else {
                  db.prepare('UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?').run(now, rec.id);
                }
                syncAutomaticBadgesForUser(rec.id, 'webhook');
              }
            }
          } else if (reqRow.request_type === 'verified_approval') {
            db.prepare('UPDATE users SET creator_verified = 1, updated_at = ? WHERE id = ?').run(now, reqRow.user_id);
          } else if (reqRow.request_type === 'helper_eligibility') {
            db.prepare('UPDATE users SET helper_eligible = 1, updated_at = ? WHERE id = ?').run(now, reqRow.user_id);
          }
          awarded = syncAutomaticBadgesForUser(reqRow.user_id, 'webhook');
          return;
        }

        if (!targetUserId) {
          throw new Error('userId or requestId is required.');
        }

        const userExists = db.prepare('SELECT id FROM users WHERE id = ?').get(targetUserId);
        if (!userExists) {
          throw new Error('Target user not found.');
        }

        if (eventType === 'premium') {
          db.prepare('UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?').run(now, targetUserId);
        } else if (eventType === 'image_host') {
          db.prepare('UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?').run(now, targetUserId);
        } else if (eventType === 'verified') {
          db.prepare('UPDATE users SET creator_verified = 1, updated_at = ? WHERE id = ?').run(now, targetUserId);
        } else if (eventType === 'helper') {
          db.prepare('UPDATE users SET helper_eligible = 1, updated_at = ? WHERE id = ?').run(now, targetUserId);
        } else if (eventType === 'donation') {
          const amt = Number(amountEur || 0);
          if (!Number.isFinite(amt) || amt <= 0) throw new Error('Valid positive amountEur is required.');
          db.prepare('UPDATE users SET donated_eur = donated_eur + ?, updated_at = ? WHERE id = ?').run(
            amt,
            now,
            targetUserId
          );
        } else if (eventType === 'gift') {
          db.prepare('UPDATE users SET gifted_count = gifted_count + 1, updated_at = ? WHERE id = ?').run(
            now,
            targetUserId
          );
          if (typeof recipientUsername === 'string' && recipientUsername.trim()) {
            const rec = db
              .prepare('SELECT id FROM users WHERE username = ?')
              .get(recipientUsername.trim().toLowerCase()) as { id: string } | undefined;
            if (rec) {
              if (giftProduct === 'image-host') {
                db.prepare('UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?').run(now, rec.id);
              } else {
                db.prepare('UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?').run(now, rec.id);
              }
              syncAutomaticBadgesForUser(rec.id, 'webhook');
            }
          }
        } else {
          throw new Error('Unsupported eventType.');
        }

        awarded = syncAutomaticBadgesForUser(targetUserId, 'webhook');
      })();

      res.json({ success: true, awardedBadges: awarded });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to process payment webhook.' });
    }
  });

  // Admin Status & One-Time Initial Admin Claim (only allowed when zero DB admins exist and ADMIN_EMAILS is unset)
  app.get('/api/admin/status', requireAuth, (req: AuthedRequest, res) => {
    const adminCountRow = db
      .prepare('SELECT COUNT(*) AS count FROM users WHERE is_admin = 1')
      .get() as { count: number };
    const canClaimFirstAdmin =
      !req.authUser!.isAdmin &&
      adminCountRow.count === 0 &&
      config.adminEmails.length === 0;

    res.json({
      isAdmin: req.authUser!.isAdmin,
      canClaimFirstAdmin,
    });
  });

  app.post('/api/admin/claim', authLimiter, requireAuth, (req: AuthedRequest, res) => {
    if (config.adminEmails.length > 0) {
      res.status(403).json({ error: 'Administrator accounts are managed by server configuration.' });
      return;
    }

    let claimed = false;
    db.transaction(() => {
      const adminCountRow = db
        .prepare('SELECT COUNT(*) AS count FROM users WHERE is_admin = 1')
        .get() as { count: number };
      if (adminCountRow.count > 0) {
        return;
      }
      db.prepare('UPDATE users SET is_admin = 1, updated_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        req.authUser!.id
      );
      claimed = true;
    })();

    if (!claimed && !req.authUser!.isAdmin) {
      res.status(403).json({ error: 'An administrator account already exists.' });
      return;
    }

    const row = db
      .prepare('SELECT id, username, email, email_verified, is_admin, created_at FROM users WHERE id = ?')
      .get(req.authUser!.id) as Pick<UserRow, 'id' | 'username' | 'email' | 'email_verified' | 'is_admin' | 'created_at'>;

    res.json({
      user: {
        id: row.id,
        username: row.username,
        email: row.email,
        emailVerified: Boolean(row.email_verified),
        isAdmin: isUserAdmin(row),
        createdAt: row.created_at,
      },
    });
  });

  // Admin: Validate and sanitize uploaded .svg file
  app.post('/api/admin/badges/upload-svg', uploadLimiter, requireAdmin, (req: AuthedRequest, res) => {
    svgUploadMiddleware(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'SVG upload failed.' });
        return;
      }
      if (!req.file || !req.file.buffer) {
        res.status(400).json({ error: 'No SVG file uploaded.' });
        return;
      }
      const rawSvg = req.file.buffer.toString('utf8');
      const check = validateAndSanitizeSvg(rawSvg);
      if (!check.valid || !check.svg) {
        res.status(400).json({ error: check.error || 'Invalid SVG file.' });
        return;
      }
      res.json({ svgIcon: check.svg });
    });
  });

  // Admin: List all badges
  app.get('/api/admin/badges', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT b.*, COUNT(ub.id) AS awarded_count
         FROM badges b
         LEFT JOIN user_badges ub ON ub.badge_id = b.id
         GROUP BY b.id
         ORDER BY b.sort_order ASC, b.created_at ASC, b.name ASC`
      )
      .all() as Array<BadgeRow & { awarded_count: number }>;

    res.json({
      badges: rows.map(serializeBadge),
    });
  });

  // Admin: Create a new badge
  app.post('/api/admin/badges', requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 48) : '';
    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Badge name must be at least 2 characters.' });
      return;
    }

    const rawId = typeof body.id === 'string' && body.id.trim() ? body.id : name;
    const idCheck = validateBadgeId(rawId);
    if (!idCheck.valid) {
      res.status(400).json({ error: idCheck.error });
      return;
    }

    const existing = db.prepare('SELECT id FROM badges WHERE id = ?').get(idCheck.normalized);
    if (existing) {
      res.status(409).json({ error: `A badge with ID "${idCheck.normalized}" already exists.` });
      return;
    }

    const svgCheck = validateAndSanitizeSvg(body.svgIcon);
    if (!svgCheck.valid || !svgCheck.svg) {
      res.status(400).json({ error: svgCheck.error || 'A valid SVG icon is required.' });
      return;
    }

    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 240) : '';
    const requirement =
      typeof body.requirement === 'string' ? body.requirement.trim().slice(0, 240) : '';
    const actionLabel =
      typeof body.actionLabel === 'string' ? body.actionLabel.trim().slice(0, 32) : '';
    const rawActionUrl =
      body.actionUrl !== undefined ? sanitizeUrl(body.actionUrl, true) : '';
    if (rawActionUrl === null) {
      res.status(400).json({ error: 'Action URL must use https:// or http://.' });
      return;
    }
    const rawRule = typeof body.awardRule === 'string' ? body.awardRule.trim() : 'manual';
    const awardRule = ALLOWED_AWARD_RULES.has(rawRule) ? rawRule : 'manual';
    const awardText =
      typeof body.awardText === 'string' ? body.awardText.trim().slice(0, 160) : '';
    const rawCat = typeof body.category === 'string' ? body.category.trim().toLowerCase() : 'general';
    const category = ALLOWED_BADGE_CATEGORIES.has(rawCat) ? rawCat : 'general';
    const color =
      typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color.trim())
        ? body.color.trim().toUpperCase()
        : '#168BFF';

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO badges
       (id, name, description, requirement, action_label, action_url, award_rule, award_text, svg_icon, category, color, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 100, ?, ?)`
    ).run(
      idCheck.normalized,
      name,
      description,
      requirement,
      actionLabel,
      rawActionUrl,
      awardRule,
      awardText,
      svgCheck.svg,
      category,
      color,
      now,
      now
    );

    const created = db.prepare('SELECT * FROM badges WHERE id = ?').get(idCheck.normalized) as BadgeRow;
    res.status(201).json({
      badge: serializeBadge({ ...created, awarded_count: 0 }),
    });
  });

  // Admin: Edit an existing badge
  app.put('/api/admin/badges/:id', requireAdmin, (req, res) => {
    const idCheck = validateBadgeId(req.params.id);
    if (!idCheck.valid) {
      res.status(400).json({ error: idCheck.error });
      return;
    }

    const existing = db.prepare('SELECT * FROM badges WHERE id = ?').get(idCheck.normalized) as BadgeRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Badge not found.' });
      return;
    }

    const body = req.body ?? {};
    const name =
      typeof body.name === 'string' ? body.name.trim().slice(0, 48) : existing.name;
    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Badge name must be at least 2 characters.' });
      return;
    }

    let svgIcon = existing.svg_icon;
    if (body.svgIcon !== undefined) {
      const svgCheck = validateAndSanitizeSvg(body.svgIcon);
      if (!svgCheck.valid || !svgCheck.svg) {
        res.status(400).json({ error: svgCheck.error || 'Invalid SVG icon.' });
        return;
      }
      svgIcon = svgCheck.svg;
    }

    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 240) : existing.description;
    const requirement =
      typeof body.requirement === 'string' ? body.requirement.trim().slice(0, 240) : existing.requirement;
    const actionLabel =
      typeof body.actionLabel === 'string' ? body.actionLabel.trim().slice(0, 32) : existing.action_label;
    const actionUrl =
      body.actionUrl !== undefined ? sanitizeUrl(body.actionUrl, true) : existing.action_url;
    if (actionUrl === null) {
      res.status(400).json({ error: 'Action URL must use https:// or http://.' });
      return;
    }
    const awardRule =
      typeof body.awardRule === 'string' && ALLOWED_AWARD_RULES.has(body.awardRule.trim())
        ? body.awardRule.trim()
        : existing.award_rule;
    const awardText =
      typeof body.awardText === 'string' ? body.awardText.trim().slice(0, 160) : existing.award_text;
    const rawCat =
      typeof body.category === 'string' ? body.category.trim().toLowerCase() : existing.category;
    const category = ALLOWED_BADGE_CATEGORIES.has(rawCat) ? rawCat : existing.category;
    const color =
      typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color.trim())
        ? body.color.trim().toUpperCase()
        : existing.color;

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE badges
       SET name = ?, description = ?, requirement = ?, action_label = ?, action_url = ?,
           award_rule = ?, award_text = ?, svg_icon = ?, category = ?, color = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      name,
      description,
      requirement,
      actionLabel,
      actionUrl,
      awardRule,
      awardText,
      svgIcon,
      category,
      color,
      now,
      existing.id
    );

    const updated = db
      .prepare(
        `SELECT b.*, COUNT(ub.id) AS awarded_count
         FROM badges b
         LEFT JOIN user_badges ub ON ub.badge_id = b.id
         WHERE b.id = ?
         GROUP BY b.id`
      )
      .get(existing.id) as BadgeRow & { awarded_count: number };

    res.json({ badge: serializeBadge(updated) });
  });

  // Admin: Delete a badge
  app.delete('/api/admin/badges/:id', requireAdmin, (req, res) => {
    const idCheck = validateBadgeId(req.params.id);
    if (!idCheck.valid) {
      res.status(400).json({ error: idCheck.error });
      return;
    }

    const result = db.prepare('DELETE FROM badges WHERE id = ?').run(idCheck.normalized);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Badge not found.' });
      return;
    }
    res.json({ success: true });
  });

  // Admin: Search users and inspect their roles, entitlements, and awarded badges
  app.get('/api/admin/users', requireAdmin, (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const likePattern = `%${rawQ.replace(/[%_\\]/g, '\\$&')}%`;

    const users = (
      rawQ
        ? db
            .prepare(
              `SELECT u.id, u.username, u.email, u.email_verified, u.is_admin,
                      u.staff_role, u.helper_eligible, u.has_premium, u.creator_verified,
                      u.donated_eur, u.gifted_count, u.has_image_host, u.created_at,
                      COALESCE(p.display_name, u.username) AS display_name,
                      COALESCE(p.avatar_url, '') AS avatar_url
               FROM users u
               LEFT JOIN profiles p ON p.user_id = u.id
               WHERE LOWER(u.username) LIKE LOWER(?) ESCAPE '\\'
                  OR LOWER(u.email) LIKE LOWER(?) ESCAPE '\\'
                  OR LOWER(COALESCE(p.display_name, '')) LIKE LOWER(?) ESCAPE '\\'
               ORDER BY u.created_at DESC
               LIMIT 40`
            )
            .all(likePattern, likePattern, likePattern)
        : db
            .prepare(
              `SELECT u.id, u.username, u.email, u.email_verified, u.is_admin,
                      u.staff_role, u.helper_eligible, u.has_premium, u.creator_verified,
                      u.donated_eur, u.gifted_count, u.has_image_host, u.created_at,
                      COALESCE(p.display_name, u.username) AS display_name,
                      COALESCE(p.avatar_url, '') AS avatar_url
               FROM users u
               LEFT JOIN profiles p ON p.user_id = u.id
               ORDER BY u.created_at DESC
               LIMIT 40`
            )
            .all()
    ) as Array<
      UserRow & {
        display_name: string;
        avatar_url: string;
      }
    >;

    res.json({
      users: users.map((u) => ({
        id: u.id,
        username: u.username,
        email: u.email,
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        emailVerified: Boolean(u.email_verified),
        isAdmin: isUserAdmin(u),
        entitlements: serializeEntitlements(u),
        createdAt: u.created_at,
        badges: getAwardedBadgesForUser(u.id),
      })),
    });
  });

  // Admin: Update user role / entitlements and automatically award qualifying badges
  app.patch('/api/admin/users/:userId/entitlements', requireAdmin, (req: AuthedRequest, res) => {
    const userId = String(req.params.userId || '').trim();
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const body = req.body ?? {};
    const staffRole =
      typeof body.staffRole === 'boolean' ? (body.staffRole ? 1 : 0) : Number(existing.staff_role || 0);
    const helperEligible =
      typeof body.helperEligible === 'boolean'
        ? body.helperEligible
          ? 1
          : 0
        : Number(existing.helper_eligible || 0);
    const hasPremium =
      typeof body.hasPremium === 'boolean' ? (body.hasPremium ? 1 : 0) : Number(existing.has_premium || 0);
    const creatorVerified =
      typeof body.creatorVerified === 'boolean'
        ? body.creatorVerified
          ? 1
          : 0
        : Number(existing.creator_verified || 0);
    const hasImageHost =
      typeof body.hasImageHost === 'boolean'
        ? body.hasImageHost
          ? 1
          : 0
        : Number(existing.has_image_host || 0);

    let donatedEur = Number(existing.donated_eur || 0);
    if (body.donatedEur !== undefined) {
      const n = Number(body.donatedEur);
      if (!Number.isFinite(n) || n < 0 || n > 1000000) {
        res.status(400).json({ error: 'Invalid donation total.' });
        return;
      }
      donatedEur = Math.round(n * 100) / 100;
    }

    let giftedCount = Number(existing.gifted_count || 0);
    if (body.giftedCount !== undefined) {
      const n = Number(body.giftedCount);
      if (!Number.isFinite(n) || n < 0 || n > 10000) {
        res.status(400).json({ error: 'Invalid gift count.' });
        return;
      }
      giftedCount = Math.floor(n);
    }

    const now = new Date().toISOString();
    let newlyAwarded: string[] = [];

    db.transaction(() => {
      db.prepare(
        `UPDATE users
         SET staff_role = ?, helper_eligible = ?, has_premium = ?, creator_verified = ?,
             donated_eur = ?, gifted_count = ?, has_image_host = ?, updated_at = ?
         WHERE id = ?`
      ).run(staffRole, helperEligible, hasPremium, creatorVerified, donatedEur, giftedCount, hasImageHost, now, userId);

      newlyAwarded = syncAutomaticBadgesForUser(userId, req.authUser!.id);
    })();

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow;
    res.json({
      userId,
      entitlements: serializeEntitlements(updated),
      newlyAwarded,
      badges: getAwardedBadgesForUser(userId),
      message:
        newlyAwarded.length > 0
          ? `Updated roles and automatically awarded ${newlyAwarded.length} qualifying badge(s).`
          : 'User roles and entitlements updated.',
    });
  });

  // Admin: List pending and recent badge verification/payment requests
  app.get('/api/admin/badge-requests', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT br.*, u.username, u.email, b.name AS badge_name, b.color AS badge_color, b.award_rule
         FROM badge_requests br
         JOIN users u ON u.id = br.user_id
         JOIN badges b ON b.id = br.badge_id
         ORDER BY CASE WHEN br.status = 'pending' THEN 0 ELSE 1 END ASC, br.created_at DESC
         LIMIT 60`
      )
      .all() as Array<
      BadgeRequestRow & {
        username: string;
        email: string;
        badge_name: string;
        badge_color: string;
        award_rule: string;
      }
    >;

    res.json({
      requests: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        username: r.username,
        email: r.email,
        badgeId: r.badge_id,
        badgeName: r.badge_name,
        badgeColor: r.badge_color,
        awardRule: r.award_rule,
        requestType: r.request_type,
        amountEur: Number(r.amount_eur || 0),
        recipientUsername: r.recipient_username,
        giftProduct: r.gift_product,
        notes: r.notes,
        status: r.status,
        reviewedBy: r.reviewed_by,
        reviewedAt: r.reviewed_at,
        createdAt: r.created_at,
      })),
    });
  });

  // Admin: Confirm payment / donation / gift / verification request -> triggers automatic badge award
  app.post('/api/admin/badge-requests/:id/confirm', requireAdmin, (req: AuthedRequest, res) => {
    const reqId = String(req.params.id || '').trim();
    const row = db.prepare('SELECT * FROM badge_requests WHERE id = ?').get(reqId) as BadgeRequestRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    if (row.status === 'confirmed') {
      res.status(409).json({ error: 'This request has already been confirmed.' });
      return;
    }

    const now = new Date().toISOString();
    let awarded: string[] = [];

    db.transaction(() => {
      db.prepare(
        "UPDATE badge_requests SET status = 'confirmed', reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?"
      ).run(req.authUser!.id, now, now, row.id);

      if (row.request_type === 'helper_eligibility') {
        db.prepare('UPDATE users SET helper_eligible = 1, updated_at = ? WHERE id = ?').run(now, row.user_id);
      } else if (row.request_type === 'premium_purchase') {
        db.prepare('UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?').run(now, row.user_id);
      } else if (row.request_type === 'verified_approval') {
        db.prepare('UPDATE users SET creator_verified = 1, updated_at = ? WHERE id = ?').run(now, row.user_id);
      } else if (row.request_type === 'donor_threshold') {
        db.prepare('UPDATE users SET donated_eur = donated_eur + ?, updated_at = ? WHERE id = ?').run(
          Number(row.amount_eur || 0),
          now,
          row.user_id
        );
      } else if (row.request_type === 'gift_confirmation') {
        db.prepare('UPDATE users SET gifted_count = gifted_count + 1, updated_at = ? WHERE id = ?').run(
          now,
          row.user_id
        );
        if (row.recipient_username) {
          const rec = db
            .prepare('SELECT id FROM users WHERE username = ?')
            .get(row.recipient_username) as { id: string } | undefined;
          if (rec) {
            if (row.gift_product === 'image-host') {
              db.prepare('UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?').run(now, rec.id);
            } else {
              db.prepare('UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?').run(now, rec.id);
            }
            syncAutomaticBadgesForUser(rec.id, req.authUser!.id);
          }
        }
      } else if (row.request_type === 'image_host_purchase') {
        db.prepare('UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?').run(now, row.user_id);
      } else {
        db.prepare(
          `INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, awarded_by, awarded_at)
           VALUES (?, ?, ?, ?, ?)`
        ).run(crypto.randomUUID(), row.user_id, row.badge_id, req.authUser!.id, now);
      }

      awarded = syncAutomaticBadgesForUser(row.user_id, req.authUser!.id);
    })();

    res.json({
      success: true,
      awardedBadges: awarded,
      message: 'Request confirmed and qualifying badges awarded automatically.',
    });
  });

  app.post('/api/admin/badge-requests/:id/reject', requireAdmin, (req: AuthedRequest, res) => {
    const reqId = String(req.params.id || '').trim();
    const row = db.prepare('SELECT id, status FROM badge_requests WHERE id = ?').get(reqId) as
      | { id: string; status: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(
      "UPDATE badge_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?"
    ).run(req.authUser!.id, now, now, row.id);

    res.json({ success: true, message: 'Request rejected.' });
  });

  // Admin: Award a badge to a user (prevents duplicate assignments)
  app.post('/api/admin/users/:userId/badges', requireAdmin, (req: AuthedRequest, res) => {
    const userId = String(req.params.userId || '').trim();
    const idCheck = validateBadgeId(req.body?.badgeId);
    if (!userId || !idCheck.valid) {
      res.status(400).json({ error: idCheck.error || 'Valid userId and badgeId are required.' });
      return;
    }

    const targetUser = db.prepare('SELECT id, username FROM users WHERE id = ?').get(userId) as
      | { id: string; username: string }
      | undefined;
    if (!targetUser) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const badge = db.prepare('SELECT * FROM badges WHERE id = ?').get(idCheck.normalized) as BadgeRow | undefined;
    if (!badge) {
      res.status(404).json({ error: 'Badge not found.' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?')
      .get(targetUser.id, badge.id);
    if (existing) {
      res.status(409).json({ error: `@${targetUser.username} already has the "${badge.name}" badge.` });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO user_badges (id, user_id, badge_id, awarded_by, awarded_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), targetUser.id, badge.id, req.authUser!.id, now);

    res.status(201).json({
      userId: targetUser.id,
      badge: {
        ...serializeBadge(badge),
        awardedAt: now,
      },
      badges: getAwardedBadgesForUser(targetUser.id),
    });
  });

  // Admin: Revoke a badge from a user
  app.delete('/api/admin/users/:userId/badges/:badgeId', requireAdmin, (req, res) => {
    const userId = String(req.params.userId || '').trim();
    const idCheck = validateBadgeId(req.params.badgeId);
    if (!userId || !idCheck.valid) {
      res.status(400).json({ error: 'Valid userId and badgeId are required.' });
      return;
    }

    const result = db
      .prepare('DELETE FROM user_badges WHERE user_id = ? AND badge_id = ?')
      .run(userId, idCheck.normalized);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Badge assignment not found.' });
      return;
    }

    res.json({
      success: true,
      userId,
      badges: getAwardedBadgesForUser(userId),
    });
  });

  // Public: Featured / published profiles directory (real DB profiles only)
  app.get('/api/profiles/featured', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT u.username, u.email_verified, p.display_name, p.bio, p.avatar_url, p.accent_color, p.views_count
         FROM users u
         JOIN profiles p ON p.user_id = u.id
         WHERE p.is_published = 1
         ORDER BY p.views_count DESC, u.created_at DESC
         LIMIT 12`
      )
      .all() as Array<{
      username: string;
      email_verified: number;
      display_name: string;
      bio: string;
      avatar_url: string;
      accent_color: string;
      views_count: number;
    }>;

    res.json({
      profiles: rows.map((r) => ({
        username: r.username,
        emailVerified: Boolean(r.email_verified),
        displayName: r.display_name,
        bio: r.bio,
        avatarUrl: r.avatar_url,
        accentColor: r.accent_color,
        viewsCount: r.views_count,
      })),
    });
  });

  // Public: Fetch single profile by username
  app.get('/api/profiles/:username', (req: AuthedRequest, res) => {
    const check = validateUsername(req.params.username);
    if (!check.valid) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const user = db
      .prepare('SELECT id, username, email_verified, created_at FROM users WHERE username = ?')
      .get(check.normalized) as Pick<UserRow, 'id' | 'username' | 'email_verified' | 'created_at'> | undefined;

    if (!user) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id) as ProfileRow | undefined;
    if (!profile) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const viewer = resolveOptionalUser(req);
    const isOwner = viewer?.id === user.id;

    if (!profile.is_published && !isOwner) {
      res.status(404).json({ error: 'Profile is currently private.' });
      return;
    }

    const socialLinks = db
      .prepare('SELECT * FROM social_links WHERE user_id = ? AND enabled = 1 ORDER BY sort_order ASC')
      .all(user.id) as SocialLinkRow[];
    const customButtons = db
      .prepare('SELECT * FROM custom_buttons WHERE user_id = ? AND enabled = 1 ORDER BY sort_order ASC')
      .all(user.id) as CustomButtonRow[];
    const badges = getAwardedBadgesForUser(user.id);

    res.json({
      isOwnerPreview: isOwner && !profile.is_published,
      profile: serializeProfile(user, profile),
      socialLinks: socialLinks.map(serializeSocialLink),
      customButtons: customButtons.map(serializeCustomButton),
      badges,
    });
  });

  // Public: Record real view
  app.post('/api/profiles/:username/view', publicEventLimiter, (req: AuthedRequest, res) => {
    const check = validateUsername(req.params.username);
    if (!check.valid) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT u.id, p.is_published, p.views_count
         FROM users u JOIN profiles p ON p.user_id = u.id
         WHERE u.username = ?`
      )
      .get(check.normalized) as { id: string; is_published: number; views_count: number } | undefined;

    if (!row || !row.is_published) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const viewer = resolveOptionalUser(req);
    if (viewer?.id === row.id) {
      // Don't inflate view counts when owner previews their own page
      res.json({ viewsCount: row.views_count, counted: false });
      return;
    }

    const now = new Date().toISOString();
    const referrer = normalizeReferrer(req.body?.referrer || req.get('referer'));
    const deviceType = detectDeviceType(req.get('user-agent'));

    db.transaction(() => {
      db.prepare('UPDATE profiles SET views_count = views_count + 1 WHERE user_id = ?').run(row.id);
      db.prepare(
        `INSERT INTO analytics_events (user_id, event_type, target_id, target_label, referrer, device_type, created_at)
         VALUES (?, 'view', '', '', ?, ?, ?)`
      ).run(row.id, referrer, deviceType, now);
    })();

    res.json({ viewsCount: row.views_count + 1, counted: true });
  });

  // Public: Record real social or custom button click
  app.post('/api/profiles/:username/click', publicEventLimiter, (req, res) => {
    const check = validateUsername(req.params.username);
    if (!check.valid) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const { type, id } = req.body ?? {};
    if ((type !== 'social' && type !== 'button') || typeof id !== 'string' || !id) {
      res.status(400).json({ error: 'Invalid click target.' });
      return;
    }

    const user = db.prepare('SELECT id FROM users WHERE username = ?').get(check.normalized) as
      | { id: string }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const now = new Date().toISOString();
    const referrer = normalizeReferrer(req.body?.referrer || req.get('referer'));
    const deviceType = detectDeviceType(req.get('user-agent'));

    if (type === 'social') {
      const link = db
        .prepare('SELECT id, platform, label FROM social_links WHERE id = ? AND user_id = ?')
        .get(id, user.id) as { id: string; platform: string; label: string } | undefined;
      if (!link) {
        res.status(404).json({ error: 'Link not found.' });
        return;
      }
      db.transaction(() => {
        db.prepare('UPDATE social_links SET clicks_count = clicks_count + 1 WHERE id = ?').run(link.id);
        db.prepare(
          `INSERT INTO analytics_events (user_id, event_type, target_id, target_label, referrer, device_type, created_at)
           VALUES (?, 'social_click', ?, ?, ?, ?, ?)`
        ).run(user.id, link.id, link.label || link.platform, referrer, deviceType, now);
      })();
      res.json({ recorded: true });
      return;
    }

    const btn = db
      .prepare('SELECT id, title FROM custom_buttons WHERE id = ? AND user_id = ?')
      .get(id, user.id) as { id: string; title: string } | undefined;
    if (!btn) {
      res.status(404).json({ error: 'Button not found.' });
      return;
    }
    db.transaction(() => {
      db.prepare('UPDATE custom_buttons SET clicks_count = clicks_count + 1 WHERE id = ?').run(btn.id);
      db.prepare(
        `INSERT INTO analytics_events (user_id, event_type, target_id, target_label, referrer, device_type, created_at)
         VALUES (?, 'button_click', ?, ?, ?, ?, ?)`
      ).run(user.id, btn.id, btn.title, referrer, deviceType, now);
    })();
    res.json({ recorded: true });
  });

  if (options?.serveFrontend !== false) {
    const staticOptions = {
      index: false as const,
      fallthrough: true,
      setHeaders: (res: Response, filePath: string) => {
        if (filePath.endsWith(`${path.sep}index.html`)) {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    };

    const staticHandlers = new Map<string, express.RequestHandler>();

    app.use((req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }

      const frontendDistDir = resolveFrontendDistDir();
      if (!frontendDistDir) {
        next();
        return;
      }

      let handler = staticHandlers.get(frontendDistDir);
      if (!handler) {
        handler = express.static(frontendDistDir, staticOptions);
        staticHandlers.set(frontendDistDir, handler);
      }

      handler(req, res, next);
    });

    // SPA fallback: serve index.html strictly for extensionless frontend routes
    app.get('*', (req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }

      if (
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/src/assets/') ||
        path.posix.extname(req.path) !== ''
      ) {
        res.status(404).type('text/plain').send('Not Found');
        return;
      }

      const frontendDistDir = resolveFrontendDistDir();
      const indexFile = frontendDistDir ? path.join(frontendDistDir, 'index.html') : null;
      if (!indexFile || !fs.existsSync(indexFile)) {
        res.status(404).type('text/plain').send('Frontend build not found.');
        return;
      }

      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexFile);
    });
  }

  return app;
}
