import crypto from 'crypto';
import fs from 'fs';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import path from 'path';
import Stripe from 'stripe';
import { GoogleGenAI } from '@google/genai';
import { config } from './config';
import { categorizeAvatarDecoration } from './avatar-decoration-categories';
import { sanitizeProfileCss } from './profile-css';
import {
  AccountStatus,
  AdminSettingsRow,
  AuditLogRow,
  BadgeRequestRow,
  BadgeRow,
  CustomButtonRow,
  db,
  GiveawayWinnerRow,
  ProfileRow,
  SiteContentRow,
  SocialLinkRow,
  UserRole,
  UserRow,
} from './db';
import { getSmtpStatus, sendPasswordResetEmail, sendVerificationCodeEmail, verifySmtpConnection } from './mailer';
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
    role: UserRole;
    accountStatus: AccountStatus;
    sessionId: string;
    authSource: 'bearer' | 'cookie';
  };
}

function resolveUserRole(row: { id?: string; email: string; role?: string; is_admin?: number; staff_role?: number }): UserRole {
  if (row.id && config.ownerUserIds.includes(row.id)) return 'owner';
  const emailLower = (row.email || '').toLowerCase();
  const adminIdx = config.adminEmails.indexOf(emailLower);
  if (adminIdx === 0) return 'owner';
  if (adminIdx > 0) return 'admin';

  if (row.role === 'owner' || row.role === 'admin' || row.role === 'staff' || row.role === 'user') {
    return row.role;
  }
  if (row.is_admin) return 'admin';
  if (row.staff_role) return 'staff';
  return 'user';
}

function isUserAdmin(row: { email: string; role?: string; is_admin?: number; staff_role?: number }): boolean {
  const role = resolveUserRole(row);
  return role === 'owner' || role === 'admin';
}

function getActiveOwnerUsers(): Array<
  Pick<UserRow, 'id' | 'username' | 'email' | 'role' | 'is_admin' | 'staff_role' | 'account_status'>
> {
  const candidates = db
    .prepare(
      `SELECT id, username, email, role, is_admin, staff_role, account_status
       FROM users
       WHERE account_status = 'active'`
    )
    .all() as Array<
    Pick<UserRow, 'id' | 'username' | 'email' | 'role' | 'is_admin' | 'staff_role' | 'account_status'>
  >;

  return candidates.filter((u) => resolveUserRole(u) === 'owner');
}

function isProtectedAdminIdentity(row: {
  email?: string;
  role?: string;
  is_admin?: number;
  staff_role?: number;
}): boolean {
  const emailLower = (row.email || '').trim().toLowerCase();
  if (emailLower && config.adminEmails.includes(emailLower)) {
    return true;
  }
  return resolveUserRole({ email: emailLower, role: row.role, is_admin: row.is_admin, staff_role: row.staff_role }) === 'owner';
}

function serializeAuthUser(row: {
  id: string;
  account_number?: number;
  username: string;
  email: string;
  email_verified: number;
  role?: string;
  is_admin?: number;
  staff_role?: number;
  account_status?: string;
  created_at: string;
}) {
  const role = resolveUserRole(row);
  return {
    id: row.id,
    accountNumber: row.account_number ?? null,
    username: row.username,
    email: row.email,
    emailVerified: Boolean(row.email_verified),
    isAdmin: role === 'owner' || role === 'admin',
    role,
    accountStatus: (row.account_status === 'suspended' ? 'suspended' : 'active') as AccountStatus,
    createdAt: row.created_at,
    hasOwnerBadge: hasConfiguredOwnerBadge(row.id),
  };
}

function recordAuditLog(params: {
  action: string;
  actor: { id: string; username: string; role: UserRole };
  targetUserId?: string;
  targetUsername?: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}): void {
  db.prepare(
    `INSERT INTO audit_logs
     (id, action, actor_user_id, actor_username, actor_role, target_user_id, target_username, reason, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    params.action,
    params.actor.id,
    params.actor.username,
    params.actor.role,
    params.targetUserId || '',
    params.targetUsername || '',
    (params.reason || '').trim().slice(0, 300),
    JSON.stringify(params.metadata || {}),
    new Date().toISOString()
  );
}

function refreshExpiredPremiumIfNeeded(userId?: string): void {
  const now = new Date().toISOString();
  const expiredRows = (
    userId
      ? db
          .prepare(
            "SELECT id FROM users WHERE id = ? AND has_premium = 1 AND premium_expires_at IS NOT NULL AND premium_expires_at != '' AND premium_expires_at <= ?"
          )
          .all(userId, now)
      : db
          .prepare(
            "SELECT id FROM users WHERE has_premium = 1 AND premium_expires_at IS NOT NULL AND premium_expires_at != '' AND premium_expires_at <= ?"
          )
          .all(now)
  ) as Array<{ id: string }>;

  if (expiredRows.length === 0) return;

  db.transaction(() => {
    for (const row of expiredRows) {
      db.prepare('UPDATE users SET has_premium = 0, premium_expires_at = NULL, updated_at = ? WHERE id = ?').run(
        now,
        row.id
      );
      db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = 'premium'").run(row.id);
    }
  })();
}

function getAdminSettings(): AdminSettingsRow {
  const row = db.prepare("SELECT * FROM admin_settings WHERE id = 'global'").get() as AdminSettingsRow | undefined;
  if (row) return row;
  return {
    id: 'global',
    registrations_enabled: 1,
    giveaways_enabled: 1,
    site_banners_enabled: 1,
    staff_moderation_enabled: 1,
    maintenance_mode: 0,
    maintenance_message: 'Vexra is currently undergoing scheduled maintenance.',
    updated_by: '',
    updated_at: new Date().toISOString(),
  };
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
    'SameSite=Lax',
    `Max-Age=${60 * 60 * 24 * 7}`,
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function setDiscordStateCookie(res: Response, req: Request, value: string): void {
  const secure = req.secure || req.get('x-forwarded-proto') === 'https';
  const parts = [`vexra_discord_state=${encodeURIComponent(value)}`, 'Path=/api/auth/discord', 'HttpOnly', 'SameSite=Lax', 'Max-Age=600'];
  if (secure) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}
function clearDiscordStateCookie(res: Response, req: Request): void {
  const secure = req.secure || req.get('x-forwarded-proto') === 'https';
  const parts = ['vexra_discord_state=', 'Path=/api/auth/discord', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}
function signDiscordState(payload: string): string {
  return crypto.createHmac('sha256', config.jwtSecret).update(payload).digest('hex');
}

function clearSessionCookie(res: Response, req: Request): void {
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  const parts = ['vexra_session=', 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps) parts.push('Secure');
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
      `SELECT s.id AS session_id, s.expires_at, s.last_seen_at, u.id, u.username, u.email, u.email_verified,
              u.is_admin, u.role, u.staff_role, u.account_status
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.token_hash = ?`
    )
    .get(payload.sid, tokenHash) as
    | {
        session_id: string;
        expires_at: string;
        last_seen_at: string;
        id: string;
        username: string;
        email: string;
        email_verified: number;
        is_admin: number;
        role: string;
        staff_role: number;
        account_status: string;
      }
    | undefined;

  if (!row) return undefined;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
    return undefined;
  }
  if (row.account_status === 'suspended') {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
    return undefined;
  }

  const activityNow = new Date().toISOString();
  if (!row.last_seen_at || Date.parse(row.last_seen_at) <= Date.now() - 60_000) {
    db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(activityNow, row.session_id);
  }

  const role = resolveUserRole(row);

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    emailVerified: Boolean(row.email_verified),
    isAdmin: role === 'owner' || role === 'admin',
    role,
    accountStatus: 'active',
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

function hasConfiguredOwnerBadge(userId: string | undefined): boolean {
  // A stale or manually inserted Owner badge must never grant administrative access.
  // Both the configured server identity and its reserved badge are required.
  if (!userId || !config.ownerUserIds.includes(userId)) return false;
  return Boolean(
    db.prepare("SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id = 'owner' LIMIT 1").get(userId)
  );
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!hasConfiguredOwnerBadge(req.authUser?.id)) {
      res.status(403).json({ error: 'VEXRA Owner badge required.' });
      return;
    }
    next();
  });
}

function requireOwner(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!hasConfiguredOwnerBadge(req.authUser?.id)) {
      res.status(403).json({ error: 'VEXRA Owner badge required.' });
      return;
    }
    next();
  });
}

function requireStaffModeration(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    const role = req.authUser?.role;
    if (role !== 'owner' && role !== 'admin' && role !== 'staff') {
      res.status(403).json({ error: 'Staff moderation permissions required.' });
      return;
    }
    if (role === 'staff' && !getAdminSettings().staff_moderation_enabled) {
      res.status(403).json({ error: 'Staff moderation is currently disabled in admin settings.' });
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
    avatarDecorationUrl: profile.avatar_decoration_url || '',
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
    customCss: profile.custom_css || '',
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
  premiumExpiresAt: string | null;
  creatorVerified: boolean;
  donatedEur: number;
  giftedCount: number;
  hasImageHost: boolean;
}

function serializeEntitlements(row: Partial<UserRow>): UserEntitlements {
  const expiresAt = row.premium_expires_at ? String(row.premium_expires_at) : null;
  const expired = Boolean(expiresAt && expiresAt <= new Date().toISOString());
  return {
    staffRole: Boolean(row.staff_role),
    helperEligible: Boolean(row.helper_eligible),
    hasPremium: Boolean(row.has_premium) && !expired,
    premiumExpiresAt: expired ? null : expiresAt,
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
      `SELECT id, staff_role, helper_eligible, has_premium, premium_expires_at, creator_verified, donated_eur, gifted_count, has_image_host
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

function fulfillShopOrder(orderId: string, userId: string, now: string): 'completed' | 'pending_delivery' {
  const order = db.prepare('SELECT * FROM shop_orders WHERE id = ? AND user_id = ?').get(orderId, userId) as {
    id: string; reward_type: string; reward_config_json: string; status: string;
  } | undefined;
  if (!order) throw new Error('Shop order not found for the purchasing account.');
  if (order.status === 'completed' || order.status === 'pending_delivery' || order.status === 'paid') {
    return order.status === 'pending_delivery' ? 'pending_delivery' : 'completed';
  }

  const reward = JSON.parse(order.reward_config_json || '{}') as Record<string, unknown>;
  let status: 'completed' | 'pending_delivery' = 'completed';
  if (order.reward_type === 'premium') {
    const durationDays = Number(reward.durationDays ?? 0);
    if (!Number.isSafeInteger(durationDays) || durationDays < 0 || durationDays > 3650) throw new Error('Invalid Premium reward configuration.');
    if (durationDays === 0) {
      db.prepare('UPDATE users SET has_premium = 1, premium_expires_at = NULL, updated_at = ? WHERE id = ?').run(now, userId);
    } else {
      const current = db.prepare('SELECT has_premium, premium_expires_at FROM users WHERE id = ?').get(userId) as { has_premium: number; premium_expires_at: string | null } | undefined;
      if (!(Number(current?.has_premium || 0) === 1 && !current?.premium_expires_at)) {
        const currentExpiry = current?.premium_expires_at ? new Date(current.premium_expires_at).getTime() : 0;
        const start = Math.max(Date.now(), Number.isFinite(currentExpiry) ? currentExpiry : 0);
        const expiresAt = new Date(start + durationDays * 86400000).toISOString();
        db.prepare('UPDATE users SET has_premium = 1, premium_expires_at = ?, updated_at = ? WHERE id = ?').run(expiresAt, now, userId);
      }
    }
  } else if (order.reward_type === 'tokens') {
    const tokens = Number(reward.tokens);
    if (!Number.isSafeInteger(tokens) || tokens < 1 || tokens > 1000000) throw new Error('Invalid Tokens reward configuration.');
    db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(userId, now);
    const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(userId) as { balance: number };
    const balance = Number(wallet.balance) + tokens;
    db.prepare('UPDATE token_wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(balance, now, userId);
    db.prepare("INSERT INTO token_transactions (id, user_id, amount, balance_after, type, reference_id, description, created_at) VALUES (?, ?, ?, ?, 'purchase', ?, ?, ?)")
      .run(crypto.randomUUID(), userId, tokens, balance, `shop-reward:${order.id}`, `Shop reward: ${tokens} VEXRA Tokens`, now);
  } else if (order.reward_type === 'image-host') {
    db.prepare('UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?').run(now, userId);
  } else if (order.reward_type === 'badge') {
    const badgeId = typeof reward.badgeId === 'string' ? reward.badgeId : '';
    if (!badgeId || !db.prepare('SELECT id FROM badges WHERE id = ?').get(badgeId)) throw new Error('The configured badge no longer exists.');
    db.prepare('INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, awarded_by, awarded_at) VALUES (?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), userId, badgeId, 'shop_order', now);
  } else {
    status = 'pending_delivery';
  }

  db.prepare('UPDATE shop_orders SET status = ?, updated_at = ? WHERE id = ?').run(status, now, order.id);
  syncAutomaticBadgesForUser(userId, 'shop_order');
  return status;
}

type StripePaidProduct = 'premium' | 'image-host' | 'tokens' | 'shop-product';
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
  if (session.metadata?.product === 'shop-product') {
    const orderId = String(session.metadata?.shopOrderId || '');
    const order = db.prepare('SELECT id, user_id, payment_method FROM shop_orders WHERE id = ?').get(orderId) as
      { id: string; user_id: string; payment_method: string } | undefined;
    const userId = String(session.metadata?.vexraUserId || session.client_reference_id || '');
    return order && order.user_id === userId && order.payment_method === 'stripe' ? 'shop-product' : null;
  }
  if (session.metadata?.product === 'tokens') {
    const packId = String(session.metadata?.tokenPackId || '');
    return config.tokenPacks.some((pack) => pack.id === packId) ? 'tokens' : null;
  }
  return normalizePaidStripeProduct(session.metadata?.product) ||
    normalizePaidStripeProduct(session.metadata?.badgeId);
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
      db.prepare('UPDATE users SET has_premium = 1, premium_expires_at = NULL, updated_at = ? WHERE id = ?').run(
        now,
        user.id
      );
    } else if (product === 'image-host') {
      db.prepare('UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?').run(now, user.id);
    } else if (product === 'tokens') {
      const packId = String(session.metadata?.tokenPackId || '');
      const pack = config.tokenPacks.find((candidate) => candidate.id === packId);
      if (!pack || !Number.isSafeInteger(pack.tokens) || pack.tokens <= 0 ||
          !Number.isSafeInteger(pack.priceCents) || pack.priceCents <= 0 ||
          currency !== 'eur' || amountTotal !== pack.priceCents || session.payment_status !== 'paid') {
        throw new Error('Token checkout amount, currency, or package does not match the server catalog.');
      }
      const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(user.id) as { balance: number } | undefined;
      const balance = Number(wallet?.balance || 0) + pack.tokens;
      db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(user.id, now);
      db.prepare('UPDATE token_wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(balance, now, user.id);
      db.prepare(
        "INSERT INTO token_transactions (id, user_id, amount, balance_after, type, reference_id, description, created_at) VALUES (?, ?, ?, ?, 'purchase', ?, ?, ?)"
      ).run(crypto.randomUUID(), user.id, pack.tokens, balance, session.id, `Purchased ${pack.tokens} VEXRA Tokens`, now);
    } else if (product === 'shop-product') {
      const orderId = String(session.metadata?.shopOrderId || '');
      const order = db.prepare('SELECT * FROM shop_orders WHERE id = ? AND user_id = ?').get(orderId, user.id) as {
        id: string; payment_method: string; stripe_session_id: string | null; amount_paid: number; currency: string; status: string;
      } | undefined;
      if (!order || order.payment_method !== 'stripe' || order.stripe_session_id !== session.id ||
          order.amount_paid !== amountTotal || order.currency.toLowerCase() !== currency ||
          currency !== 'eur' || session.payment_status !== 'paid') {
        throw new Error('Shop order payment does not match the stored product price and checkout session.');
      }
      fulfillShopOrder(order.id, user.id, now);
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
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.secure || req.get('x-forwarded-proto') === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    }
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
  app.get('/api/auth/discord/status', requireAuth, (req: AuthedRequest, res) => {
    const row = db.prepare('SELECT discord_id, discord_username FROM users WHERE id = ?').get(req.authUser!.id) as
      | { discord_id: string | null; discord_username: string } | undefined;
    res.json({ connected: Boolean(row?.discord_id), username: row?.discord_username || '' });
  });
  app.get('/api/auth/discord/start', requireAuth, (req: AuthedRequest, res) => {
    if (!config.discordClientId) { res.status(503).json({ error: 'Discord OAuth is not configured.' }); return; }
    const expires = Date.now() + 10 * 60 * 1000;
    const payload = JSON.stringify({ userId: req.authUser!.id, expires, nonce: crypto.randomBytes(24).toString('hex') });
    const encoded = Buffer.from(payload).toString('base64url');
    setDiscordStateCookie(res, req, `${encoded}.${signDiscordState(encoded)}`);
    const authorize = new URL('https://discord.com/oauth2/authorize');
    authorize.searchParams.set('client_id', config.discordClientId);
    authorize.searchParams.set('redirect_uri', config.discordRedirectUri);
    authorize.searchParams.set('response_type', 'code');
    authorize.searchParams.set('scope', 'identify');
    authorize.searchParams.set('state', encoded);
    res.json({ url: authorize.toString() });
  });
  const discordOAuthLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });
  app.get('/api/auth/discord/callback', discordOAuthLimiter, async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const saved = parseCookies(req.headers.cookie).vexra_discord_state || '';
    clearDiscordStateCookie(res, req);
    const separator = saved.lastIndexOf('.');
    if (!code || !state || separator < 1) { res.redirect(`${config.frontendUrl || config.appUrl}/dashboard?discord=error`); return; }
    const encoded = saved.slice(0, separator), signature = saved.slice(separator + 1), expected = signDiscordState(encoded);
    const validSignature = signature.length === expected.length && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
    let stateData: { userId: string; expires: number } | null = null;
    try { stateData = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')); } catch { stateData = null; }
    if (!validSignature || state !== encoded || !stateData?.userId || !Number.isFinite(stateData.expires) || stateData.expires < Date.now()) {
      res.redirect(`${config.frontendUrl || config.appUrl}/dashboard?discord=error`); return;
    }
    if (!config.discordClientId || !config.discordClientSecret) { res.redirect(`${config.frontendUrl || config.appUrl}/dashboard?discord=not-configured`); return; }
    try {
      const account = db.prepare("SELECT id FROM users WHERE id = ? AND account_status = 'active'").get(stateData.userId);
      if (!account) { res.redirect(`${config.frontendUrl || config.appUrl}/login?discord=error`); return; }
      const tokenResponse = await fetch('https://discord.com/api/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: config.discordClientId, client_secret: config.discordClientSecret, grant_type: 'authorization_code', code, redirect_uri: config.discordRedirectUri }) });
      if (!tokenResponse.ok) throw new Error('Discord token exchange failed');
      const tokenData = await tokenResponse.json() as { access_token?: string; token_type?: string };
      if (!tokenData.access_token) throw new Error('Missing Discord access token');
      const userResponse = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `${tokenData.token_type || 'Bearer'} ${tokenData.access_token}` } });
      if (!userResponse.ok) throw new Error('Discord profile lookup failed');
      const discordUser = await userResponse.json() as { id?: string; username?: string; global_name?: string | null };
      if (!discordUser.id || !discordUser.username) throw new Error('Incomplete Discord profile');
      const linked = db.prepare('SELECT id FROM users WHERE discord_id = ? AND id != ?').get(discordUser.id, stateData.userId);
      if (linked) { res.redirect(`${config.frontendUrl || config.appUrl}/dashboard?discord=already-linked`); return; }
      db.prepare('UPDATE users SET discord_id = ?, discord_username = ?, updated_at = ? WHERE id = ?').run(discordUser.id, discordUser.global_name || discordUser.username, new Date().toISOString(), stateData.userId);
      res.redirect(`${config.frontendUrl || config.appUrl}/dashboard?discord=connected`);
    } catch (error) {
      console.error('[discord-oauth] Callback failed:', error instanceof Error ? error.message : 'Unknown error');
      res.redirect(`${config.frontendUrl || config.appUrl}/dashboard?discord=error`);
    }
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again shortly.' },
  });

  const socialActionLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 90,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many Social Hub actions. Please try again later.' },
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


  // Authenticated VEXRA Community API. All data is scoped to the caller's membership.
  const communityWriteLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'You are sending requests too quickly. Please wait a moment.' },
  });

  // Private VEXRA direct messages. Only the two participants can access a conversation.
  app.get('/api/community/dms', requireAuth, (req: AuthedRequest, res) => {
    const rows = db.prepare(
      `SELECT c.id, c.updated_at,
              CASE WHEN c.participant_a_id = ? THEN ub.id ELSE ua.id END AS other_id,
              CASE WHEN c.participant_a_id = ? THEN ub.username ELSE ua.username END AS other_username,
              (SELECT content FROM dm_messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_message
       FROM dm_conversations c
       JOIN users ua ON ua.id = c.participant_a_id
       JOIN users ub ON ub.id = c.participant_b_id
       WHERE c.participant_a_id = ? OR c.participant_b_id = ?
       ORDER BY c.updated_at DESC LIMIT 100`
    ).all(req.authUser!.id, req.authUser!.id, req.authUser!.id, req.authUser!.id) as Array<{id:string;updated_at:string;other_id:string;other_username:string;last_message:string|null}>;
    res.json({ conversations: rows.map(row => ({ id:row.id, updatedAt:row.updated_at, user:{id:row.other_id,username:row.other_username}, lastMessage:row.last_message || '' })) });
  });

  app.post('/api/community/dms', communityWriteLimiter, requireAuth, (req: AuthedRequest, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const check = validateUsername(username);
    if (!check.valid) { res.status(400).json({ error:'Enter a valid VEXRA username.' }); return; }
    const target = db.prepare("SELECT id, username FROM users WHERE username = ? AND account_status = 'active'")
      .get(check.normalized) as {id:string;username:string} | undefined;
    if (!target) { res.status(404).json({ error:'That VEXRA user was not found.' }); return; }
    if (target.id === req.authUser!.id) { res.status(400).json({ error:'You cannot start a DM with yourself.' }); return; }
    const [a,b] = [req.authUser!.id,target.id].sort();
    const existing = db.prepare('SELECT id FROM dm_conversations WHERE participant_a_id = ? AND participant_b_id = ?')
      .get(a,b) as {id:string} | undefined;
    const id = existing?.id || crypto.randomUUID();
    const now = new Date().toISOString();
    if (!existing) {
      db.prepare('INSERT INTO dm_conversations (id, participant_a_id, participant_b_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(id,a,b,now,now);
    }
    res.status(existing ? 200 : 201).json({ conversation:{id, user:{id:target.id,username:target.username}, updatedAt:now, lastMessage:''} });
  });

  app.get('/api/community/dms/:conversationId/messages', requireAuth, (req: AuthedRequest, res) => {
    const conversation = db.prepare(
      'SELECT id FROM dm_conversations WHERE id = ? AND (participant_a_id = ? OR participant_b_id = ?)'
    ).get(req.params.conversationId, req.authUser!.id, req.authUser!.id) as {id:string} | undefined;
    if (!conversation) { res.status(404).json({error:'Conversation not found.'}); return; }
    const rows = db.prepare(
      `SELECT m.id, m.content, m.created_at, u.id AS author_id, u.username
       FROM dm_messages m JOIN users u ON u.id = m.author_user_id
       WHERE m.conversation_id = ? ORDER BY m.created_at DESC LIMIT 100`
    ).all(conversation.id) as Array<{id:string;content:string;created_at:string;author_id:string;username:string}>;
    res.json({ messages:rows.reverse().map(row => ({id:row.id,content:row.content,createdAt:row.created_at,author:{id:row.author_id,username:row.username}})) });
  });

  app.post('/api/community/dms/:conversationId/messages', communityWriteLimiter, requireAuth, (req: AuthedRequest, res) => {
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!content || content.length > 2000) { res.status(400).json({error:'Messages must contain between 1 and 2,000 characters.'}); return; }
    const conversation = db.prepare(
      'SELECT id FROM dm_conversations WHERE id = ? AND (participant_a_id = ? OR participant_b_id = ?)'
    ).get(req.params.conversationId, req.authUser!.id, req.authUser!.id) as {id:string} | undefined;
    if (!conversation) { res.status(404).json({error:'Conversation not found.'}); return; }
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    db.transaction(() => {
      db.prepare('INSERT INTO dm_messages (id, conversation_id, author_user_id, content, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(id, conversation.id, req.authUser!.id, content, createdAt);
      db.prepare('UPDATE dm_conversations SET updated_at = ? WHERE id = ?').run(createdAt, conversation.id);
    })();
    res.status(201).json({message:{id,content,createdAt,author:{id:req.authUser!.id,username:req.authUser!.username}}});
  });

  app.get('/api/community/servers', requireAuth, (req: AuthedRequest, res) => {
    const rows = db.prepare(
      `SELECT s.id, s.name, s.description, s.owner_user_id, m.role, s.created_at
       FROM community_servers s
       JOIN community_members m ON m.server_id = s.id
       WHERE m.user_id = ?
       ORDER BY s.created_at ASC`
    ).all(req.authUser!.id) as Array<{id:string;name:string;description:string;owner_user_id:string;role:string;created_at:string}>;
    res.json({ servers: rows.map(row => ({
      id: row.id, name: row.name, description: row.description,
      ownerUserId: row.owner_user_id, role: row.role, createdAt: row.created_at,
    })) });
  });

  app.post('/api/community/servers', communityWriteLimiter, requireAuth, (req: AuthedRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    if (name.length < 2 || name.length > 48) {
      res.status(400).json({ error: 'Server name must be between 2 and 48 characters.' }); return;
    }
    if (description.length > 240) {
      res.status(400).json({ error: 'Server description must be 240 characters or fewer.' }); return;
    }
    const now = new Date().toISOString();
    const serverId = crypto.randomUUID();
    const channelId = crypto.randomUUID();
    db.transaction(() => {
      db.prepare('INSERT INTO community_servers (id, name, description, owner_user_id, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(serverId, name, description, req.authUser!.id, now);
      db.prepare("INSERT INTO community_members (server_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)")
        .run(serverId, req.authUser!.id, now);
      db.prepare("INSERT INTO community_channels (id, server_id, name, channel_type, position, created_at) VALUES (?, ?, 'general', 'text', 0, ?)")
        .run(channelId, serverId, now);
    })();
    res.status(201).json({
      server: { id: serverId, name, description, ownerUserId: req.authUser!.id, role: 'owner', createdAt: now },
      channels: [{ id: channelId, name: 'general', type: 'text', position: 0 }],
    });
  });

  // Update a community server's basic details and optionally issue a fresh invite.
  app.patch('/api/community/servers/:serverId', communityWriteLimiter, requireAuth, (req: AuthedRequest, res) => {
    const membership = db.prepare('SELECT role FROM community_members WHERE server_id = ? AND user_id = ?')
      .get(req.params.serverId, req.authUser!.id) as { role: string } | undefined;
    if (!membership) { res.status(404).json({ error: 'Server not found.' }); return; }
    if (membership.role !== 'owner' && membership.role !== 'admin') {
      res.status(403).json({ error: 'Only server owners and admins can update server settings.' }); return;
    }
    const current = db.prepare('SELECT id, name, description, owner_user_id FROM community_servers WHERE id = ?')
      .get(req.params.serverId) as { id: string; name: string; description: string; owner_user_id: string } | undefined;
    if (!current) { res.status(404).json({ error: 'Server not found.' }); return; }
    const name = req.body?.name === undefined ? current.name : (typeof req.body.name === 'string' ? req.body.name.trim() : '');
    const description = req.body?.description === undefined ? current.description : (typeof req.body.description === 'string' ? req.body.description.trim() : '');
    if (name.length < 2 || name.length > 48) { res.status(400).json({ error: 'Server name must be between 2 and 48 characters.' }); return; }
    if (description.length > 240) { res.status(400).json({ error: 'Server description must be 240 characters or fewer.' }); return; }
    db.prepare('UPDATE community_servers SET name = ?, description = ? WHERE id = ?')
      .run(name, description, req.params.serverId);
    let invite: { code: string; expiresAt: string; maxUses: number } | null = null;
    if (req.body?.regenerateInvite === true) {
      const token = generateOpaqueToken();
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
      db.prepare('INSERT INTO community_invites (id, server_id, token_hash, created_by, expires_at, max_uses, uses_count, created_at) VALUES (?, ?, ?, ?, ?, 100, 0, ?)')
        .run(crypto.randomUUID(), req.params.serverId, hashOpaqueToken(token), req.authUser!.id, expiresAt, now.toISOString());
      invite = { code: token, expiresAt, maxUses: 100 };
    }
    res.json({
      server: { id: current.id, name, description, ownerUserId: current.owner_user_id, role: membership.role },
      invite,
    });
  });

  app.post('/api/community/servers/:serverId/invites', communityWriteLimiter, requireAuth, (req: AuthedRequest, res) => {
    const membership = db.prepare('SELECT role FROM community_members WHERE server_id = ? AND user_id = ?')
      .get(req.params.serverId, req.authUser!.id) as {role:string} | undefined;
    if (!membership) { res.status(404).json({ error: 'Server not found.' }); return; }
    if (membership.role !== 'owner' && membership.role !== 'admin') {
      res.status(403).json({ error: 'Only server owners and admins can create invite links.' }); return;
    }
    const server = db.prepare('SELECT id FROM community_servers WHERE id = ?').get(req.params.serverId);
    if (!server) { res.status(404).json({ error: 'Server not found.' }); return; }
    const token = generateOpaqueToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare(
      'INSERT INTO community_invites (id, server_id, token_hash, created_by, expires_at, max_uses, uses_count, created_at) VALUES (?, ?, ?, ?, ?, 100, 0, ?)'
    ).run(crypto.randomUUID(), req.params.serverId, hashOpaqueToken(token), req.authUser!.id, expiresAt, now.toISOString());
    res.status(201).json({ invite: { code: token, expiresAt, maxUses: 100 } });
  });

  app.post('/api/community/invites/:token/redeem', communityWriteLimiter, requireAuth, (req: AuthedRequest, res) => {
    const token = req.params.token;
    if (typeof token !== 'string' || token.length < 20 || token.length > 200) {
      res.status(400).json({ error: 'Invalid invite link.' }); return;
    }
    const invite = db.prepare(
      `SELECT i.id, i.server_id, i.expires_at, i.max_uses, i.uses_count, s.name, s.description, s.owner_user_id
       FROM community_invites i JOIN community_servers s ON s.id = i.server_id
       WHERE i.token_hash = ?`
    ).get(hashOpaqueToken(token)) as {id:string;server_id:string;expires_at:string;max_uses:number;uses_count:number;name:string;description:string;owner_user_id:string} | undefined;
    if (!invite || Date.parse(invite.expires_at) <= Date.now() || invite.uses_count >= invite.max_uses) {
      res.status(404).json({ error: 'This invite is invalid, expired, or has reached its use limit.' }); return;
    }
    const alreadyMember = db.prepare('SELECT 1 FROM community_members WHERE server_id = ? AND user_id = ?')
      .get(invite.server_id, req.authUser!.id);
    if (!alreadyMember) {
      const joinedAt = new Date().toISOString();
      try {
        db.transaction(() => {
          const current = db.prepare('SELECT uses_count, max_uses, expires_at FROM community_invites WHERE id = ?')
            .get(invite.id) as {uses_count:number;max_uses:number;expires_at:string} | undefined;
          if (!current || Date.parse(current.expires_at) <= Date.now() || current.uses_count >= current.max_uses) {
            throw new Error('INVITE_UNAVAILABLE');
          }
          db.prepare("INSERT INTO community_members (server_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)")
            .run(invite.server_id, req.authUser!.id, joinedAt);
          db.prepare('UPDATE community_invites SET uses_count = uses_count + 1 WHERE id = ?').run(invite.id);
        })();
      } catch (error) {
        if (error instanceof Error && error.message === 'INVITE_UNAVAILABLE') {
          res.status(404).json({ error: 'This invite is invalid, expired, or has reached its use limit.' }); return;
        }
        throw error;
      }
    }
    res.json({ server: { id:invite.server_id, name:invite.name, description:invite.description, ownerUserId:invite.owner_user_id, role:alreadyMember ? 'member' : 'member' } });
  });

  app.get('/api/community/servers/:serverId/channels', requireAuth, (req: AuthedRequest, res) => {
    const membership = db.prepare('SELECT role FROM community_members WHERE server_id = ? AND user_id = ?')
      .get(req.params.serverId, req.authUser!.id) as {role:string} | undefined;
    if (!membership) { res.status(404).json({ error: 'Server not found.' }); return; }
    const rows = db.prepare(
      'SELECT id, name, channel_type, position FROM community_channels WHERE server_id = ? ORDER BY position ASC, created_at ASC'
    ).all(req.params.serverId) as Array<{id:string;name:string;channel_type:string;position:number}>;
    res.json({ channels: rows.map(row => ({ id:row.id, name:row.name, type:row.channel_type, position:row.position })) });
  });

  app.post('/api/community/servers/:serverId/channels', communityWriteLimiter, requireAuth, (req: AuthedRequest, res) => {
    const membership = db.prepare('SELECT role FROM community_members WHERE server_id = ? AND user_id = ?')
      .get(req.params.serverId, req.authUser!.id) as {role:string} | undefined;
    if (!membership) { res.status(404).json({ error: 'Server not found.' }); return; }
    if (membership.role !== 'owner' && membership.role !== 'admin') {
      res.status(403).json({ error: 'Only server owners and admins can create channels.' }); return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().toLowerCase() : '';
    if (!/^[a-z0-9][a-z0-9-]{1,31}$/.test(name)) {
      res.status(400).json({ error: 'Channel names must be 2–32 characters using letters, numbers and hyphens.' }); return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    try {
      const positionRow = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next_position FROM community_channels WHERE server_id = ?')
        .get(req.params.serverId) as {next_position:number};
      const position = Number(positionRow.next_position);
      db.prepare("INSERT INTO community_channels (id, server_id, name, channel_type, position, created_at) VALUES (?, ?, ?, 'text', ?, ?)")
        .run(id, req.params.serverId, name, position, now);
      res.status(201).json({ channel: { id, name, type:'text', position } });
    } catch {
      res.status(409).json({ error: 'A channel with that name already exists.' });
    }
  });

  app.get('/api/community/servers/:serverId/members', requireAuth, (req: AuthedRequest, res) => {
    const rows = db.prepare(
      `SELECT u.id, u.username, m.role FROM community_members m
       JOIN users u ON u.id = m.user_id WHERE m.server_id = ?
       ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.username COLLATE NOCASE LIMIT 200`
    ).all(req.params.serverId) as Array<{id:string;username:string;role:string}>;
    if (!rows.length) {
      const exists = db.prepare('SELECT 1 FROM community_members WHERE server_id = ? AND user_id = ?').get(req.params.serverId, req.authUser!.id);
      if (!exists) { res.status(404).json({error:'Server not found.'}); return; }
    }
    res.json({members:rows});
  });

  app.get('/api/community/channels/:channelId/reactions', requireAuth, (req: AuthedRequest, res) => {
    const allowed = db.prepare(
      `SELECT c.id FROM community_channels c JOIN community_members m ON m.server_id = c.server_id
       WHERE c.id = ? AND m.user_id = ?`
    ).get(req.params.channelId, req.authUser!.id);
    if (!allowed) { res.status(404).json({error:'Channel not found.'}); return; }
    const rows = db.prepare(
      `SELECT r.message_id, r.emoji, COUNT(*) AS count,
       MAX(CASE WHEN r.user_id = ? THEN 1 ELSE 0 END) AS mine
       FROM community_reactions r JOIN community_messages msg ON msg.id = r.message_id
       WHERE msg.channel_id = ? GROUP BY r.message_id, r.emoji`
    ).all(req.authUser!.id, req.params.channelId);
    res.json({reactions:rows});
  });

  app.post('/api/community/messages/:messageId/reactions', communityWriteLimiter, requireAuth, (req: AuthedRequest, res) => {
    const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji : '';
    if (!['❤️','😂','🔥','👍','👀','🎉'].includes(emoji)) { res.status(400).json({error:'Unsupported reaction.'}); return; }
    const message = db.prepare(
      `SELECT msg.id FROM community_messages msg
       JOIN community_channels c ON c.id = msg.channel_id
       JOIN community_members m ON m.server_id = c.server_id
       WHERE msg.id = ? AND m.user_id = ?`
    ).get(req.params.messageId, req.authUser!.id);
    if (!message) { res.status(404).json({error:'Message not found.'}); return; }
    const existing = db.prepare('SELECT id FROM community_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?')
      .get(req.params.messageId, req.authUser!.id, emoji) as {id:string} | undefined;
    if (existing) db.prepare('DELETE FROM community_reactions WHERE id = ?').run(existing.id);
    else db.prepare('INSERT INTO community_reactions (id,message_id,user_id,emoji,created_at) VALUES (?,?,?,?,?)')
      .run(crypto.randomUUID(), req.params.messageId, req.authUser!.id, emoji, new Date().toISOString());
    const reactions = db.prepare('SELECT emoji, COUNT(*) AS count FROM community_reactions WHERE message_id = ? GROUP BY emoji')
      .all(req.params.messageId);
    res.json({reactions});
  });

  app.get('/api/community/channels/:channelId/messages', requireAuth, (req: AuthedRequest, res) => {
    const channel = db.prepare(
      `SELECT c.id, c.server_id FROM community_channels c
       JOIN community_members m ON m.server_id = c.server_id
       WHERE c.id = ? AND m.user_id = ?`
    ).get(req.params.channelId, req.authUser!.id) as {id:string;server_id:string} | undefined;
    if (!channel) { res.status(404).json({ error: 'Channel not found.' }); return; }
    const rows = db.prepare(
      `SELECT msg.id, msg.content, msg.created_at, u.id AS author_id, u.username
       FROM community_messages msg
       JOIN users u ON u.id = msg.author_user_id
       WHERE msg.channel_id = ?
       ORDER BY msg.created_at DESC
       LIMIT 100`
    ).all(channel.id) as Array<{id:string;content:string;created_at:string;author_id:string;username:string}>;
    res.json({ messages: rows.reverse().map(row => ({
      id:row.id, content:row.content, createdAt:row.created_at,
      author:{ id:row.author_id, username:row.username },
    })) });
  });

  app.post('/api/community/channels/:channelId/messages', communityWriteLimiter, requireAuth, (req: AuthedRequest, res) => {
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!content || content.length > 2000) {
      res.status(400).json({ error: 'Messages must contain between 1 and 2,000 characters.' }); return;
    }
    const channel = db.prepare(
      `SELECT c.id FROM community_channels c
       JOIN community_members m ON m.server_id = c.server_id
       WHERE c.id = ? AND m.user_id = ?`
    ).get(req.params.channelId, req.authUser!.id) as {id:string} | undefined;
    if (!channel) { res.status(404).json({ error: 'Channel not found.' }); return; }
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    db.prepare('INSERT INTO community_messages (id, channel_id, author_user_id, content, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, channel.id, req.authUser!.id, content, createdAt);
    res.status(201).json({ message: {
      id, content, createdAt,
      author: { id:req.authUser!.id, username:req.authUser!.username },
    } });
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

  // Public: Active site announcements, banners, notifications & maintenance status
  app.get('/api/site/content', (_req, res) => {
    const settings = getAdminSettings();
    const rows = settings.site_banners_enabled
      ? (db
          .prepare(
            `SELECT id, kind, title, message, link_label, link_url, tone, is_active, created_at, updated_at
             FROM site_contents
             WHERE is_active = 1
             ORDER BY created_at DESC
             LIMIT 20`
          )
          .all() as SiteContentRow[])
      : [];

    res.json({
      maintenanceMode: Boolean(settings.maintenance_mode),
      maintenanceMessage: settings.maintenance_message || '',
      registrationsEnabled: Boolean(settings.registrations_enabled),
      items: rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        title: row.title,
        message: row.message,
        linkLabel: row.link_label,
        linkUrl: row.link_url,
        tone: row.tone,
        isActive: Boolean(row.is_active),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
    });
  });

  // Register
  app.post('/api/auth/register', authLimiter, async (req, res) => {
    try {
      const settings = getAdminSettings();
      if (!settings.registrations_enabled) {
        res.status(403).json({ error: 'New account registrations are currently paused by an administrator.' });
        return;
      }

      const { username, email, password, displayName } = req.body ?? {};
      const submittedReferralCode = typeof req.body?.referralCode === 'string'
        ? req.body.referralCode.trim().toUpperCase()
        : '';
      let referringAccount: { user_id: string; code: string } | undefined;
      if (submittedReferralCode) {
        if (!/^[A-Z0-9]{6,12}$/.test(submittedReferralCode)) {
          res.status(400).json({ error: 'Referral code is invalid.' });
          return;
        }
        referringAccount = db.prepare('SELECT user_id, code FROM referral_accounts WHERE code = ?')
          .get(submittedReferralCode) as { user_id: string; code: string } | undefined;
        if (!referringAccount) {
          res.status(400).json({ error: 'Referral code was not found.' });
          return;
        }
      }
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

      const verificationCode = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      const verifyTokenHash = hashOpaqueToken(verificationCode);
      const verifyExpires = new Date(Date.now() + 10 * 60 * 1000).toISOString();

      const token = signSessionJwt(userId, sessionId, userCheck.normalized);
      const sessionTokenHash = hashOpaqueToken(token);
      const cleanDisplayName =
        typeof displayName === 'string' && displayName.trim()
          ? displayName.trim().slice(0, 48)
          : userCheck.normalized;

      const adminEmailIdx = config.adminEmails.indexOf(emailCheck.normalized);
      const initialRole: UserRole =
        adminEmailIdx === 0 ? 'owner' : adminEmailIdx > 0 ? 'admin' : 'user';
      const initialIsAdmin = initialRole === 'owner' || initialRole === 'admin' ? 1 : 0;

      let ownReferralCode = '';
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidate = crypto.randomBytes(5).toString('hex').toUpperCase();
        const exists = db.prepare('SELECT 1 FROM referral_accounts WHERE code = ?').get(candidate);
        if (!exists) { ownReferralCode = candidate; break; }
      }
      if (!ownReferralCode) throw new Error('Unable to allocate a referral code.');

      let assignedAccountNumber = 0;
      const createAccountTx = db.transaction(() => {
        const nextAccountNumber = Number((db.prepare('SELECT COALESCE(MAX(account_number), 0) + 1 AS next_id FROM users').get() as { next_id: number }).next_id);
        assignedAccountNumber = nextAccountNumber;
        db.prepare(
          `INSERT INTO users (id, account_number, username, email, password_hash, email_verified, is_admin, role, account_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?, 'active', ?, ?)`
        ).run(userId, nextAccountNumber, userCheck.normalized, emailCheck.normalized, passwordHash, initialIsAdmin, initialRole, now, now);
        db.prepare('INSERT INTO referral_accounts (user_id, code, points, created_at) VALUES (?, ?, 0, ?)')
          .run(userId, ownReferralCode, now);
        if (referringAccount && referringAccount.user_id !== userId) {
          db.prepare('INSERT INTO referrals (id, referrer_user_id, referred_user_id, referral_code, created_at) VALUES (?, ?, ?, ?, ?)')
            .run(crypto.randomUUID(), referringAccount.user_id, userId, referringAccount.code, now);
        }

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

        // Award Snow only to accounts registered during the inclusive UTC date window.
        const registrationDate = now.slice(0, 10);
        if (registrationDate >= '2026-12-14' && registrationDate <= '2026-12-28') {
          db.prepare(
            `INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, awarded_by, awarded_at)
             VALUES (?, ?, 'snow', 'system', ?)`
          ).run(crypto.randomUUID(), userId, now);
        }
      });

      createAccountTx();

      const mailResult = await sendVerificationCodeEmail(emailCheck.normalized, userCheck.normalized, verificationCode);

      setSessionCookie(res, req, token);
      res.status(201).json({
        token,
        user: serializeAuthUser({
          id: userId,
          account_number: assignedAccountNumber,
          username: userCheck.normalized,
          email: emailCheck.normalized,
          email_verified: 0,
          is_admin: initialIsAdmin,
          role: initialRole,
          staff_role: 0,
          account_status: 'active',
          created_at: now,
        }),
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

      if (user.account_status === 'suspended') {
        res.status(403).json({
          error: user.status_reason
            ? `This account has been suspended: ${user.status_reason}`
            : 'This account has been suspended by an administrator.',
        });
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
        user: serializeAuthUser(user),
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
      .prepare('SELECT id, account_number, username, email, email_verified, is_admin, role, staff_role, account_status, created_at FROM users WHERE id = ?')
      .get(user.id) as
      | Pick<UserRow, 'id' | 'account_number' | 'username' | 'email' | 'email_verified' | 'is_admin' | 'role' | 'staff_role' | 'account_status' | 'created_at'>
      | undefined;

    if (!row || row.account_status === 'suspended') {
      res.status(401).json({ error: 'Session invalid.' });
      return;
    }

    res.json({
      user: serializeAuthUser(row),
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

  // Session management for the authenticated account.
  app.get('/api/auth/sessions', requireAuth, (req: AuthedRequest, res) => {
    const sessions = db.prepare(
      'SELECT id, user_agent AS userAgent, created_at AS createdAt, expires_at AS expiresAt FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC'
    ).all(req.authUser!.id, new Date().toISOString()) as Array<{id:string;userAgent:string;createdAt:string;expiresAt:string}>;
    res.json({ sessions: sessions.map(session => ({
      id: session.id,
      device: session.userAgent || 'Unknown device',
      location: 'Unavailable',
      createdAt: session.createdAt,
      lastActiveAt: session.createdAt,
      current: session.id === req.authUser!.sessionId,
    })) });
  });

  app.delete('/api/auth/sessions/:sessionId', requireAuth, (req: AuthedRequest, res) => {
    const result = db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(req.params.sessionId, req.authUser!.id);
    if (!result.changes) { res.status(404).json({ error: 'Session not found.' }); return; }
    const revokedCurrent = req.params.sessionId === req.authUser!.sessionId;
    if (revokedCurrent) clearSessionCookie(res, req);
    res.json({ ok: true, revokedCurrent });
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

    const verificationCode = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const tokenHash = hashOpaqueToken(verificationCode);
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    db.prepare(`DELETE FROM email_tokens WHERE user_id = ? AND type = 'verify' AND used_at IS NULL`).run(user.id);
    db.prepare(
      `INSERT INTO email_tokens (id, user_id, token_hash, type, expires_at, created_at)
       VALUES (?, ?, ?, 'verify', ?, ?)`
    ).run(crypto.randomUUID(), user.id, tokenHash, expiresAt, now);

    const mailResult = await sendVerificationCodeEmail(user.email, user.username, verificationCode);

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

  // Change the pending verification email address.
  app.post('/api/auth/change-verification-email', authLimiter, requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const emailCheck = validateEmail(req.body?.email);
    if (!emailCheck.valid) { res.status(400).json({ error: emailCheck.error }); return; }
    const existing = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(emailCheck.normalized, user.id);
    if (existing) { res.status(409).json({ error: 'An account with this email already exists.' }); return; }
    const verificationCode = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const tokenHash = hashOpaqueToken(verificationCode);
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const mailResult = await sendVerificationCodeEmail(emailCheck.normalized, user.username, verificationCode);
    if (!mailResult.sent) { res.status(502).json({ error: mailResult.error || 'Unable to send a verification code to this email.' }); return; }
    db.transaction(() => {
      db.prepare('UPDATE users SET email = ?, email_verified = 0, updated_at = ? WHERE id = ?').run(emailCheck.normalized, now, user.id);
      db.prepare("DELETE FROM email_tokens WHERE user_id = ? AND type = 'verify' AND used_at IS NULL").run(user.id);
      db.prepare("INSERT INTO email_tokens (id, user_id, token_hash, type, expires_at, created_at) VALUES (?, ?, ?, 'verify', ?, ?)").run(crypto.randomUUID(), user.id, tokenHash, expiresAt, now);
    })();
    res.json({ success: true, email: emailCheck.normalized, message: 'A new verification code was sent.' });
  });

  // Verify email token
  app.post('/api/auth/verify-email', authLimiter, requireAuth, (req: AuthedRequest, res) => {
    const { token, code } = req.body ?? {};
    const submittedCode = typeof code === 'string' ? code.trim() : typeof token === 'string' ? token.trim() : '';
    if (!/^\d{6}$/.test(submittedCode)) {
      res.status(400).json({ error: 'Enter the 6-digit verification code.' });
      return;
    }
    const tokenHash = hashOpaqueToken(submittedCode);
    const row = db
      .prepare(
        `SELECT id, user_id, expires_at, used_at FROM email_tokens
         WHERE token_hash = ? AND type = 'verify'`
      )
      .get(tokenHash) as { id: string; user_id: string; expires_at: string; used_at: string | null } | undefined;

    if (!row || row.user_id !== req.authUser!.id || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'The code is incorrect or has expired. Request a new code.' });
      return;
    }

    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare('UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?').run(now, row.user_id);
      db.prepare('UPDATE email_tokens SET used_at = ? WHERE id = ?').run(now, row.id);
      const referral = db.prepare(
        'SELECT id, referrer_user_id FROM referrals WHERE referred_user_id = ? AND awarded_at IS NULL'
      ).get(row.user_id) as { id: string; referrer_user_id: string } | undefined;
      if (referral) {
        db.prepare('UPDATE referral_accounts SET points = points + 100 WHERE user_id = ?')
          .run(referral.referrer_user_id);
        db.prepare('UPDATE referrals SET points_awarded = 100, awarded_at = ? WHERE id = ? AND awarded_at IS NULL')
          .run(now, referral.id);
      }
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

  // Referral & rewards: user dashboard data
  app.get('/api/rewards', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    let account = db.prepare('SELECT code, points FROM referral_accounts WHERE user_id = ?')
      .get(userId) as { code: string; points: number } | undefined;
    if (!account) {
      const now = new Date().toISOString();
      let code = '';
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidate = crypto.randomBytes(5).toString('hex').toUpperCase();
        if (!db.prepare('SELECT 1 FROM referral_accounts WHERE code = ?').get(candidate)) { code = candidate; break; }
      }
      if (!code) { res.status(500).json({ error: 'Could not create referral code.' }); return; }
      db.prepare('INSERT INTO referral_accounts (user_id, code, points, created_at) VALUES (?, ?, 0, ?)')
        .run(userId, code, now);
      account = { code, points: 0 };
    }
    const referrals = db.prepare(
      `SELECT r.id, u.username, u.email_verified, r.points_awarded, r.created_at
       FROM referrals r JOIN users u ON u.id = r.referred_user_id
       WHERE r.referrer_user_id = ? ORDER BY r.created_at DESC`
    ).all(userId) as Array<{ id: string; username: string; email_verified: number; points_awarded: number; created_at: string }>;
    const rewards = db.prepare('SELECT id, name, description, image_url, points_cost FROM rewards WHERE active = 1 ORDER BY points_cost ASC, created_at DESC')
      .all();
    const claims = db.prepare(
      'SELECT id, order_id, reward_name, points_cost, status, created_at, updated_at FROM reward_claims WHERE user_id = ? ORDER BY created_at DESC'
    ).all(userId);
    res.json({
      referral: { code: account.code, points: account.points, invitedCount: referrals.length,
        invited: referrals.map((r) => ({ id: r.id, username: r.username, verified: Boolean(r.email_verified), pointsAwarded: r.points_awarded, createdAt: r.created_at })) },
      rewards, claims,
    });
  });

  app.post('/api/rewards/claim', requireAuth, (req: AuthedRequest, res) => {
    if (!req.authUser!.emailVerified) { res.status(403).json({ error: 'Verify your email before claiming rewards.' }); return; }
    const rewardId = typeof req.body?.rewardId === 'string' ? req.body.rewardId : '';
    const now = new Date().toISOString();
    let claim: { orderId: string; name: string } | null = null;
    try {
      db.transaction(() => {
        const reward = db.prepare('SELECT id, name, points_cost FROM rewards WHERE id = ? AND active = 1')
          .get(rewardId) as { id: string; name: string; points_cost: number } | undefined;
        if (!reward) throw new Error('Reward is unavailable.');
        const account = db.prepare('SELECT points FROM referral_accounts WHERE user_id = ?')
          .get(req.authUser!.id) as { points: number } | undefined;
        if (!account || account.points < reward.points_cost) throw new Error('You do not have enough points.');
        let orderId = '';
        for (let attempt = 0; attempt < 12; attempt += 1) {
          const candidate = crypto.randomBytes(4).toString('hex').slice(0, 5).toUpperCase();
          if (!db.prepare('SELECT 1 FROM reward_claims WHERE order_id = ?').get(candidate)) { orderId = candidate; break; }
        }
        if (!orderId) throw new Error('Could not generate an order ID. Please try again.');
        const update = db.prepare('UPDATE referral_accounts SET points = points - ? WHERE user_id = ? AND points >= ?')
          .run(reward.points_cost, req.authUser!.id, reward.points_cost);
        if (!update.changes) throw new Error('You do not have enough points.');
        db.prepare(
          "INSERT INTO reward_claims (id, order_id, user_id, reward_id, reward_name, points_cost, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?)"
        ).run(crypto.randomUUID(), orderId, req.authUser!.id, reward.id, reward.name, reward.points_cost, now, now);
        claim = { orderId, name: reward.name };
      })();
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to claim reward.' });
      return;
    }
    res.json({ success: true, claim, discordUrl: 'https://discord.gg/vexrawtf',
      message: 'Reward claimed successfully! Your reward request has been registered. Please join our official Discord server and create a ticket to receive your reward.' });
  });

  // Owner-only reward catalog and order management
  app.get('/api/admin/rewards', requireOwner, (_req: AuthedRequest, res) => {
    const rewards = db.prepare('SELECT * FROM rewards ORDER BY created_at DESC').all();
    const claims = db.prepare(
      `SELECT c.*, u.username, u.email FROM reward_claims c
       JOIN users u ON u.id = c.user_id ORDER BY c.created_at DESC LIMIT 300`
    ).all();
    res.json({ rewards, claims });
  });

  app.post('/api/admin/rewards', requireOwner, (req: AuthedRequest, res) => {
    const { name, description, imageUrl, pointsCost } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 ||
        typeof description !== 'string' || description.length > 1000 ||
        typeof imageUrl !== 'string' || imageUrl.length > 2048 ||
        !Number.isInteger(pointsCost) || pointsCost < 1 || pointsCost > 1000000) {
      res.status(400).json({ error: 'Enter a valid reward name, description, image URL and points cost.' }); return;
    }
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO rewards (id, name, description, image_url, points_cost, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)')
      .run(id, name.trim(), description.trim(), imageUrl.trim(), pointsCost, now, now);
    res.status(201).json({ success: true, id });
  });

  app.put('/api/admin/rewards/:rewardId', requireOwner, (req: AuthedRequest, res) => {
    const { name, description, imageUrl, pointsCost, active } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 ||
        typeof description !== 'string' || description.length > 1000 ||
        typeof imageUrl !== 'string' || imageUrl.length > 2048 ||
        !Number.isInteger(pointsCost) || pointsCost < 1 || pointsCost > 1000000 ||
        typeof active !== 'boolean') { res.status(400).json({ error: 'Invalid reward details.' }); return; }
    const result = db.prepare('UPDATE rewards SET name = ?, description = ?, image_url = ?, points_cost = ?, active = ?, updated_at = ? WHERE id = ?')
      .run(name.trim(), description.trim(), imageUrl.trim(), pointsCost, active ? 1 : 0, new Date().toISOString(), req.params.rewardId);
    if (!result.changes) { res.status(404).json({ error: 'Reward not found.' }); return; }
    res.json({ success: true });
  });

  app.delete('/api/admin/rewards/:rewardId', requireOwner, (req: AuthedRequest, res) => {
    const result = db.prepare('DELETE FROM rewards WHERE id = ?').run(req.params.rewardId);
    if (!result.changes) { res.status(404).json({ error: 'Reward not found.' }); return; }
    res.json({ success: true });
  });

  // Owner-managed VEXRA Shop catalog. Product configuration is stored in the database.
  app.get('/api/shop/products', requireAuth, (_req: AuthedRequest, res) => {
    const products = db.prepare(
      `SELECT id, name, description, image_url AS imageUrl, category, reward_type AS rewardType,
              stripe_enabled AS stripeEnabled, stripe_price_cents AS stripePriceCents,
              token_enabled AS tokenEnabled, token_price AS tokenPrice
       FROM shop_products WHERE active = 1 ORDER BY created_at DESC`
    ).all();
    res.json({ products });
  });

  // Authenticated user's own shop order history for the mobile client.
  app.get('/api/shop/orders/history', requireAuth, (req: AuthedRequest, res) => {
    const orders = db.prepare(
      `SELECT id, product_id AS productId, product_name AS productName, reward_type AS category,
              payment_method AS paymentMethod, amount_paid AS amountPaid, currency, status,
              created_at AS createdAt
       FROM shop_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`
    ).all(req.authUser!.id) as Array<{
      id: string; productId: string | null; productName: string; category: string;
      paymentMethod: 'stripe' | 'tokens'; amountPaid: number; currency: string;
      status: string; createdAt: string;
    }>;
    res.json({ orders: orders.map(order => ({
      ...order,
      amountDisplay: order.paymentMethod === 'tokens'
        ? `${order.amountPaid.toLocaleString('en-US')} Tokens`
        : new Intl.NumberFormat('en-GB', { style: 'currency', currency: (order.currency || 'eur').toUpperCase() }).format(order.amountPaid / 100),
      status: order.status === 'completed' || order.status === 'paid' ? 'completed' : 'pending',
    })) });
  });

  // VEXRA Avatar Decorations: catalog, Tokens purchases, and equipped profile overlay.
  app.get('/api/avatar-decorations', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const now = new Date().toISOString();
    db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(userId, now);
    const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(userId) as { balance: number };
    const profile = db.prepare('SELECT avatar_decoration_url FROM profiles WHERE user_id = ?').get(userId) as { avatar_decoration_url: string } | undefined;
    const items = db.prepare(
      `SELECT d.id, d.name, d.description, d.image_url AS imageUrl, d.category,
              d.collection_name AS collectionName, d.collection_description AS collectionDescription,
              d.collection_badge AS collectionBadge, d.collection_background AS collectionBackground,
              d.price_tokens AS priceTokens, d.sort_order AS sortOrder,
              CASE WHEN u.decoration_id IS NULL THEN 0 ELSE 1 END AS owned,
              CASE WHEN d.image_url = ? THEN 1 ELSE 0 END AS equipped
       FROM avatar_decoration_catalog d
       LEFT JOIN user_avatar_decorations u ON u.decoration_id = d.id AND u.user_id = ?
       WHERE d.active = 1
       ORDER BY d.sort_order ASC, d.name COLLATE NOCASE ASC`
    ).all(profile?.avatar_decoration_url || '', userId);
    res.json({ balance: wallet.balance, equippedUrl: profile?.avatar_decoration_url || '', items });
  });

  app.post('/api/avatar-decorations/:decorationId/purchase', checkoutLimiter, requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const decorationId = String(req.params.decorationId || '').trim();
    const now = new Date().toISOString();
    try {
      const result = db.transaction(() => {
        const decoration = db.prepare(
          'SELECT id, name, price_tokens FROM avatar_decoration_catalog WHERE id = ? AND active = 1'
        ).get(decorationId) as { id: string; name: string; price_tokens: number } | undefined;
        if (!decoration) throw new Error('This decoration is no longer available.');
        const existing = db.prepare(
          'SELECT 1 FROM user_avatar_decorations WHERE user_id = ? AND decoration_id = ?'
        ).get(userId, decorationId);
        if (existing) throw new Error('You already own this decoration.');
        db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(userId, now);
        const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(userId) as { balance: number };
        const cost = Number(decoration.price_tokens);
        if (!Number.isSafeInteger(cost) || cost < 1) throw new Error('This decoration has an invalid Token price.');
        if (Number(wallet.balance) < cost) throw new Error('You do not have enough VEXRA Tokens.');
        const balance = Number(wallet.balance) - cost;
        db.prepare('UPDATE token_wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(balance, now, userId);
        db.prepare(
          'INSERT INTO user_avatar_decorations (user_id, decoration_id, purchased_at) VALUES (?, ?, ?)'
        ).run(userId, decorationId, now);
        db.prepare(
          `INSERT INTO token_transactions (id, user_id, amount, balance_after, type, reference_id, description, created_at)
           VALUES (?, ?, ?, ?, 'purchase', ?, ?, ?)`
        ).run(crypto.randomUUID(), userId, -cost, balance, `avatar-decoration:${userId}:${decorationId}`, `Avatar decoration: ${decoration.name}`, now);
        return { balance, name: decoration.name };
      })();
      res.json({ success: true, balance: result.balance, name: result.name });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Decoration purchase failed.' });
    }
  });

  app.post('/api/avatar-decorations/:decorationId/equip', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const decoration = db.prepare(
      `SELECT d.image_url AS imageUrl
       FROM avatar_decoration_catalog d
       INNER JOIN user_avatar_decorations u ON u.decoration_id = d.id AND u.user_id = ?
       WHERE d.id = ?`
    ).get(userId, req.params.decorationId) as { imageUrl: string } | undefined;
    if (!decoration) { res.status(403).json({ error: 'You must own this decoration before equipping it.' }); return; }
    db.prepare('UPDATE profiles SET avatar_decoration_url = ? WHERE user_id = ?').run(decoration.imageUrl, userId);
    res.json({ success: true, avatarDecorationUrl: decoration.imageUrl });
  });

  app.delete('/api/avatar-decorations/equip', requireAuth, (req: AuthedRequest, res) => {
    db.prepare("UPDATE profiles SET avatar_decoration_url = '' WHERE user_id = ?").run(req.authUser!.id);
    res.json({ success: true, avatarDecorationUrl: '' });
  });

  // Owner-only catalog import. Asset URLs must be HTTPS and the operator is responsible for licensing.
  app.post('/api/admin/avatar-decorations/sync-source', requireOwner, async (req: AuthedRequest, res) => {
    if (req.body?.confirmRights !== true) {
      res.status(400).json({ error: 'Confirm that you have commercial redistribution rights for these assets.' }); return;
    }
    try {
      const response = await fetch('https://raw.githubusercontent.com/willard-yuan/discord-decoration/main/src/data/decorations.js');
      if (!response.ok) throw new Error('The source catalog could not be reached.');
      const source = await response.text();
      const pattern = /\{\s*n:\s*"((?:\\.|[^"\\])*)",\s*d:\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'),\s*f:\s*"([a-zA-Z0-9_-]+)"\s*,?\s*\}/g;
      const decode = (value: string) => {
        try { return JSON.parse('"' + value + '"') as string; } catch { return value; }
      };
      const unique = new Map<string, { id: string; name: string; description: string; category: string; collectionName: string; collectionDescription: string; collectionBadge: string; collectionBackground: string }>();
      const dataMarker = source.indexOf('data: [');
      const arrayStart = dataMarker >= 0 ? source.indexOf('[', dataMarker) : -1;
      if (arrayStart < 0) throw new Error('The source catalog structure could not be read.');
      let cursor = arrayStart + 1;
      while (cursor < source.length) {
        while (cursor < source.length && /[\s,]/.test(source[cursor])) cursor += 1;
        if (source[cursor] === ']') break;
        if (source[cursor] !== '{') throw new Error('The source catalog structure changed.');
        const start = cursor;
        let depth = 0;
        let quote = '';
        let escaped = false;
        let end = -1;
        for (let index = start; index < source.length; index += 1) {
          const char = source[index];
          if (quote) {
            if (escaped) escaped = false;
            else if (char === '\\') escaped = true;
            else if (char === quote) quote = '';
            continue;
          }
          if (char === '"' || char === "'") { quote = char; continue; }
          if (char === '{') depth += 1;
          else if (char === '}') {
            depth -= 1;
            if (depth === 0) { end = index + 1; break; }
          }
        }
        if (end < 0) throw new Error('The source catalog contains an incomplete collection.');
        const collectionBlock = source.slice(start, end);
        const collectionMatch = collectionBlock.match(/\bn:\s*"((?:\\.|[^"\\])*)"/);
        const collection = collectionMatch ? decode(collectionMatch[1]) : 'Other';
        const descriptionMatch = collectionBlock.match(/\bd:\s*"((?:\\.|[^"\\])*)"/);
        const collectionDescription = descriptionMatch ? decode(descriptionMatch[1]).slice(0, 300) : '';
        const badgeMatch = collectionBlock.match(/\bbadge:\s*"((?:\\.|[^"\\])*)"/);
        const collectionBadge = badgeMatch ? decode(badgeMatch[1]).slice(0, 40) : '';
        const backgroundMatch = collectionBlock.match(/\bbg:\s*"([^"]+)"/);
        const rawBackground = backgroundMatch?.[1] || '';
        const collectionBackground = /^linear-gradient\(/i.test(rawBackground) && /^[a-zA-Z0-9#(),.%\s-]{1,240}$/.test(rawBackground)
          ? rawBackground : '';
        for (const match of collectionBlock.matchAll(new RegExp(pattern.source, 'g'))) {
          const id = match[4].toLowerCase();
          const name = decode(match[1]).slice(0, 80);
          const description = decode(match[2] ?? match[3]).replace(/\\'/g, "'").slice(0, 500);
          const category = categorizeAvatarDecoration(collection, name, description);
          const existing = unique.get(id);
          if (!existing || (existing.category === 'Aesthetic & Vibe' && category !== 'Aesthetic & Vibe')) {
            unique.set(id, { id, name, description, category, collectionName: collection, collectionDescription, collectionBadge, collectionBackground });
          }
        }
        cursor = end;
      }
      const items = Array.from(unique.values());
      if (items.length < 500) throw new Error('The source catalog format changed; no catalog items were imported.');
      const now = new Date().toISOString();
      db.transaction(() => {
        for (let index = 0; index < items.length; index += 1) {
          const item = items[index];
          const imageUrl = `https://raw.githubusercontent.com/willard-yuan/discord-decoration/main/public/decorations/${item.id}.webp`;
          db.prepare(
            `INSERT INTO avatar_decoration_catalog
             (id, name, description, image_url, category, collection_name, collection_description, collection_badge, collection_background, price_tokens, active, sort_order, source_url, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 500, 1, ?, 'https://discord-decoration.art/', ?, ?)
             ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description,
               image_url = excluded.image_url, category = excluded.category,
               collection_name = excluded.collection_name, collection_description = excluded.collection_description,
               collection_badge = excluded.collection_badge, collection_background = excluded.collection_background,
               active = 1, sort_order = excluded.sort_order, source_url = excluded.source_url, updated_at = excluded.updated_at`
          ).run(item.id, item.name, item.description, imageUrl, item.category, item.collectionName, item.collectionDescription, item.collectionBadge, item.collectionBackground, index, now, now);
        }
      })();
      res.json({ success: true, imported: items.length, defaultPriceTokens: 500 });
    } catch (error) {
      res.status(502).json({ error: error instanceof Error ? error.message : 'Source catalog sync failed.' });
    }
  });


  app.post('/api/admin/avatar-decorations/import', requireOwner, (req: AuthedRequest, res) => {
    const items = req.body?.items;
    if (!Array.isArray(items) || items.length < 1 || items.length > 1000) {
      res.status(400).json({ error: 'Provide between 1 and 1,000 decoration items.' }); return;
    }
    const now = new Date().toISOString();
    let imported = 0;
    try {
      db.transaction(() => {
        for (let index = 0; index < items.length; index += 1) {
          const item = items[index];
          const id = typeof item?.id === 'string' ? item.id.trim().toLowerCase() : '';
          const name = typeof item?.name === 'string' ? item.name.trim() : '';
          const description = typeof item?.description === 'string' ? item.description.trim() : '';
          const imageUrl = typeof item?.imageUrl === 'string' ? item.imageUrl.trim() : '';
          const category = typeof item?.category === 'string' ? item.category.trim().slice(0, 40) : 'general';
          const priceTokens = Number(item?.priceTokens);
          const sortOrder = Number.isSafeInteger(Number(item?.sortOrder)) ? Number(item.sortOrder) : index;
          const sourceUrl = typeof item?.sourceUrl === 'string' ? item.sourceUrl.trim().slice(0, 2048) : '';
          let secureImage = false;
          try { secureImage = new URL(imageUrl).protocol === 'https:'; } catch { secureImage = false; }
          if (!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(id) || !name || name.length > 80 ||
              description.length > 500 || !secureImage || imageUrl.length > 2048 ||
              !Number.isSafeInteger(priceTokens) || priceTokens < 1 || priceTokens > 1000000000) {
            throw new Error(`Invalid decoration at item ${index + 1}.`);
          }
          db.prepare(
            `INSERT INTO avatar_decoration_catalog
             (id, name, description, image_url, category, price_tokens, active, sort_order, source_url, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description,
               image_url = excluded.image_url, category = excluded.category, price_tokens = excluded.price_tokens,
               active = excluded.active, sort_order = excluded.sort_order, source_url = excluded.source_url,
               updated_at = excluded.updated_at`
          ).run(id, name, description, imageUrl, category || 'general', priceTokens, item.active === false ? 0 : 1, sortOrder, sourceUrl, now, now);
          imported += 1;
        }
      })();
      res.json({ success: true, imported });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Catalog import failed.' });
    }
  });

  app.get('/api/admin/shop/products', requireOwner, (_req: AuthedRequest, res) => {
    const products = db.prepare(
      `SELECT id, name, description, image_url AS imageUrl, category, reward_type AS rewardType,
              reward_config_json AS rewardConfigJson, stripe_enabled AS stripeEnabled,
              stripe_price_cents AS stripePriceCents, token_enabled AS tokenEnabled,
              token_price AS tokenPrice, active, created_at AS createdAt, updated_at AS updatedAt
       FROM shop_products ORDER BY created_at DESC`
    ).all();
    res.json({ products });
  });

  const validateShopProduct = (body: any): { value?: any; error?: string } => {
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const description = typeof body?.description === 'string' ? body.description.trim() : '';
    const imageUrl = typeof body?.imageUrl === 'string' ? body.imageUrl.trim() : '';
    const category = typeof body?.category === 'string' ? body.category.trim().toLowerCase() : 'general';
    const rewardType = body?.rewardType;
    const stripeEnabled = body?.stripeEnabled === true;
    const tokenEnabled = body?.tokenEnabled === true;
    const stripePriceCents = Number(body?.stripePriceCents);
    const tokenPrice = Number(body?.tokenPrice);
    const active = body?.active !== false;
    const rewardConfig = body?.rewardConfig && typeof body.rewardConfig === 'object' && !Array.isArray(body.rewardConfig)
      ? body.rewardConfig : {};
    if (!name || name.length > 80 || description.length > 1000 || imageUrl.length > 2048 ||
        (imageUrl && !/^https:\/\//i.test(imageUrl)) || !/^[a-z0-9_-]{1,40}$/.test(category)) {
      return { error: 'Enter a valid product name, description, image URL and category.' };
    }
    if (!['premium', 'tokens', 'image-host', 'badge', 'custom', 'manual'].includes(rewardType)) {
      return { error: 'Select a supported reward type.' };
    }
    if ((!stripeEnabled && !tokenEnabled) ||
        (stripeEnabled && (!Number.isSafeInteger(stripePriceCents) || stripePriceCents < 1 || stripePriceCents > 100000000)) ||
        (tokenEnabled && (!Number.isSafeInteger(tokenPrice) || tokenPrice < 1 || tokenPrice > 100000000))) {
      return { error: 'Enable at least one payment method and enter a valid price for each enabled method.' };
    }
    if (JSON.stringify(rewardConfig).length > 4000) return { error: 'Reward configuration is too large.' };
    if (rewardType === 'tokens' && (!Number.isSafeInteger(Number(rewardConfig.tokens)) || Number(rewardConfig.tokens) < 1 || Number(rewardConfig.tokens) > 1000000)) {
      return { error: 'Token rewards require a whole-number tokens amount between 1 and 1,000,000.' };
    }
    if (rewardType === 'premium' && (!Number.isSafeInteger(Number(rewardConfig.durationDays ?? 0)) || Number(rewardConfig.durationDays ?? 0) < 0 || Number(rewardConfig.durationDays ?? 0) > 3650)) {
      return { error: 'Premium duration must be 0 (permanent) or between 1 and 3,650 days.' };
    }
    if (rewardType === 'badge') {
      const badgeId = typeof rewardConfig.badgeId === 'string' ? rewardConfig.badgeId.trim() : '';
      if (!badgeId || !db.prepare('SELECT id FROM badges WHERE id = ?').get(badgeId)) return { error: 'Choose an existing VEXRA badge.' };
    }
    return { value: { name, description, imageUrl, category, rewardType, rewardConfigJson: JSON.stringify(rewardConfig),
      stripeEnabled, stripePriceCents: stripeEnabled ? stripePriceCents : 0,
      tokenEnabled, tokenPrice: tokenEnabled ? tokenPrice : 0, active } };
  };

  app.post('/api/admin/shop/products', requireOwner, (req: AuthedRequest, res) => {
    const parsed = validateShopProduct(req.body);
    if (!parsed.value) { res.status(400).json({ error: parsed.error }); return; }
    const p = parsed.value;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO shop_products
       (id, name, description, image_url, category, reward_type, reward_config_json,
        stripe_enabled, stripe_price_cents, token_enabled, token_price, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, p.name, p.description, p.imageUrl, p.category, p.rewardType, p.rewardConfigJson,
      p.stripeEnabled ? 1 : 0, p.stripePriceCents, p.tokenEnabled ? 1 : 0, p.tokenPrice, p.active ? 1 : 0, now, now);
    res.status(201).json({ success: true, id });
  });

  app.put('/api/admin/shop/products/:productId', requireOwner, (req: AuthedRequest, res) => {
    const parsed = validateShopProduct(req.body);
    if (!parsed.value) { res.status(400).json({ error: parsed.error }); return; }
    const p = parsed.value;
    const result = db.prepare(
      `UPDATE shop_products SET name = ?, description = ?, image_url = ?, category = ?, reward_type = ?,
       reward_config_json = ?, stripe_enabled = ?, stripe_price_cents = ?, token_enabled = ?, token_price = ?,
       active = ?, updated_at = ? WHERE id = ?`
    ).run(p.name, p.description, p.imageUrl, p.category, p.rewardType, p.rewardConfigJson,
      p.stripeEnabled ? 1 : 0, p.stripePriceCents, p.tokenEnabled ? 1 : 0, p.tokenPrice,
      p.active ? 1 : 0, new Date().toISOString(), req.params.productId);
    if (!result.changes) { res.status(404).json({ error: 'Shop product not found.' }); return; }
    res.json({ success: true });
  });

  app.delete('/api/admin/shop/products/:productId', requireOwner, (req: AuthedRequest, res) => {
    const result = db.prepare('DELETE FROM shop_products WHERE id = ?').run(req.params.productId);
    if (!result.changes) { res.status(404).json({ error: 'Shop product not found.' }); return; }
    res.json({ success: true });
  });

  app.post('/api/shop/products/:productId/checkout', checkoutLimiter, requireAuth, async (req: AuthedRequest, res) => {
    const product = db.prepare(
      'SELECT * FROM shop_products WHERE id = ? AND active = 1 AND stripe_enabled = 1'
    ).get(req.params.productId) as any;
    if (!product) { res.status(404).json({ error: 'This product is unavailable for Stripe checkout.' }); return; }
    if (!config.stripeSecretKey || !config.frontendUrl) { res.status(503).json({ error: 'Stripe is not configured.' }); return; }
    const now = new Date().toISOString();
    const orderId = crypto.randomUUID();
    try {
      db.prepare(
        `INSERT INTO shop_orders
         (id, user_id, product_id, product_name, reward_type, reward_config_json, payment_method, amount_paid, currency, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'stripe', ?, 'eur', 'pending', ?, ?)`
      ).run(orderId, req.authUser!.id, product.id, product.name, product.reward_type, product.reward_config_json, product.stripe_price_cents, now, now);
      const session = await getStripeClient()!.checkout.sessions.create({
        mode: 'payment',
        client_reference_id: req.authUser!.id,
        customer_email: req.authUser!.email,
        line_items: [{
          price_data: {
            currency: 'eur',
            unit_amount: Number(product.stripe_price_cents),
            product_data: { name: product.name, description: String(product.description || '').slice(0, 500) || 'VEXRA digital product' },
          },
          quantity: 1,
        }],
        success_url: `${config.frontendUrl}/dashboard?tab=shop&checkout=success`,
        cancel_url: `${config.frontendUrl}/dashboard?tab=shop&checkout=cancelled`,
        metadata: { product: 'shop-product', shopOrderId: orderId, vexraUserId: req.authUser!.id, userId: req.authUser!.id },
      });
      if (!session.url) throw new Error('Stripe did not return a checkout URL.');
      db.prepare('UPDATE shop_orders SET stripe_session_id = ?, updated_at = ? WHERE id = ?').run(session.id, new Date().toISOString(), orderId);
      res.status(201).json({ url: session.url });
    } catch (error) {
      db.prepare("UPDATE shop_orders SET status = 'failed', updated_at = ? WHERE id = ?").run(new Date().toISOString(), orderId);
      res.status(502).json({ error: error instanceof Error ? error.message : 'Unable to create Stripe checkout.' });
    }
  });

  app.post('/api/shop/products/:productId/purchase', checkoutLimiter, requireAuth, (req: AuthedRequest, res) => {
    const product = db.prepare(
      'SELECT * FROM shop_products WHERE id = ? AND active = 1 AND token_enabled = 1'
    ).get(req.params.productId) as any;
    if (!product) { res.status(404).json({ error: 'This product is unavailable for Tokens payment.' }); return; }
    const userId = req.authUser!.id;
    const now = new Date().toISOString();
    const orderId = crypto.randomUUID();
    try {
      const result = db.transaction(() => {
        db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(userId, now);
        const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(userId) as { balance: number };
        const cost = Number(product.token_price);
        if (!Number.isSafeInteger(cost) || cost < 1 || Number(wallet.balance) < cost) throw new Error('You do not have enough VEXRA Tokens.');
        db.prepare(
          `INSERT INTO shop_orders
           (id, user_id, product_id, product_name, reward_type, reward_config_json, payment_method, amount_paid, currency, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'tokens', ?, 'tokens', 'pending', ?, ?)`
        ).run(orderId, userId, product.id, product.name, product.reward_type, product.reward_config_json, cost, now, now);
        const balance = Number(wallet.balance) - cost;
        db.prepare('UPDATE token_wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(balance, now, userId);
        db.prepare("INSERT INTO token_transactions (id, user_id, amount, balance_after, type, reference_id, description, created_at) VALUES (?, ?, ?, ?, 'purchase', ?, ?, ?)")
          .run(crypto.randomUUID(), userId, -cost, balance, `shop-purchase:${orderId}`, `Purchased ${product.name}`, now);
        const fulfillmentStatus = fulfillShopOrder(orderId, userId, now);
        return { balance: Number((db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(userId) as { balance: number }).balance), fulfillmentStatus };
      })();
      res.json({ success: true, orderId, balance: result.balance, status: result.fulfillmentStatus });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to complete Tokens purchase.' });
    }
  });

  // Owner-only VEXRA Tokens wallet management.
  app.get('/api/admin/tokens/user', requireOwner, (req: AuthedRequest, res) => {
    const identifier = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    if (!identifier) { res.status(400).json({ error: 'Enter a username or email address.' }); return; }
    const target = db.prepare(
      'SELECT id, username, email FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) LIMIT 1'
    ).get(identifier.replace(/^@/, ''), identifier) as { id: string; username: string; email: string } | undefined;
    if (!target) { res.status(404).json({ error: 'No user found with that username or email.' }); return; }
    const now = new Date().toISOString();
    db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(target.id, now);
    const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(target.id) as { balance: number };
    const transactions = db.prepare(
      'SELECT id, amount, balance_after AS balanceAfter, type, description, created_at AS createdAt FROM token_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20'
    ).all(target.id);
    res.json({ user: { ...target, balance: Number(wallet.balance || 0) }, transactions });
  });

  app.post('/api/admin/tokens/users/:userId', requireOwner, (req: AuthedRequest, res) => {
    const userId = String(req.params.userId || '').trim();
    const amount = Number(req.body?.amount);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
    if (!userId || !Number.isSafeInteger(amount) || amount === 0 || Math.abs(amount) > 1000000000) {
      res.status(400).json({ error: 'Enter a non-zero whole number of Tokens (maximum 1,000,000,000).' }); return;
    }
    if (!reason) { res.status(400).json({ error: 'A reason is required for every token adjustment.' }); return; }
    const target = db.prepare('SELECT id, username FROM users WHERE id = ?').get(userId) as { id: string; username: string } | undefined;
    if (!target) { res.status(404).json({ error: 'User not found.' }); return; }
    const now = new Date().toISOString();
    try {
      const balance = db.transaction(() => {
        db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(userId, now);
        const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(userId) as { balance: number };
        const nextBalance = Number(wallet.balance || 0) + amount;
        if (nextBalance < 0) throw new Error('INSUFFICIENT_TOKENS');
        db.prepare('UPDATE token_wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(nextBalance, now, userId);
        db.prepare(
          "INSERT INTO token_transactions (id, user_id, amount, balance_after, type, reference_id, description, created_at) VALUES (?, ?, ?, ?, 'admin_adjustment', ?, ?, ?)"
        ).run(crypto.randomUUID(), userId, amount, nextBalance, `admin-token-adjustment:${crypto.randomUUID()}`, reason, now);
        recordAuditLog({
          action: 'tokens_adjusted',
          actor: { id: req.authUser!.id, username: req.authUser!.username, role: req.authUser!.role },
          targetUserId: target.id,
          targetUsername: target.username,
          reason,
          metadata: { amount, balanceAfter: nextBalance },
        });
        return nextBalance;
      })();
      res.json({ success: true, balance, message: `${amount > 0 ? 'Added' : 'Removed'} ${Math.abs(amount).toLocaleString()} Tokens for @${target.username}.` });
    } catch (error) {
      if (error instanceof Error && error.message === 'INSUFFICIENT_TOKENS') {
        res.status(400).json({ error: 'The user does not have enough Tokens for this deduction.' }); return;
      }
      res.status(500).json({ error: 'Unable to adjust this user\'s Token balance.' });
    }
  });

  app.post('/api/admin/tokens/all', requireOwner, (req: AuthedRequest, res) => {
    const amount = Number(req.body?.amount);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000000) {
      res.status(400).json({ error: 'Enter a whole number between 1 and 1,000,000,000 Tokens per user.' }); return;
    }
    if (!reason) { res.status(400).json({ error: 'A reason is required for this bulk token adjustment.' }); return; }
    const now = new Date().toISOString();
    try {
      const result = db.transaction(() => {
        const users = db.prepare('SELECT id, username FROM users ORDER BY created_at ASC').all() as Array<{ id: string; username: string }>;
        const insertWallet = db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)');
        const readWallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?');
        const updateWallet = db.prepare('UPDATE token_wallets SET balance = ?, updated_at = ? WHERE user_id = ?');
        const insertTransaction = db.prepare("INSERT INTO token_transactions (id, user_id, amount, balance_after, type, reference_id, description, created_at) VALUES (?, ?, ?, ?, 'admin_adjustment', ?, ?, ?)");
        for (const target of users) {
          insertWallet.run(target.id, now);
          const wallet = readWallet.get(target.id) as { balance: number };
          const nextBalance = Number(wallet.balance || 0) + amount;
          if (!Number.isSafeInteger(nextBalance)) throw new Error('TOKEN_BALANCE_OVERFLOW');
          updateWallet.run(nextBalance, now, target.id);
          insertTransaction.run(crypto.randomUUID(), target.id, amount, nextBalance, `admin-token-bulk:${crypto.randomUUID()}`, reason, now);
        }
        recordAuditLog({
          action: 'tokens_bulk_adjusted',
          actor: { id: req.authUser!.id, username: req.authUser!.username, role: req.authUser!.role },
          reason,
          metadata: { amountPerUser: amount, updatedUsers: users.length, totalTokensAdded: amount * users.length },
        });
        return { updatedUsers: users.length, totalTokensAdded: amount * users.length };
      })();
      res.json({ success: true, ...result, message: `Added ${amount.toLocaleString()} Tokens to ${result.updatedUsers.toLocaleString()} users.` });
    } catch (error) {
      if (error instanceof Error && error.message === 'TOKEN_BALANCE_OVERFLOW') {
        res.status(400).json({ error: 'A user balance would exceed the supported safe integer range.' }); return;
      }
      res.status(500).json({ error: 'Unable to apply the bulk token adjustment.' });
    }
  });

  app.get('/api/admin/shop/orders', requireOwner, (_req: AuthedRequest, res) => {
    const orders = db.prepare(
      `SELECT o.id, o.user_id AS userId, u.username, u.email, o.product_name AS productName,
              o.reward_type AS rewardType, o.payment_method AS paymentMethod, o.amount_paid AS amountPaid,
              o.currency, o.status, o.created_at AS createdAt, o.updated_at AS updatedAt
       FROM shop_orders o JOIN users u ON u.id = o.user_id ORDER BY o.created_at DESC LIMIT 500`
    ).all();
    res.json({ orders });
  });

  app.patch('/api/admin/shop/orders/:orderId/status', requireOwner, (req: AuthedRequest, res) => {
    const status = req.body?.status;
    if (!['pending_delivery', 'completed', 'failed'].includes(status)) {
      res.status(400).json({ error: 'Choose a valid order status.' }); return;
    }
    const result = db.prepare('UPDATE shop_orders SET status = ?, updated_at = ? WHERE id = ? AND status IN (\'pending_delivery\', \'paid\', \'pending\')')
      .run(status, new Date().toISOString(), req.params.orderId);
    if (!result.changes) { res.status(404).json({ error: 'Pending shop order not found.' }); return; }
    res.json({ success: true });
  });

  app.patch('/api/admin/reward-claims/:claimId/status', requireOwner, (req: AuthedRequest, res) => {
    const status = req.body?.status;
    if (!['Pending', 'Pending Delivery', 'Completed'].includes(status)) {
      res.status(400).json({ error: 'Invalid reward status.' }); return;
    }
    const result = db.prepare('UPDATE reward_claims SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, new Date().toISOString(), req.params.claimId);
    if (!result.changes) { res.status(404).json({ error: 'Reward claim not found.' }); return; }
    res.json({ success: true });
  });

  // Dashboard: Get full profile bundle
  app.get('/api/dashboard/profile', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    refreshExpiredPremiumIfNeeded(userId);
    const user = db
      .prepare('SELECT id, username, email, email_verified, is_admin, role, staff_role, account_status, created_at FROM users WHERE id = ?')
      .get(userId) as Pick<
      UserRow,
      'id' | 'username' | 'email' | 'email_verified' | 'is_admin' | 'role' | 'staff_role' | 'account_status' | 'created_at'
    > | undefined;
    if (!user) {
      res.status(404).json({ error: 'Account not found. Please sign in again.' });
      return;
    }
    let profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as ProfileRow | undefined;
    if (!profile) {
      const now = new Date().toISOString();
      db.prepare(
        'INSERT OR IGNORE INTO profiles (user_id, display_name, bio, updated_at) VALUES (?, ?, ?, ?)'
      ).run(userId, user.username, 'Minimalist digital space on vexra.wtf', now);
      profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as ProfileRow | undefined;
    }
    if (!profile) {
      res.status(500).json({ error: 'Your profile could not be initialized. Please contact support.' });
      return;
    }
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
      user: serializeAuthUser(user),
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
      .prepare('SELECT id, username, email, email_verified, is_admin, role, staff_role, account_status, created_at FROM users WHERE id = ?')
      .get(userId) as Pick<
      UserRow,
      'id' | 'username' | 'email' | 'email_verified' | 'is_admin' | 'role' | 'staff_role' | 'account_status' | 'created_at'
    >;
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
    const customCss = body.customCss === undefined ? (currentProfile.custom_css || '') : sanitizeProfileCss(body.customCss);
    const premiumCardMarkers = [
      '/* VEXRA_CARD_LAYOUT_NEON */',
      '/* VEXRA_CARD_LAYOUT_GLASS */',
      '/* VEXRA_CARD_LAYOUT_LUXURY */',
      '/* VEXRA_PROFILE_THEME_SUNSET */',
      '/* VEXRA_PROFILE_THEME_HOLOGRAPHIC */',
      '/* VEXRA_PROFILE_THEME_RUBY */',
      '/* VEXRA_LOOK_CRIMSON */',
    ];
    const requestsPremiumCard = premiumCardMarkers.some((marker) => customCss?.includes(marker));
    if (requestsPremiumCard) {
      refreshExpiredPremiumIfNeeded(req.authUser!.id);
      const entitlement = db.prepare('SELECT has_premium, premium_expires_at FROM users WHERE id = ?').get(req.authUser!.id) as { has_premium: number; premium_expires_at: string | null } | undefined;
      const premiumExpiry = entitlement?.premium_expires_at ? new Date(entitlement.premium_expires_at).getTime() : 0;
      const premiumActive = Boolean(entitlement?.has_premium) && (!entitlement?.premium_expires_at || premiumExpiry > Date.now());
      if (!premiumActive) {
        res.status(403).json({ error: 'VEXRA Premium is required to use this profile card layout.' });
        return;
      }
    }
    if (customCss === null) {
      res.status(400).json({ error: 'Custom CSS is invalid or contains unsupported code.' });
      return;
    }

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
          click_to_enter = ?, enter_text = ?, show_views = ?, is_published = ?, custom_css = ?, updated_at = ?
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
        customCss,
        now,
        userId
      );
    })();

    const updatedUser = db
      .prepare('SELECT id, username, email, email_verified, is_admin, role, staff_role, account_status, created_at FROM users WHERE id = ?')
      .get(userId) as Pick<
      UserRow,
      'id' | 'username' | 'email' | 'email_verified' | 'is_admin' | 'role' | 'staff_role' | 'account_status' | 'created_at'
    >;
    const updatedProfile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as ProfileRow;

    res.json({
      user: serializeAuthUser(updatedUser),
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
    const days = rangeParam === '30d' ? 30 : rangeParam === '14d' ? 14 : rangeParam === 'all' ? 90 : 7;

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
    refreshExpiredPremiumIfNeeded(userId);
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
    refreshExpiredPremiumIfNeeded(userId);
    const userRow = db
      .prepare(
        `SELECT staff_role, helper_eligible, has_premium, premium_expires_at, creator_verified, donated_eur, gifted_count, has_image_host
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

  const TOKEN_PACKS = config.tokenPacks;
  const tokenPacksConfigured = TOKEN_PACKS.every((pack) =>
    Number.isSafeInteger(pack.tokens) && pack.tokens > 0 &&
    Number.isSafeInteger(pack.priceCents) && pack.priceCents > 0
  );

  app.get('/api/shop/tokens', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const now = new Date().toISOString();
    db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(userId, now);
    const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(userId) as { balance: number };
    const transactions = db.prepare(
      'SELECT id, amount, balance_after, type, description, created_at FROM token_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 25'
    ).all(userId);
    res.json({ balance: wallet.balance, packs: TOKEN_PACKS.filter(p => Number.isSafeInteger(p.tokens) && p.tokens > 0 && Number.isSafeInteger(p.priceCents) && p.priceCents > 0).map(p => ({ id: p.id, tokens: p.tokens, priceEur: p.priceCents / 100, label: p.label })), transactions });
  });

  app.get('/api/shop/tokens/users/search', requireAuth, socialActionLimiter, (req: AuthedRequest, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().replace(/^@/, '') : '';
    if (query.length < 2 || query.length > 32 || !/^[a-zA-Z0-9_.-]+$/.test(query)) {
      res.status(400).json({ error: 'Enter at least 2 valid username characters.' }); return;
    }
    const users = db.prepare(
      `SELECT u.id AS userId, u.username
       FROM users u
       WHERE u.id != ? AND u.account_status = 'active'
         AND u.username LIKE ? COLLATE NOCASE
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks b
           WHERE (b.blocker_user_id = ? AND b.blocked_user_id = u.id)
              OR (b.blocker_user_id = u.id AND b.blocked_user_id = ?)
         )
       ORDER BY CASE WHEN u.username = ? COLLATE NOCASE THEN 0 ELSE 1 END,
                u.username COLLATE NOCASE ASC
       LIMIT 15`
    ).all(req.authUser!.id, `%${query}%`, req.authUser!.id, req.authUser!.id, query);
    res.json({ users });
  });

  app.post('/api/shop/tokens/transfer', requireAuth, socialActionLimiter, (req: AuthedRequest, res) => {
    const senderId = req.authUser!.id;
    const recipientId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    const amount = Number(req.body?.amount);
    if (!recipientId || recipientId === senderId) { res.status(400).json({ error: 'Choose another VEXRA user.' }); return; }
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1000000000) {
      res.status(400).json({ error: 'Enter a whole number between 1 and 1,000,000,000 Tokens.' }); return;
    }
    const recipient = db.prepare("SELECT id, username FROM users WHERE id = ? AND account_status = 'active'").get(recipientId) as { id: string; username: string } | undefined;
    if (!recipient) { res.status(404).json({ error: 'This user could not be found.' }); return; }
    const blocked = db.prepare(
      'SELECT 1 FROM user_blocks WHERE (blocker_user_id = ? AND blocked_user_id = ?) OR (blocker_user_id = ? AND blocked_user_id = ?) LIMIT 1'
    ).get(senderId, recipientId, recipientId, senderId);
    if (blocked) { res.status(403).json({ error: 'Token transfers are unavailable between these accounts.' }); return; }
    const now = new Date().toISOString();
    const referenceId = `token-transfer:${crypto.randomUUID()}`;
    try {
      const result = db.transaction(() => {
        db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(senderId, now);
        db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(recipientId, now);
        const debit = db.prepare('UPDATE token_wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ? AND balance >= ?').run(amount, now, senderId, amount);
        if (debit.changes !== 1) throw new Error('INSUFFICIENT_TOKENS');
        db.prepare('UPDATE token_wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(amount, now, recipientId);
        const senderBalance = Number((db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(senderId) as { balance: number }).balance);
        const recipientBalance = Number((db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(recipientId) as { balance: number }).balance);
        db.prepare("INSERT INTO token_transactions (id, user_id, amount, balance_after, type, reference_id, description, created_at) VALUES (?, ?, ?, ?, 'transfer', ?, ?, ?)")
          .run(crypto.randomUUID(), senderId, -amount, senderBalance, referenceId, `Sent ${amount.toLocaleString()} Tokens to @${recipient.username}`, now);
        db.prepare("INSERT INTO token_transactions (id, user_id, amount, balance_after, type, reference_id, description, created_at) VALUES (?, ?, ?, ?, 'transfer', ?, ?, ?)")
          .run(crypto.randomUUID(), recipientId, amount, recipientBalance, referenceId, `Received ${amount.toLocaleString()} Tokens from @${req.authUser!.username}`, now);
        return { senderBalance, recipientBalance };
      })();
      res.json({ success: true, amount, balance: result.senderBalance, recipient: { username: recipient.username } });
    } catch (error) {
      if (error instanceof Error && error.message === 'INSUFFICIENT_TOKENS') {
        res.status(400).json({ error: 'You do not have enough Tokens for this transfer.' }); return;
      }
      res.status(500).json({ error: 'Token transfer failed. No Tokens were transferred.' });
    }
  });

  // Shared seasonal Christmas tree. One ornament and 300 tokens per user per UTC day.
  app.get('/api/christmas-tree', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const today = new Date().toISOString().slice(0, 10);
    const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(userId) as { balance: number } | undefined;
    // Keep the tree responsive as the event grows: render the latest 42
    // ornaments while retaining the complete history and total count.
    const ornaments = db.prepare(
      'SELECT id, username, color, created_at AS createdAt FROM christmas_tree_ornaments WHERE id IN (SELECT id FROM christmas_tree_ornaments ORDER BY created_at DESC LIMIT 42) ORDER BY created_at ASC'
    ).all() as Array<{ id: string; username: string; color: string; createdAt: string }>;
    const ornamentCount = db.prepare(
      'SELECT COUNT(*) AS total FROM christmas_tree_ornaments'
    ).get() as { total: number };
    const decoratedToday = Boolean(db.prepare(
      'SELECT id FROM christmas_tree_ornaments WHERE user_id = ? AND event_day = ?'
    ).get(userId, today));
    const roleEarned = Boolean(db.prepare(
      "SELECT id FROM user_badges WHERE user_id = ? AND badge_id = 'christmas-spirit'"
    ).get(userId));
    res.json({
      ornaments,
      decoratedToday,
      balance: Number(wallet?.balance || 0),
      totalOrnaments: Number(ornamentCount?.total || 0),
      roleEarned,
    });
  });

  app.post('/api/christmas-tree/ornaments', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const username = req.authUser!.username;
    const allowedColors = new Set(['#F87171', '#FBBF24', '#60A5FA', '#34D399', '#C084FC', '#F9A8D4']);
    const color = typeof req.body?.color === 'string' && allowedColors.has(req.body.color)
      ? req.body.color
      : '#F87171';
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const existing = db.prepare(
      'SELECT id FROM christmas_tree_ornaments WHERE user_id = ? AND event_day = ?'
    ).get(userId, today);
    if (existing) {
      res.status(409).json({ error: 'You have already decorated the tree today. Come back tomorrow!' });
      return;
    }

    try {
      const result = db.transaction(() => {
        const firstTime = !db.prepare(
          'SELECT id FROM christmas_tree_ornaments WHERE user_id = ? LIMIT 1'
        ).get(userId);
        const ornamentId = crypto.randomUUID();
        db.prepare(
          'INSERT INTO christmas_tree_ornaments (id, user_id, username, color, event_day, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(ornamentId, userId, username, color, today, now);

        db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(userId, now);
        const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(userId) as { balance: number };
        const balance = Number(wallet.balance || 0) + 300;
        db.prepare('UPDATE token_wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(balance, now, userId);
        db.prepare(
          "INSERT INTO token_transactions (id, user_id, amount, balance_after, type, reference_id, description, created_at) VALUES (?, ?, 300, ?, 'admin_adjustment', ?, ?, ?)"
        ).run(crypto.randomUUID(), userId, balance, `christmas-tree:${userId}:${today}`, 'Christmas tree daily ornament reward', now);

        if (firstTime) {
          db.prepare(
            "INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, awarded_by, awarded_at) VALUES (?, ?, 'christmas-spirit', 'christmas-tree', ?)"
          ).run(crypto.randomUUID(), userId, now);
        }
        return { ornament: { id: ornamentId, username, color, createdAt: now }, balance, firstTime };
      })();
      res.status(201).json({
        success: true,
        ornament: result.ornament,
        balance: result.balance,
        awardedTokens: 300,
        roleEarned: result.firstTime,
        firstTime: result.firstTime,
      });
    } catch (error) {
      const duplicate = db.prepare(
        'SELECT id FROM christmas_tree_ornaments WHERE user_id = ? AND event_day = ?'
      ).get(userId, today);
      if (duplicate) {
        res.status(409).json({ error: 'You have already decorated the tree today. Come back tomorrow!' });
        return;
      }
      res.status(500).json({ error: 'Unable to add your ornament. Please try again.' });
    }
  });

  app.post('/api/shop/tokens/checkout', checkoutLimiter, requireAuth, async (req: AuthedRequest, res) => {
    if (!tokenPacksConfigured) { res.status(503).json({ error: 'Tokens packages are not configured on the server.' }); return; }
    const pack = TOKEN_PACKS.find(p => p.id === req.body?.packId);
    if (!pack) { res.status(400).json({ error: 'Select a valid Tokens package.' }); return; }
    if (!config.stripeSecretKey || !config.frontendUrl) {
      res.status(503).json({ error: 'Stripe is not configured.' }); return;
    }
    try {
      const session = await getStripeClient()!.checkout.sessions.create({
        mode: 'payment',
        client_reference_id: req.authUser!.id,
        customer_email: req.authUser!.email,
        line_items: [{ price_data: { currency: 'eur', unit_amount: pack.priceCents, product_data: { name: `VEXRA ${pack.label}`, description: `${pack.tokens} VEXRA Tokens` } }, quantity: 1 }],
        success_url: `${config.frontendUrl}/dashboard?tab=shop&checkout=success`,
        cancel_url: `${config.frontendUrl}/dashboard?tab=shop&checkout=cancelled`,
        metadata: { vexraUserId: req.authUser!.id, userId: req.authUser!.id, product: 'tokens', tokenPackId: pack.id },
      });
      if (!session.url) { res.status(502).json({ error: 'Stripe did not return a checkout URL.' }); return; }
      res.status(201).json({ url: session.url });
    } catch {
      res.status(502).json({ error: 'Unable to create Tokens checkout session.' });
    }
  });

  // Social Hub: friendship requests, friends, blocks and session-based presence.
  app.get('/api/friends', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const friends = db.prepare(
      `SELECT u.id AS userId, u.username, f.created_at AS friendsSince,
              CASE WHEN EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.id AND s.expires_at > ? AND s.last_seen_at > ?) THEN 1 ELSE 0 END AS online
       FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.requester_user_id = ? THEN f.addressee_user_id ELSE f.requester_user_id END
       WHERE f.status = 'accepted' AND (f.requester_user_id = ? OR f.addressee_user_id = ?)
         AND u.account_status = 'active'
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_user_id = ? AND b.blocked_user_id = u.id) OR (b.blocker_user_id = u.id AND b.blocked_user_id = ?))
       ORDER BY online DESC, u.username COLLATE NOCASE ASC`
    ).all(new Date().toISOString(), new Date(Date.now() - 5 * 60 * 1000).toISOString(), userId, userId, userId, userId, userId);
    const incoming = db.prepare(
      `SELECT f.id, u.id AS userId, u.username, f.created_at AS createdAt
       FROM friendships f JOIN users u ON u.id = f.requester_user_id
       WHERE f.addressee_user_id = ? AND f.status = 'pending'
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_user_id = ? AND b.blocked_user_id = u.id) OR (b.blocker_user_id = u.id AND b.blocked_user_id = ?))
       ORDER BY f.created_at DESC`
    ).all(userId, userId, userId);
    const outgoing = db.prepare(
      `SELECT f.id, u.id AS userId, u.username, f.created_at AS createdAt
       FROM friendships f JOIN users u ON u.id = f.addressee_user_id
       WHERE f.requester_user_id = ? AND f.status = 'pending'
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_user_id = ? AND b.blocked_user_id = u.id) OR (b.blocker_user_id = u.id AND b.blocked_user_id = ?))
       ORDER BY f.created_at DESC`
    ).all(userId, userId, userId);
    const blocked = db.prepare(
      'SELECT u.id AS userId, u.username, b.created_at AS blockedAt FROM user_blocks b JOIN users u ON u.id = b.blocked_user_id WHERE b.blocker_user_id = ? ORDER BY b.created_at DESC'
    ).all(userId);
    res.json({ friends, incoming, outgoing, blocked });
  });

  app.get('/api/friends/search', requireAuth, socialActionLimiter, (req: AuthedRequest, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().replace(/^@/, '') : '';
    if (query.length < 2 || query.length > 32 || !/^[a-zA-Z0-9_.-]+$/.test(query)) {
      res.status(400).json({ error: 'Enter at least 2 valid username characters.' }); return;
    }
    const pattern = `%${query}%`;
    const users = db.prepare(
      `SELECT u.id AS userId, u.username,
              CASE WHEN EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.id AND s.expires_at > ? AND s.last_seen_at > ?) THEN 1 ELSE 0 END AS online,
              CASE WHEN EXISTS (SELECT 1 FROM friendships f WHERE f.status = 'accepted' AND ((f.requester_user_id = ? AND f.addressee_user_id = u.id) OR (f.addressee_user_id = ? AND f.requester_user_id = u.id))) THEN 1 ELSE 0 END AS isFriend,
              CASE WHEN EXISTS (SELECT 1 FROM friendships f WHERE f.status = 'pending' AND f.requester_user_id = ? AND f.addressee_user_id = u.id) THEN 1 ELSE 0 END AS requestSent,
              CASE WHEN EXISTS (SELECT 1 FROM friendships f WHERE f.status = 'pending' AND f.requester_user_id = u.id AND f.addressee_user_id = ?) THEN 1 ELSE 0 END AS requestReceived
       FROM users u
       WHERE u.id != ? AND u.account_status = 'active' AND u.username LIKE ? COLLATE NOCASE
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_user_id = ? AND b.blocked_user_id = u.id) OR (b.blocker_user_id = u.id AND b.blocked_user_id = ?))
       ORDER BY CASE WHEN u.username = ? COLLATE NOCASE THEN 0 ELSE 1 END, u.username COLLATE NOCASE ASC LIMIT 15`
    ).all(new Date().toISOString(), new Date(Date.now() - 5 * 60 * 1000).toISOString(), req.authUser!.id, req.authUser!.id, req.authUser!.id, req.authUser!.id, req.authUser!.id, pattern, req.authUser!.id, req.authUser!.id, query);
    res.json({ users });
  });

  app.post('/api/friends/requests', requireAuth, socialActionLimiter, (req: AuthedRequest, res) => {
    const targetId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    if (!targetId || targetId === req.authUser!.id) { res.status(400).json({ error: 'Choose another VEXRA user.' }); return; }
    const target = db.prepare("SELECT id, username FROM users WHERE id = ? AND account_status = 'active'").get(targetId) as { id: string; username: string } | undefined;
    if (!target) { res.status(404).json({ error: 'User not found.' }); return; }
    const blocked = db.prepare('SELECT 1 FROM user_blocks WHERE (blocker_user_id = ? AND blocked_user_id = ?) OR (blocker_user_id = ? AND blocked_user_id = ?) LIMIT 1').get(req.authUser!.id, targetId, targetId, req.authUser!.id);
    if (blocked) { res.status(409).json({ error: 'Friend requests are unavailable for this user.' }); return; }
    const existing = db.prepare(
      'SELECT id, requester_user_id AS requesterId, addressee_user_id AS addresseeId, status FROM friendships WHERE (requester_user_id = ? AND addressee_user_id = ?) OR (requester_user_id = ? AND addressee_user_id = ?) LIMIT 1'
    ).get(req.authUser!.id, targetId, targetId, req.authUser!.id) as { id: string; requesterId: string; addresseeId: string; status: string } | undefined;
    if (existing?.status === 'accepted') { res.status(409).json({ error: 'You are already friends.' }); return; }
    if (existing?.status === 'pending') {
      res.status(409).json({ error: existing.requesterId === req.authUser!.id ? 'Friend request already sent.' : 'This user has already sent you a request. Accept it in Incoming Requests.' }); return;
    }
    const now = new Date().toISOString();
    if (existing) {
      db.prepare("UPDATE friendships SET requester_user_id = ?, addressee_user_id = ?, status = 'pending', created_at = ?, updated_at = ? WHERE id = ?")
        .run(req.authUser!.id, targetId, now, now, existing.id);
    } else {
      db.prepare("INSERT INTO friendships (id, requester_user_id, addressee_user_id, status, created_at, updated_at) VALUES (?, ?, ?, 'pending', ?, ?)")
        .run(crypto.randomUUID(), req.authUser!.id, targetId, now, now);
    }
    res.status(201).json({ success: true, username: target.username });
  });

  app.patch('/api/friends/requests/:requestId', requireAuth, socialActionLimiter, (req: AuthedRequest, res) => {
    const decision = req.body?.decision;
    if (decision !== 'accepted' && decision !== 'rejected') { res.status(400).json({ error: 'Choose accept or reject.' }); return; }
    const request = db.prepare(
      "SELECT id, requester_user_id AS requesterId FROM friendships WHERE id = ? AND addressee_user_id = ? AND status = 'pending'"
    ).get(req.params.requestId, req.authUser!.id) as { id: string; requesterId: string } | undefined;
    if (!request) { res.status(404).json({ error: 'Incoming request not found.' }); return; }
    const blocked = db.prepare('SELECT 1 FROM user_blocks WHERE (blocker_user_id = ? AND blocked_user_id = ?) OR (blocker_user_id = ? AND blocked_user_id = ?) LIMIT 1').get(req.authUser!.id, request.requesterId, request.requesterId, req.authUser!.id);
    if (blocked) { res.status(409).json({ error: 'This request is no longer available.' }); return; }
    db.prepare('UPDATE friendships SET status = ?, updated_at = ? WHERE id = ? AND addressee_user_id = ?')
      .run(decision, new Date().toISOString(), request.id, req.authUser!.id);
    res.json({ success: true, status: decision });
  });

  app.delete('/api/friends/:userId', requireAuth, socialActionLimiter, (req: AuthedRequest, res) => {
    const otherId = req.params.userId;
    db.prepare("DELETE FROM friendships WHERE status = 'accepted' AND ((requester_user_id = ? AND addressee_user_id = ?) OR (requester_user_id = ? AND addressee_user_id = ?))")
      .run(req.authUser!.id, otherId, otherId, req.authUser!.id);
    res.json({ success: true });
  });

  app.post('/api/friends/blocks/:userId', requireAuth, socialActionLimiter, (req: AuthedRequest, res) => {
    const otherId = req.params.userId;
    if (!otherId || otherId === req.authUser!.id) { res.status(400).json({ error: 'You cannot block this user.' }); return; }
    const target = db.prepare('SELECT id FROM users WHERE id = ?').get(otherId);
    if (!target) { res.status(404).json({ error: 'User not found.' }); return; }
    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare('INSERT OR IGNORE INTO user_blocks (blocker_user_id, blocked_user_id, created_at) VALUES (?, ?, ?)').run(req.authUser!.id, otherId, now);
      db.prepare('DELETE FROM friendships WHERE (requester_user_id = ? AND addressee_user_id = ?) OR (requester_user_id = ? AND addressee_user_id = ?)').run(req.authUser!.id, otherId, otherId, req.authUser!.id);
    })();
    res.json({ success: true });
  });

  app.delete('/api/friends/blocks/:userId', requireAuth, socialActionLimiter, (req: AuthedRequest, res) => {
    db.prepare('DELETE FROM user_blocks WHERE blocker_user_id = ? AND blocked_user_id = ?').run(req.authUser!.id, req.params.userId);
    res.json({ success: true });
  });

  app.get('/api/clans', requireAuth, (req: AuthedRequest, res) => {
    const clans = db.prepare(
      `SELECT c.id, c.name, c.tag, c.description, c.icon_url AS iconUrl, c.banner_url AS bannerUrl, c.color, c.guild_tag_icon AS guildTagIcon, c.owner_user_id AS ownerUserId, c.created_at AS createdAt, COUNT(m.user_id) AS memberCount
       FROM clans c LEFT JOIN clan_members m ON m.clan_id = c.id GROUP BY c.id ORDER BY c.created_at DESC`
    ).all();
    const membership = db.prepare('SELECT clan_id AS clanId, role FROM clan_members WHERE user_id = ?').get(req.authUser!.id);
    const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(req.authUser!.id) as { balance: number } | undefined;
    res.json({ clans, membership: membership || null, balance: Number(wallet?.balance || 0), createCost: 2000 });
  });

  app.post('/api/clans', requireAuth, (req: AuthedRequest, res) => {
    if (!req.authUser!.emailVerified) { res.status(403).json({ error: 'Verify your email before creating a clan.' }); return; }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const tag = typeof req.body?.tag === 'string' ? req.body.tag.trim().toUpperCase() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';
    if (name.length < 3 || name.length > 32 || !/^(?:[A-Z]{4}|[0-9]{4})$/.test(tag)) {
      res.status(400).json({ error: 'Clan name must be 3–32 characters and tag must be exactly 4 letters or exactly 4 numbers.' }); return;
    }
    const existing = db.prepare('SELECT clan_id FROM clan_members WHERE user_id = ?').get(req.authUser!.id);
    if (existing) { res.status(409).json({ error: 'You are already a member of a clan.' }); return; }
    const now = new Date().toISOString();
    const clanId = crypto.randomUUID();
    try {
      db.transaction(() => {
        db.prepare('INSERT OR IGNORE INTO token_wallets (user_id, balance, updated_at) VALUES (?, 0, ?)').run(req.authUser!.id, now);
        const debit = db.prepare('UPDATE token_wallets SET balance = balance - 2000, updated_at = ? WHERE user_id = ? AND balance >= 2000').run(now, req.authUser!.id);
        if (debit.changes !== 1) throw new Error('INSUFFICIENT_TOKENS');
        db.prepare('INSERT INTO clans (id, name, tag, description, owner_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(clanId, name, tag, description, req.authUser!.id, now);
        db.prepare("INSERT INTO clan_members (clan_id, user_id, role, rank, joined_at) VALUES (?, ?, 'owner', 6, ?)").run(clanId, req.authUser!.id, now);
        const wallet = db.prepare('SELECT balance FROM token_wallets WHERE user_id = ?').get(req.authUser!.id) as { balance: number };
        db.prepare("INSERT INTO token_transactions (id, user_id, amount, balance_after, type, reference_id, description, created_at) VALUES (?, ?, -2000, ?, 'clan_create', ?, ?, ?)").run(crypto.randomUUID(), req.authUser!.id, wallet.balance, clanId, `Created clan [${tag}]`, now);
      })();
      res.status(201).json({ success: true, clanId, message: 'Clan created. 2,000 Tokens were deducted.' });
    } catch (error) {
      if (error instanceof Error && error.message === 'INSUFFICIENT_TOKENS') { res.status(400).json({ error: 'You need 2,000 Tokens to create a clan.' }); return; }
      if (String(error).toLowerCase().includes('unique')) { res.status(409).json({ error: 'That clan tag is already taken.' }); return; }
      res.status(500).json({ error: 'Could not create clan. No Tokens were deducted.' });
    }
  });

  const DEFAULT_CLAN_ROLE_PERMISSIONS = {
    5: { manageApplications: true, manageMembers: true, manageRoles: true, manageClanSettings: true },
    3: { manageApplications: false, manageMembers: false, manageRoles: false, manageClanSettings: true },
  } as const;
  type ClanPermissionKey = keyof typeof DEFAULT_CLAN_ROLE_PERMISSIONS[5];
  const getClanRolePermissions = (clanId: string, rank: number) => {
    const defaults = rank === 5 ? DEFAULT_CLAN_ROLE_PERMISSIONS[5] : DEFAULT_CLAN_ROLE_PERMISSIONS[3];
    const row = db.prepare('SELECT permissions_json AS permissionsJson FROM clan_role_permissions WHERE clan_id = ? AND rank = ?').get(clanId, rank) as { permissionsJson: string } | undefined;
    if (!row) return { ...defaults };
    try {
      const saved = JSON.parse(row.permissionsJson) as Partial<Record<ClanPermissionKey, boolean>>;
      return Object.fromEntries(Object.keys(defaults).map(key => [key, typeof saved[key as ClanPermissionKey] === 'boolean' ? saved[key as ClanPermissionKey] : defaults[key as ClanPermissionKey]])) as Record<ClanPermissionKey, boolean>;
    } catch { return { ...defaults }; }
  };
  const clanRoleCan = (clanId: string, rank: number, permission: ClanPermissionKey) => rank === 6 || ((rank === 5 || rank === 3) && getClanRolePermissions(clanId, rank)[permission]);

  app.get('/api/clans/:id', requireAuth, (req: AuthedRequest, res) => {
    const clan = db.prepare(
      `SELECT c.id, c.name, c.tag, c.description, c.icon_url AS iconUrl, c.banner_url AS bannerUrl,
              c.color, c.guild_tag_icon AS guildTagIcon, c.owner_user_id AS ownerUserId, c.created_at AS createdAt,
              COUNT(m.user_id) AS memberCount
       FROM clans c LEFT JOIN clan_members m ON m.clan_id = c.id
       WHERE c.id = ? GROUP BY c.id`
    ).get(req.params.id) as Record<string, unknown> | undefined;
    if (!clan) { res.status(404).json({ error: 'Clan not found.' }); return; }
    const members = db.prepare(
      `SELECT u.id AS userId, u.username, u.created_at AS joinedAt, cm.rank,
              CASE cm.rank WHEN 6 THEN 'Owner' WHEN 5 THEN 'Co-Owner'
                WHEN 3 THEN 'Admin' WHEN 2 THEN 'Member' ELSE 'Recruit' END AS rankName
       FROM clan_members cm JOIN users u ON u.id = cm.user_id
       WHERE cm.clan_id = ?
       ORDER BY cm.rank DESC, cm.joined_at ASC`
    ).all(req.params.id);
    const myMembership = db.prepare('SELECT rank FROM clan_members WHERE clan_id = ? AND user_id = ?')
      .get(req.params.id, req.authUser!.id) as { rank: number } | undefined;
    const ownApplication = db.prepare(
      'SELECT id, message, status, created_at AS createdAt, reviewed_at AS reviewedAt FROM clan_applications WHERE clan_id = ? AND user_id = ?'
    ).get(req.params.id, req.authUser!.id) || null;
    const myRank = Number(myMembership?.rank || 0);
    const clanPermissions = { 5: getClanRolePermissions(req.params.id, 5), 3: getClanRolePermissions(req.params.id, 3) };
    res.json({ clan, members, myRank, canManage: Boolean(myMembership && myMembership.rank >= 3), ownApplication, clanPermissions });
  });

  app.patch('/api/clans/:id/settings', requireAuth, (req: AuthedRequest, res) => {
    const actor = db.prepare('SELECT rank FROM clan_members WHERE clan_id = ? AND user_id = ?')
      .get(req.params.id, req.authUser!.id) as { rank: number } | undefined;
    if (!actor || !clanRoleCan(req.params.id, actor.rank, 'manageClanSettings')) { res.status(403).json({ error: 'You do not have permission to edit clan settings.' }); return; }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const tag = typeof req.body?.tag === 'string' ? req.body.tag.trim().toUpperCase() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';
    const iconUrl = typeof req.body?.iconUrl === 'string' ? req.body.iconUrl.trim().slice(0, 500) : '';
    const bannerUrl = typeof req.body?.bannerUrl === 'string' ? req.body.bannerUrl.trim().slice(0, 500) : '';
    const guildTagIcon = typeof req.body?.guildTagIcon === 'string' ? req.body.guildTagIcon.trim() : '';
    const validImageUrl = (value: string) => {
      if (!value) return true;
      try { const parsed = new URL(value); return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && value.length <= 500; }
      catch { return false; }
    };
    if (name.length < 3 || name.length > 32 || !/^(?:[A-Z]{4}|[0-9]{4})$/.test(tag)) {
      res.status(400).json({ error: 'Clan name must be 3–32 characters and Guild Tag must be exactly 4 letters or 4 numbers.' }); return;
    }
    if (!validImageUrl(iconUrl) || !validImageUrl(bannerUrl)) {
      res.status(400).json({ error: 'Clan images must use valid HTTP or HTTPS URLs.' }); return;
    }
    if (guildTagIcon.length > 12 || /[<>]/.test(guildTagIcon)) {
      res.status(400).json({ error: 'Choose a valid Guild Tag icon.' }); return;
    }
    try {
      db.prepare('UPDATE clans SET name = ?, tag = ?, description = ?, icon_url = ?, banner_url = ?, guild_tag_icon = ? WHERE id = ?')
        .run(name, tag, description, iconUrl, bannerUrl, guildTagIcon, req.params.id);
      res.json({ success: true });
    } catch (error) {
      if (String(error).toLowerCase().includes('unique')) { res.status(409).json({ error: 'That Guild Tag is already in use.' }); return; }
      res.status(500).json({ error: 'Could not save clan settings.' });
    }
  });

  app.post('/api/clans/:id/applications', requireAuth, (req: AuthedRequest, res) => {
    const clan = db.prepare('SELECT id FROM clans WHERE id = ?').get(req.params.id);
    if (!clan) { res.status(404).json({ error: 'Clan not found.' }); return; }
    const membership = db.prepare('SELECT clan_id FROM clan_members WHERE user_id = ?').get(req.authUser!.id);
    if (membership) { res.status(409).json({ error: 'You must leave your current clan before applying to another one.' }); return; }
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 500) : '';
    const existing = db.prepare('SELECT id, status FROM clan_applications WHERE clan_id = ? AND user_id = ?')
      .get(req.params.id, req.authUser!.id) as { id: string; status: string } | undefined;
    if (existing?.status === 'pending') { res.status(409).json({ error: 'You already have a pending application for this clan.' }); return; }
    const now = new Date().toISOString();
    if (existing) {
      db.prepare("UPDATE clan_applications SET message = ?, status = 'pending', reviewed_by = '', reviewed_at = NULL, created_at = ? WHERE id = ?")
        .run(message, now, existing.id);
      res.json({ success: true, applicationId: existing.id, status: 'pending', message: 'Your application has been resubmitted.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare("INSERT INTO clan_applications (id, clan_id, user_id, message, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)")
      .run(id, req.params.id, req.authUser!.id, message, now);
    res.status(201).json({ success: true, applicationId: id, status: 'pending', message: 'Your application has been sent.' });
  });

  app.get('/api/clans/:id/applications', requireAuth, (req: AuthedRequest, res) => {
    const actor = db.prepare('SELECT rank FROM clan_members WHERE clan_id = ? AND user_id = ?')
      .get(req.params.id, req.authUser!.id) as { rank: number } | undefined;
    if (!actor || !clanRoleCan(req.params.id, actor.rank, 'manageApplications')) { res.status(403).json({ error: 'You do not have permission to view clan applications.' }); return; }
    const applications = db.prepare(
      `SELECT a.id, a.user_id AS userId, u.username, a.message, a.status,
              a.created_at AS createdAt, a.reviewed_at AS reviewedAt
       FROM clan_applications a JOIN users u ON u.id = a.user_id
       WHERE a.clan_id = ? AND a.status = 'pending'
       ORDER BY a.created_at ASC`
    ).all(req.params.id);
    res.json({ applications });
  });

  app.patch('/api/clans/:id/applications/:applicationId', requireAuth, (req: AuthedRequest, res) => {
    const actor = db.prepare('SELECT rank FROM clan_members WHERE clan_id = ? AND user_id = ?')
      .get(req.params.id, req.authUser!.id) as { rank: number } | undefined;
    if (!actor || !clanRoleCan(req.params.id, actor.rank, 'manageApplications')) { res.status(403).json({ error: 'You do not have permission to review clan applications.' }); return; }
    const decision = req.body?.decision;
    if (decision !== 'accepted' && decision !== 'rejected') { res.status(400).json({ error: 'Choose accept or reject.' }); return; }
    const application = db.prepare('SELECT id, user_id AS userId, status FROM clan_applications WHERE id = ? AND clan_id = ?')
      .get(req.params.applicationId, req.params.id) as { id: string; userId: string; status: string } | undefined;
    if (!application || application.status !== 'pending') { res.status(404).json({ error: 'Pending application not found.' }); return; }
    if (decision === 'accepted') {
      const currentMembership = db.prepare('SELECT clan_id FROM clan_members WHERE user_id = ?').get(application.userId);
      if (currentMembership) { res.status(409).json({ error: 'This user has already joined a clan.' }); return; }
      const count = db.prepare('SELECT COUNT(*) AS count FROM clan_members WHERE clan_id = ?')
        .get(req.params.id) as { count: number };
      if (Number(count.count) >= 50) { res.status(409).json({ error: 'This clan has reached its 50-member limit.' }); return; }
    }
    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare('UPDATE clan_applications SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?')
        .run(decision, req.authUser!.id, now, application.id);
      if (decision === 'accepted') {
        db.prepare("INSERT INTO clan_members (clan_id, user_id, role, rank, joined_at) VALUES (?, ?, 'member', 2, ?)")
          .run(req.params.id, application.userId, now);
      }
    })();
    res.json({ success: true, status: decision });
  });

  app.post('/api/clans/:id/members', requireAuth, (req: AuthedRequest, res) => {
    const actor = db.prepare('SELECT rank FROM clan_members WHERE clan_id = ? AND user_id = ?')
      .get(req.params.id, req.authUser!.id) as { rank: number } | undefined;
    if (!actor || !clanRoleCan(req.params.id, actor.rank, 'manageMembers')) { res.status(403).json({ error: 'You do not have permission to add members.' }); return; }
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (!/^[a-zA-Z0-9_.-]{2,32}$/.test(username)) { res.status(400).json({ error: 'Enter a valid username.' }); return; }
    const target = db.prepare("SELECT id, username FROM users WHERE username = ? COLLATE NOCASE AND account_status = 'active'")
      .get(username) as { id: string; username: string } | undefined;
    if (!target) { res.status(404).json({ error: 'User not found.' }); return; }
    if (target.id === req.authUser!.id) { res.status(400).json({ error: 'You are already the clan Owner.' }); return; }
    const count = db.prepare('SELECT COUNT(*) AS count FROM clan_members WHERE clan_id = ?')
      .get(req.params.id) as { count: number };
    if (Number(count.count) >= 50) { res.status(409).json({ error: 'This clan has reached its 50-member limit.' }); return; }
    try {
      db.prepare("INSERT INTO clan_members (clan_id, user_id, role, rank, joined_at) VALUES (?, ?, 'member', 2, ?)")
        .run(req.params.id, target.id, new Date().toISOString());
      res.status(201).json({ success: true, username: target.username });
    } catch (error) {
      if (String(error).toLowerCase().includes('unique')) { res.status(409).json({ error: 'This user already belongs to a clan.' }); return; }
      res.status(500).json({ error: 'Could not add this member.' });
    }
  });

  app.patch('/api/clans/:id/members/:userId', requireAuth, (req: AuthedRequest, res) => {
    const actor = db.prepare('SELECT rank FROM clan_members WHERE clan_id = ? AND user_id = ?')
      .get(req.params.id, req.authUser!.id) as { rank: number } | undefined;
    if (!actor || !clanRoleCan(req.params.id, actor.rank, 'manageRoles')) { res.status(403).json({ error: 'You do not have permission to change member roles.' }); return; }
    const rank = Number(req.body?.rank);
    if (!Number.isInteger(rank) || ![1, 2, 3, 5].includes(rank) || (actor.rank === 5 && rank === 5)) { res.status(400).json({ error: 'Choose a valid rank for your permissions.' }); return; }
    const target = db.prepare('SELECT rank FROM clan_members WHERE clan_id = ? AND user_id = ?')
      .get(req.params.id, req.params.userId) as { rank: number } | undefined;
    if (!target) { res.status(404).json({ error: 'Clan member not found.' }); return; }
    if (target.rank >= actor.rank) { res.status(403).json({ error: 'You can only change the rank of members below your own rank.' }); return; }
    db.prepare('UPDATE clan_members SET rank = ?, role = ? WHERE clan_id = ? AND user_id = ?')
      .run(rank, rank === 5 ? 'co_leader' : 'member', req.params.id, req.params.userId);
    res.json({ success: true });
  });

  app.put('/api/clans/:id/permissions', requireAuth, (req: AuthedRequest, res) => {
    const owner = db.prepare('SELECT rank FROM clan_members WHERE clan_id = ? AND user_id = ?').get(req.params.id, req.authUser!.id) as { rank: number } | undefined;
    if (!owner || owner.rank !== 6) { res.status(403).json({ error: 'Only the Clan Owner can configure role permissions.' }); return; }
    const input = req.body?.permissions;
    const keys: ClanPermissionKey[] = ['manageApplications', 'manageMembers', 'manageRoles', 'manageClanSettings'];
    if (!input || typeof input !== 'object') { res.status(400).json({ error: 'Invalid clan permissions.' }); return; }
    for (const rank of [5, 3] as const) {
      const supplied = input[String(rank)];
      if (!supplied || typeof supplied !== 'object' || keys.some(key => typeof supplied[key] !== 'boolean')) { res.status(400).json({ error: 'All permission switches must be provided for each role.' }); return; }
    }
    const now = new Date().toISOString();
    db.transaction(() => {
      for (const rank of [5, 3] as const) {
        const clean = Object.fromEntries(keys.map(key => [key, input[String(rank)][key]]));
        db.prepare('INSERT INTO clan_role_permissions (clan_id, rank, permissions_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(clan_id, rank) DO UPDATE SET permissions_json = excluded.permissions_json, updated_at = excluded.updated_at').run(req.params.id, rank, JSON.stringify(clean), now);
      }
    })();
    res.json({ success: true, permissions: { 5: getClanRolePermissions(req.params.id, 5), 3: getClanRolePermissions(req.params.id, 3) } });
  });

  app.post('/api/clans/:id/leave', requireAuth, (req: AuthedRequest, res) => {
    const membership = db.prepare('SELECT rank FROM clan_members WHERE clan_id = ? AND user_id = ?')
      .get(req.params.id, req.authUser!.id) as { rank: number } | undefined;
    if (!membership) { res.status(404).json({ error: 'You are not a member of this clan.' }); return; }
    if (membership.rank === 6) {
      res.status(409).json({ error: 'The Clan Owner cannot leave before transferring ownership or deleting the clan.' });
      return;
    }
    db.prepare('DELETE FROM clan_members WHERE clan_id = ? AND user_id = ?')
      .run(req.params.id, req.authUser!.id);
    res.json({ success: true });
  });

  app.delete('/api/clans/:id/members/:userId', requireAuth, (req: AuthedRequest, res) => {
    const actor = db.prepare('SELECT rank FROM clan_members WHERE clan_id = ? AND user_id = ?')
      .get(req.params.id, req.authUser!.id) as { rank: number } | undefined;
    if (!actor || !clanRoleCan(req.params.id, actor.rank, 'manageMembers')) { res.status(403).json({ error: 'You do not have permission to remove members.' }); return; }
    if (req.params.userId === req.authUser!.id) { res.status(400).json({ error: 'The Owner cannot remove themselves.' }); return; }
    const target = db.prepare('SELECT rank FROM clan_members WHERE clan_id = ? AND user_id = ?')
      .get(req.params.id, req.params.userId) as { rank: number } | undefined;
    if (!target) { res.status(404).json({ error: 'Clan member not found.' }); return; }
    if (target.rank >= actor.rank) { res.status(403).json({ error: 'You can only remove members below your own rank.' }); return; }
    db.prepare('DELETE FROM clan_members WHERE clan_id = ? AND user_id = ?').run(req.params.id, req.params.userId);
    res.json({ success: true });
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

  // Admin status is derived exclusively from the VEXRA Owner badge.
  app.get('/api/admin/status', requireAuth, (req: AuthedRequest, res) => {
    const hasOwnerBadge = hasConfiguredOwnerBadge(req.authUser!.id);
    res.json({
      isAdmin: hasOwnerBadge,
      role: hasOwnerBadge ? 'owner' : 'user',
      hasOwnerBadge,
      canClaimFirstAdmin: false,
    });
  });

  app.post('/api/admin/claim', authLimiter, requireAuth, (_req: AuthedRequest, res) => {
    res.status(403).json({ error: 'Owner access requires the exclusive VEXRA Owner badge. Self-claim is disabled.' });
  });

  function sanitizeContentLinkUrl(raw: unknown): string | null {
    if (raw === undefined || raw === null || raw === '') return '';
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('..') && !/[\s<>"'`]/.test(trimmed)) {
      return trimmed.slice(0, 240);
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString().slice(0, 240);
      }
      return null;
    } catch {
      return null;
    }
  }

  function findTargetUserByIdOrIdentifier(userId?: unknown, identifier?: unknown): UserRow | undefined {
    const cleanId = typeof userId === 'string' ? userId.trim() : '';
    if (cleanId) {
      return db.prepare('SELECT * FROM users WHERE id = ?').get(cleanId) as UserRow | undefined;
    }
    const cleanIdent = typeof identifier === 'string' ? identifier.trim().toLowerCase().replace(/^@/, '') : '';
    if (!cleanIdent) return undefined;

    const byUsername = db.prepare('SELECT * FROM users WHERE username = ?').get(cleanIdent) as UserRow | undefined;
    if (byUsername) {
      return byUsername;
    }

    const byEmail = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanIdent) as UserRow | undefined;
    if (byEmail && isProtectedAdminIdentity(byEmail)) {
      return undefined;
    }
    return byEmail;
  }

  function computePremiumExpiry(duration: unknown): { valid: boolean; label: string; durationDays: number | null; expiresAt: string | null } {
    const raw = typeof duration === 'number' ? String(duration) : typeof duration === 'string' ? duration.trim().toLowerCase() : '';
    if (raw === '7' || raw === '30' || raw === '90') {
      const days = Number(raw);
      return {
        valid: true,
        label: `${days} days`,
        durationDays: days,
        expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString(),
      };
    }
    if (raw === 'permanent' || raw === 'lifetime') {
      return {
        valid: true,
        label: 'permanent',
        durationDays: null,
        expiresAt: null,
      };
    }
    return { valid: false, label: '', durationDays: null, expiresAt: null };
  }

  // Owner-only Gemini assistant for VEXRA planning and implementation guidance.
  const aiChatLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'AI chat limit reached. Please try again shortly.' },
  });

  app.post('/api/admin/ai-chat', requireOwner, aiChatLimiter, async (req: AuthedRequest, res) => {
    const apiKey = config.geminiApiKey;
    if (!apiKey) {
      res.status(503).json({ error: 'Gemini is not configured. Add GEMINI_API_KEY to the backend environment.' });
      return;
    }

    const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
    const contents = messages
      .filter((item: any) => item && (item.role === 'user' || item.role === 'model') && typeof item.text === 'string')
      .map((item: any) => ({ role: item.role, parts: [{ text: item.text.slice(0, 4000) }] }));

    if (!contents.length || contents[contents.length - 1].role !== 'user') {
      res.status(400).json({ error: 'Send a message to start the conversation.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      const result = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents,
        config: {
          systemInstruction:
            'You are VEXRA AI, an assistant for the owner of the VEXRA website and admin panel. Help plan features, explain implementation options, review requirements, and provide practical code guidance. Be concise, accurate, and security-conscious. Never claim you changed or deployed website code: this chat currently provides guidance only. Do not request or reveal API keys, passwords, session tokens, or private user data. Prefer minimal changes that preserve existing VEXRA functionality. When a request is ambiguous, ask one focused question.',
          maxOutputTokens: 1400,
        },
      });
      res.json({ text: result.text || 'I could not generate a response. Please try again.' });
    } catch (error) {
      console.error('[vexra-ai-chat] Gemini request failed:', error);
      res.status(502).json({ error: 'Gemini could not answer right now. Please try again.' });
    }
  });

  // Admin: Overview metrics + recent activity + latest accounts
  app.get('/api/admin/overview', requireAdmin, (_req: AuthedRequest, res) => {
    refreshExpiredPremiumIfNeeded();
    const metricsRow = db
      .prepare(
        `SELECT
           COUNT(*) AS total_users,
           SUM(CASE WHEN account_status != 'suspended' THEN 1 ELSE 0 END) AS active_users,
           SUM(CASE WHEN account_status = 'suspended' THEN 1 ELSE 0 END) AS suspended_users,
           SUM(CASE WHEN has_premium = 1 THEN 1 ELSE 0 END) AS premium_users,
           SUM(CASE WHEN has_premium = 1 AND (premium_expires_at IS NULL OR premium_expires_at = '') THEN 1 ELSE 0 END) AS permanent_premium_users,
           SUM(CASE WHEN has_premium = 1 AND premium_expires_at IS NOT NULL AND premium_expires_at != '' THEN 1 ELSE 0 END) AS timed_premium_users,
           SUM(CASE WHEN role = 'staff' OR staff_role = 1 THEN 1 ELSE 0 END) AS staff_count,
           SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admin_count,
           SUM(CASE WHEN role = 'owner' THEN 1 ELSE 0 END) AS owner_count
         FROM users`
      )
      .get() as Record<string, number | null>;

    const viewsRow = db
      .prepare('SELECT COALESCE(SUM(views_count), 0) AS total_views FROM profiles')
      .get() as { total_views: number };
    const giveawayRow = db
      .prepare('SELECT COUNT(*) AS count FROM giveaway_winners')
      .get() as { count: number };
    const contentRow = db
      .prepare('SELECT COUNT(*) AS count FROM site_contents WHERE is_active = 1')
      .get() as { count: number };
    const auditRow = db
      .prepare('SELECT COUNT(*) AS count FROM audit_logs')
      .get() as { count: number };

    const recentActivity = db
      .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 12')
      .all() as AuditLogRow[];

    const recentUsers = db
      .prepare(
        `SELECT u.id, u.username, u.email, u.role, u.is_admin, u.staff_role, u.account_status,
                u.has_premium, u.premium_expires_at, u.created_at,
                COALESCE(p.display_name, u.username) AS display_name,
                COALESCE(p.avatar_url, '') AS avatar_url
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         ORDER BY u.created_at DESC
         LIMIT 8`
      )
      .all() as Array<UserRow & { display_name: string; avatar_url: string }>;

    res.json({
      metrics: {
        totalUsers: Number(metricsRow.total_users || 0),
        activeUsers: Number(metricsRow.active_users || 0),
        suspendedUsers: Number(metricsRow.suspended_users || 0),
        activePremiumUsers: Number(metricsRow.premium_users || 0),
        permanentPremiumUsers: Number(metricsRow.permanent_premium_users || 0),
        timedPremiumUsers: Number(metricsRow.timed_premium_users || 0),
        staffCount: Number(metricsRow.staff_count || 0),
        adminCount: Number(metricsRow.admin_count || 0),
        ownerCount: Number(metricsRow.owner_count || 0),
        totalProfileViews: Number(viewsRow.total_views || 0),
        giveawayCount: Number(giveawayRow.count || 0),
        activeContentCount: Number(contentRow.count || 0),
        auditLogCount: Number(auditRow.count || 0),
      },
      recentActivity: recentActivity.map((log) => ({
        id: log.id,
        action: log.action,
        actorUserId: log.actor_user_id,
        actorUsername: log.actor_username,
        actorRole: log.actor_role,
        targetUserId: log.target_user_id,
        targetUsername: log.target_username,
        reason: log.reason,
        metadataJson: log.metadata_json,
        createdAt: log.created_at,
      })),
      recentUsers: recentUsers.map((u) => ({
        id: u.id,
        username: u.username,
        ...(isProtectedAdminIdentity(u) ? {} : { email: u.email }),
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        role: resolveUserRole(u),
        accountStatus: (u.account_status === 'suspended' ? 'suspended' : 'active') as AccountStatus,
        hasPremium: Boolean(u.has_premium),
        premiumExpiresAt: u.premium_expires_at || null,
        createdAt: u.created_at,
      })),
    });
  });

  // Admin: Update user role (Owner/Admin strictly enforced)
  app.patch('/api/admin/users/:userId/role', requireAdmin, (req: AuthedRequest, res) => {
    const userId = String(req.params.userId || '').trim();
    const nextRole = typeof req.body?.role === 'string' ? req.body.role.trim().toLowerCase() : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';

    if (nextRole !== 'owner' && nextRole !== 'admin' && nextRole !== 'staff' && nextRole !== 'user') {
      res.status(400).json({ error: 'Valid role required: owner, admin, staff, or user.' });
      return;
    }

    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const currentTargetRole = resolveUserRole(target);
    const actorRole = req.authUser!.role;

    if (actorRole !== 'owner') {
      if (currentTargetRole === 'owner' || currentTargetRole === 'admin') {
        res.status(403).json({ error: 'Only an Owner can modify Owner or Admin roles.' });
        return;
      }
      if (nextRole === 'owner' || nextRole === 'admin') {
        res.status(403).json({ error: 'Only an Owner can assign Owner or Admin roles.' });
        return;
      }
    }

    if (currentTargetRole === 'owner' && nextRole !== 'owner') {
      if (config.adminEmails.indexOf((target.email || '').toLowerCase()) === 0) {
        res.status(403).json({ error: 'The primary Owner configured by server policy cannot be demoted.' });
        return;
      }
      const remainingActiveOwners = getActiveOwnerUsers().filter((o) => o.id !== target.id).length;
      if (remainingActiveOwners === 0) {
        res.status(400).json({
          error:
            target.id === req.authUser!.id
              ? 'You cannot demote the sole Owner account.'
              : 'At least one Owner account must remain.',
        });
        return;
      }
    }

    const now = new Date().toISOString();
    const isAdminFlag = nextRole === 'owner' || nextRole === 'admin' ? 1 : 0;
    const isStaffFlag = nextRole === 'staff' ? 1 : 0;

    db.transaction(() => {
      db.prepare('UPDATE users SET role = ?, is_admin = ?, staff_role = ?, updated_at = ? WHERE id = ?').run(
        nextRole,
        isAdminFlag,
        isStaffFlag,
        now,
        target.id
      );

      if (nextRole === 'staff') {
        syncAutomaticBadgesForUser(target.id, req.authUser!.id);
      } else {
        db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = 'staff'").run(target.id);
      }

      recordAuditLog({
        action: 'user_role_updated',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: actorRole,
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: reason || `Role changed from ${currentTargetRole} to ${nextRole}`,
        metadata: { previousRole: currentTargetRole, nextRole },
      });
    })();

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(target.id) as UserRow;
    const serializedUpdated = serializeAuthUser(updated);
    const { email: updatedEmail, ...safeUpdatedUser } = serializedUpdated;
    res.json({
      success: true,
      user: {
        ...safeUpdatedUser,
        ...(isProtectedAdminIdentity(updated) ? {} : { email: updatedEmail }),
        entitlements: serializeEntitlements(updated),
        badges: getAwardedBadgesForUser(target.id),
      },
    });
  });

  // Admin: Update user account status (active / suspended)
  app.patch('/api/admin/users/:userId/status', requireAdmin, (req: AuthedRequest, res) => {
    const userId = String(req.params.userId || '').trim();
    const nextStatus = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';

    if (nextStatus !== 'active' && nextStatus !== 'suspended') {
      res.status(400).json({ error: 'Valid account status required: active or suspended.' });
      return;
    }

    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (target.id === req.authUser!.id) {
      res.status(400).json({ error: 'You cannot suspend your own account.' });
      return;
    }

    const targetRole = resolveUserRole(target);
    if (req.authUser!.role !== 'owner' && (targetRole === 'owner' || targetRole === 'admin')) {
      res.status(403).json({ error: 'Only an Owner can change the status of Owner or Admin accounts.' });
      return;
    }

    if (nextStatus === 'suspended' && targetRole === 'owner') {
      if (config.adminEmails.indexOf((target.email || '').toLowerCase()) === 0) {
        res.status(403).json({ error: 'The primary Owner configured by server policy cannot be suspended.' });
        return;
      }
      const remainingActiveOwners = getActiveOwnerUsers().filter((o) => o.id !== target.id).length;
      if (remainingActiveOwners === 0) {
        res.status(400).json({ error: 'Cannot suspend the sole active Owner account.' });
        return;
      }
    }

    const now = new Date().toISOString();
    const storedReason = nextStatus === 'suspended' ? reason || 'Suspended by administrator' : '';

    db.transaction(() => {
      db.prepare('UPDATE users SET account_status = ?, status_reason = ?, updated_at = ? WHERE id = ?').run(
        nextStatus,
        storedReason,
        now,
        target.id
      );

      if (nextStatus === 'suspended') {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
      }

      recordAuditLog({
        action: nextStatus === 'suspended' ? 'user_suspended' : 'user_activated',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: storedReason || 'Account restored to active status',
      });
    })();

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(target.id) as UserRow;
    res.json({
      success: true,
      userId: updated.id,
      accountStatus: updated.account_status as AccountStatus,
      statusReason: updated.status_reason,
    });
  });

  // Admin: Staff Management
  app.get('/api/admin/staff', requireAdmin, (_req: AuthedRequest, res) => {
    const staffRows = db
      .prepare(
        `SELECT u.id, u.username, u.email, u.role, u.is_admin, u.staff_role, u.account_status,
                u.has_premium, u.created_at, u.updated_at,
                COALESCE(p.display_name, u.username) AS display_name,
                COALESCE(p.avatar_url, '') AS avatar_url
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.role IN ('owner', 'admin', 'staff') OR u.is_admin = 1 OR u.staff_role = 1
         ORDER BY CASE
           WHEN u.role = 'owner' THEN 0
           WHEN u.role = 'admin' OR u.is_admin = 1 THEN 1
           ELSE 2
         END ASC, u.created_at ASC`
      )
      .all() as Array<UserRow & { display_name: string; avatar_url: string }>;

    res.json({
      members: staffRows.map((u) => ({
        id: u.id,
        username: u.username,
        ...(isProtectedAdminIdentity(u) ? {} : { email: u.email }),
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        role: resolveUserRole(u),
        accountStatus: (u.account_status === 'suspended' ? 'suspended' : 'active') as AccountStatus,
        staffBadgeAwarded: getAwardedBadgesForUser(u.id).some((b) => b.id === 'staff'),
        createdAt: u.created_at,
        updatedAt: u.updated_at,
      })),
    });
  });

  app.post('/api/admin/staff', requireAdmin, (req: AuthedRequest, res) => {
    const target = findTargetUserByIdOrIdentifier(req.body?.userId, req.body?.identifier);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';

    if (!target) {
      res.status(404).json({ error: 'User not found. Enter an exact username or email address.' });
      return;
    }

    const currentRole = resolveUserRole(target);
    if (currentRole === 'owner' || currentRole === 'admin') {
      res.status(400).json({ error: `@${target.username} already holds ${currentRole} privileges and cannot be downgraded via Staff management.` });
      return;
    }

    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare("UPDATE users SET role = 'staff', staff_role = 1, updated_at = ? WHERE id = ?").run(now, target.id);
      syncAutomaticBadgesForUser(target.id, req.authUser!.id);
      recordAuditLog({
        action: 'staff_added',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: reason || 'Assigned Staff role',
      });
    })();

    res.status(201).json({
      success: true,
      message: `@${target.username} is now a Staff member.`,
    });
  });

  app.delete('/api/admin/staff/:userId', requireAdmin, (req: AuthedRequest, res) => {
    const userId = String(req.params.userId || '').trim();
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const currentRole = resolveUserRole(target);
    if (currentRole === 'owner' || currentRole === 'admin') {
      res.status(403).json({ error: 'Owner and Admin accounts cannot be removed via Staff management.' });
      return;
    }

    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare("UPDATE users SET role = 'user', staff_role = 0, updated_at = ? WHERE id = ?").run(now, target.id);
      db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = 'staff'").run(target.id);
      recordAuditLog({
        action: 'staff_removed',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: reason || 'Removed Staff role',
      });
    })();

    res.json({
      success: true,
      message: `Removed Staff role from @${target.username}.`,
    });
  });

  // Admin: Premium Management (Strictly Owner & Admin; Staff cannot access)
  app.get('/api/admin/premium', requireAdmin, (_req: AuthedRequest, res) => {
    refreshExpiredPremiumIfNeeded();
    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.email, u.role, u.is_admin, u.staff_role, u.account_status,
                u.has_premium, u.premium_expires_at, u.updated_at, u.created_at,
                COALESCE(p.display_name, u.username) AS display_name,
                COALESCE(p.avatar_url, '') AS avatar_url
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.has_premium = 1
         ORDER BY CASE WHEN u.premium_expires_at IS NULL OR u.premium_expires_at = '' THEN 0 ELSE 1 END ASC,
                  u.premium_expires_at ASC, u.updated_at DESC`
      )
      .all() as Array<UserRow & { display_name: string; avatar_url: string }>;

    res.json({
      members: rows.map((u) => ({
        id: u.id,
        username: u.username,
        ...(isProtectedAdminIdentity(u) ? {} : { email: u.email }),
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        role: resolveUserRole(u),
        accountStatus: (u.account_status === 'suspended' ? 'suspended' : 'active') as AccountStatus,
        hasPremium: Boolean(u.has_premium),
        premiumExpiresAt: u.premium_expires_at || null,
        isPermanent: !u.premium_expires_at,
        updatedAt: u.updated_at,
        createdAt: u.created_at,
      })),
    });
  });

  app.post('/api/admin/premium/grant', requireAdmin, (req: AuthedRequest, res) => {
    const target = findTargetUserByIdOrIdentifier(req.body?.userId, req.body?.identifier);
    if (!target) {
      res.status(404).json({ error: 'Target user not found. Enter an exact username or email.' });
      return;
    }

    const duration = computePremiumExpiry(req.body?.duration);
    if (!duration.valid) {
      res.status(400).json({ error: 'Invalid Premium duration. Allowed values: 7, 30, 90, permanent.' });
      return;
    }

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
    const now = new Date().toISOString();

    db.transaction(() => {
      db.prepare('UPDATE users SET has_premium = 1, premium_expires_at = ?, updated_at = ? WHERE id = ?').run(
        duration.expiresAt,
        now,
        target.id
      );
      syncAutomaticBadgesForUser(target.id, req.authUser!.id);
      recordAuditLog({
        action: 'premium_granted',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: reason || `Granted Premium (${duration.label})`,
        metadata: { duration: duration.label, expiresAt: duration.expiresAt },
      });
    })();

    res.json({
      success: true,
      userId: target.id,
      username: target.username,
      premiumExpiresAt: duration.expiresAt,
      message: `Granted ${duration.label} Premium to @${target.username}.`,
    });
  });

  app.post('/api/admin/premium/revoke', requireAdmin, (req: AuthedRequest, res) => {
    const target = findTargetUserByIdOrIdentifier(req.body?.userId, req.body?.identifier);
    if (!target) {
      res.status(404).json({ error: 'Target user not found.' });
      return;
    }

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
    const now = new Date().toISOString();

    db.transaction(() => {
      db.prepare('UPDATE users SET has_premium = 0, premium_expires_at = NULL, updated_at = ? WHERE id = ?').run(
        now,
        target.id
      );
      db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = 'premium'").run(target.id);
      recordAuditLog({
        action: 'premium_revoked',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: reason || 'Premium access revoked',
      });
    })();

    res.json({
      success: true,
      userId: target.id,
      message: `Revoked Premium from @${target.username}.`,
    });
  });

  // TEMPORARY READ-ONLY DIAGNOSTIC ENDPOINT (Owner-only) - SAFE TO REMOVE AFTER INVESTIGATION
  app.get('/api/admin/premium-investigation', requireOwner, (req: AuthedRequest, res) => {
    const rawUsername =
      typeof req.query.username === 'string'
        ? req.query.username.trim().replace(/^@/, '').toLowerCase()
        : '';

    if (!rawUsername || rawUsername.length > 64) {
      res.status(400).json({ error: 'Enter a valid username to investigate.' });
      return;
    }

    const checkedAt = new Date().toISOString();

    const target = db
      .prepare(
        `SELECT u.id, u.username, u.email, u.role, u.is_admin, u.staff_role, u.account_status,
                u.has_premium, u.premium_expires_at, u.created_at, u.updated_at,
                COALESCE(p.display_name, u.username) AS display_name
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE LOWER(u.username) = LOWER(?)
         LIMIT 1`
      )
      .get(rawUsername) as
      | (Pick<
          UserRow,
          | 'id'
          | 'username'
          | 'email'
          | 'role'
          | 'is_admin'
          | 'staff_role'
          | 'account_status'
          | 'has_premium'
          | 'premium_expires_at'
          | 'created_at'
          | 'updated_at'
        > & { display_name: string })
      | undefined;

    if (!target) {
      res.json({
        searchedUsername: rawUsername,
        found: false,
        checkedAt,
        user: null,
        summary: null,
        premiumBadge: null,
        auditLogs: [],
        badgeRequests: [],
        giveawayWinners: [],
        stripeFulfillments: [],
        stripeWebhookEvents: [],
      });
      return;
    }

    const resolveActorSummary = (rawSource: string | null | undefined): { username: string; role: string | null } => {
      const source = (rawSource || '').trim();
      if (!source) return { username: 'unknown', role: null };
      const actor = db
        .prepare('SELECT username, email, role, is_admin, staff_role FROM users WHERE id = ? LIMIT 1')
        .get(source) as Pick<UserRow, 'username' | 'email' | 'role' | 'is_admin' | 'staff_role'> | undefined;
      if (actor) {
        return { username: `@${actor.username}`, role: resolveUserRole(actor) };
      }
      return { username: source, role: null };
    };

    const sanitizeAuditMetadata = (rawJson: string | null | undefined): string => {
      if (!rawJson) return '{}';
      try {
        const parsed = JSON.parse(rawJson);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const clone = { ...(parsed as Record<string, unknown>) };
          delete clone.email;
          delete clone.password;
          delete clone.token;
          return JSON.stringify(clone);
        }
      } catch {
        return '{}';
      }
      return '{}';
    };

    const expiresAt = target.premium_expires_at ? String(target.premium_expires_at) : null;
    const isExpired = Boolean(expiresAt && expiresAt <= checkedAt);
    const hasPremiumFlag = Boolean(target.has_premium);
    const hasActivePremium = hasPremiumFlag && !isExpired;

    const badgeRow = db
      .prepare(
        `SELECT badge_id, awarded_by, awarded_at
         FROM user_badges
         WHERE user_id = ? AND badge_id = 'premium'
         LIMIT 1`
      )
      .get(target.id) as { badge_id: string; awarded_by: string; awarded_at: string } | undefined;

    const badgeActor = badgeRow ? resolveActorSummary(badgeRow.awarded_by) : null;

    const auditRows = db
      .prepare(
        `SELECT id, action, actor_user_id, actor_username, actor_role,
                target_user_id, target_username, reason, metadata_json, created_at
         FROM audit_logs
         WHERE target_user_id = ? OR LOWER(target_username) = LOWER(?)
         ORDER BY created_at DESC
         LIMIT 100`
      )
      .all(target.id, target.username) as AuditLogRow[];

    const requestRows = db
      .prepare(
        `SELECT br.id, br.user_id, br.badge_id, br.request_type, br.amount_eur,
                br.recipient_username, br.gift_product, br.notes, br.stripe_session_id,
                br.status, br.reviewed_by, br.reviewed_at, br.created_at,
                COALESCE(req_user.username, br.user_id) AS requester_username
         FROM badge_requests br
         LEFT JOIN users req_user ON req_user.id = br.user_id
         WHERE br.user_id = ? OR LOWER(br.recipient_username) = LOWER(?)
         ORDER BY br.created_at DESC
         LIMIT 50`
      )
      .all(target.id, target.username) as Array<
      BadgeRequestRow & { requester_username: string }
    >;

    const giveawayRows = db
      .prepare(
        `SELECT id, title, user_id, username, duration_days, notes, awarded_by, awarded_by_username, created_at
         FROM giveaway_winners
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`
      )
      .all(target.id) as GiveawayWinnerRow[];

    const linkedSessionIds = Array.from(
      new Set(
        requestRows
          .map((r) => (r.stripe_session_id || '').trim())
          .filter(Boolean)
      )
    );

    const fulfillmentRows = db
      .prepare(
        `SELECT checkout_session_id, payment_intent_id, user_id, product, amount_total, currency, status, awarded_badges_json, created_at
         FROM stripe_fulfillments
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`
      )
      .all(target.id) as Array<{
      checkout_session_id: string;
      payment_intent_id: string;
      user_id: string;
      product: string;
      amount_total: number;
      currency: string;
      status: string;
      awarded_badges_json: string;
      created_at: string;
    }>;

    // Include any session-linked fulfillments if checkout_session_id appeared on badge_requests
    const seenSessionIds = new Set(fulfillmentRows.map((f) => f.checkout_session_id));
    for (const sid of linkedSessionIds) {
      if (seenSessionIds.has(sid)) continue;
      const extra = db
        .prepare(
          `SELECT checkout_session_id, payment_intent_id, user_id, product, amount_total, currency, status, awarded_badges_json, created_at
           FROM stripe_fulfillments
           WHERE checkout_session_id = ?`
        )
        .all(sid) as typeof fulfillmentRows;
      for (const row of extra) {
        seenSessionIds.add(row.checkout_session_id);
        fulfillmentRows.push(row);
      }
    }

    const webhookRows = db
      .prepare(
        `SELECT event_id, event_type, checkout_session_id, payment_intent_id, user_id, product,
                payment_status, fulfillment_status, amount_total, currency, created_at
         FROM stripe_webhook_events
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`
      )
      .all(target.id) as Array<{
      event_id: string;
      event_type: string;
      checkout_session_id: string;
      payment_intent_id: string;
      user_id: string;
      product: string;
      payment_status: string;
      fulfillment_status: string;
      amount_total: number;
      currency: string;
      created_at: string;
    }>;

    const seenEventIds = new Set(webhookRows.map((w) => w.event_id));
    for (const sid of linkedSessionIds) {
      const extraEvents = db
        .prepare(
          `SELECT event_id, event_type, checkout_session_id, payment_intent_id, user_id, product,
                  payment_status, fulfillment_status, amount_total, currency, created_at
           FROM stripe_webhook_events
           WHERE checkout_session_id = ?`
        )
        .all(sid) as typeof webhookRows;
      for (const ev of extraEvents) {
        if (!seenEventIds.has(ev.event_id)) {
          seenEventIds.add(ev.event_id);
          webhookRows.push(ev);
        }
      }
    }

    const confirmedStripeFulfillment = fulfillmentRows.find(
      (f) => f.product === 'premium' && f.status === 'fulfilled'
    );
    const confirmedStripeWebhook = webhookRows.find(
      (w) => w.product === 'premium' && w.payment_status === 'paid' && w.fulfillment_status === 'fulfilled'
    );
    const confirmedStripeRequest = requestRows.find(
      (r) =>
        r.status === 'confirmed' &&
        Boolean(r.stripe_session_id) &&
        (r.request_type === 'premium_purchase' ||
          (r.request_type === 'gift_confirmation' &&
            r.recipient_username.toLowerCase() === target.username.toLowerCase() &&
            r.gift_product !== 'image-host'))
    );

    const confirmedPaymentOccurred = Boolean(
      confirmedStripeFulfillment || confirmedStripeWebhook || confirmedStripeRequest
    );

    const latestPremiumGrantAudit = auditRows.find((a) => a.action === 'premium_granted');
    const latestEntitlementAudit = auditRows.find((a) => {
      if (a.action !== 'user_entitlements_updated') return false;
      try {
        const meta = JSON.parse(a.metadata_json || '{}') as { hasPremium?: boolean };
        return meta.hasPremium === true;
      } catch {
        return false;
      }
    });
    const latestGiveaway = giveawayRows[0];
    const confirmedNonStripeGiftOrRequest = requestRows.find(
      (r) =>
        r.status === 'confirmed' &&
        !r.stripe_session_id &&
        (r.request_type === 'premium_purchase' ||
          (r.request_type === 'gift_confirmation' &&
            r.recipient_username.toLowerCase() === target.username.toLowerCase() &&
            r.gift_product !== 'image-host'))
    );

    let primarySourceType:
      | 'stripe_payment'
      | 'admin_premium_grant'
      | 'admin_entitlements_toggle'
      | 'giveaway_winner'
      | 'gift_or_request'
      | 'manual_or_unknown'
      | 'none' = 'none';
    let primarySourceLabel = 'No Active Premium';
    let explanation = `@${target.username} does not currently have active Premium.`;
    let grantedAt: string | null = badgeRow?.awarded_at || null;
    let grantedByUsername: string | null = badgeActor?.username || null;
    let grantedByRole: string | null = badgeActor?.role || null;

    if (confirmedPaymentOccurred) {
      primarySourceType = 'stripe_payment';
      primarySourceLabel = 'Confirmed Stripe Checkout Payment';
      grantedAt =
        confirmedStripeFulfillment?.created_at ||
        confirmedStripeWebhook?.created_at ||
        confirmedStripeRequest?.reviewed_at ||
        badgeRow?.awarded_at ||
        null;
      grantedByUsername = 'stripe_webhook';
      grantedByRole = null;
      explanation = `A confirmed Stripe payment record exists for @${target.username}'s Premium access.`;
    } else if (latestPremiumGrantAudit) {
      primarySourceType = 'admin_premium_grant';
      primarySourceLabel = 'Admin Panel Premium Grant (No Payment)';
      grantedAt = latestPremiumGrantAudit.created_at;
      grantedByUsername = `@${latestPremiumGrantAudit.actor_username}`;
      grantedByRole = latestPremiumGrantAudit.actor_role;
      explanation = `No Stripe payment was found. Premium was granted manually by @${latestPremiumGrantAudit.actor_username} (${latestPremiumGrantAudit.actor_role}) via Admin Premium Management.`;
    } else if (latestGiveaway) {
      primarySourceType = 'giveaway_winner';
      primarySourceLabel = 'Giveaway Winner Prize (No Payment)';
      grantedAt = latestGiveaway.created_at;
      grantedByUsername = `@${latestGiveaway.awarded_by_username}`;
      grantedByRole = resolveActorSummary(latestGiveaway.awarded_by).role;
      explanation = `No Stripe payment was found. Premium was awarded by @${latestGiveaway.awarded_by_username} via Giveaway "${latestGiveaway.title}".`;
    } else if (latestEntitlementAudit) {
      primarySourceType = 'admin_entitlements_toggle';
      primarySourceLabel = 'Admin Entitlements Toggle (No Payment)';
      grantedAt = latestEntitlementAudit.created_at;
      grantedByUsername = `@${latestEntitlementAudit.actor_username}`;
      grantedByRole = latestEntitlementAudit.actor_role;
      explanation = `No Stripe payment was found. Premium was toggled on by @${latestEntitlementAudit.actor_username} (${latestEntitlementAudit.actor_role}) via the Badges Admin Management entitlements endpoint, which defaults expiration to Permanent (null).`;
    } else if (confirmedNonStripeGiftOrRequest) {
      const reviewer = resolveActorSummary(confirmedNonStripeGiftOrRequest.reviewed_by);
      primarySourceType = 'gift_or_request';
      primarySourceLabel =
        confirmedNonStripeGiftOrRequest.request_type === 'gift_confirmation'
          ? 'Confirmed Gift Request (No Stripe Checkout)'
          : 'Manually Confirmed Premium Request (No Stripe Checkout)';
      grantedAt = confirmedNonStripeGiftOrRequest.reviewed_at || confirmedNonStripeGiftOrRequest.created_at;
      grantedByUsername = reviewer.username;
      grantedByRole = reviewer.role;
      explanation = `No Stripe payment was found. Premium came from a confirmed ${confirmedNonStripeGiftOrRequest.request_type} record reviewed by ${reviewer.username}.`;
    } else if (badgeRow) {
      primarySourceType = badgeActor?.role ? 'admin_entitlements_toggle' : 'manual_or_unknown';
      primarySourceLabel = badgeActor?.role
        ? 'Admin Entitlements / Pre-Audit Grant (No Payment)'
        : 'Legacy / Unaudited Grant (No Payment)';
      grantedAt = badgeRow.awarded_at;
      grantedByUsername = badgeActor?.username || badgeRow.awarded_by;
      grantedByRole = badgeActor?.role || null;
      explanation = badgeActor?.role
        ? `No Stripe payment and no audit log entry exist. The Premium badge record shows it was awarded by ${badgeActor.username} (${badgeActor.role}) on ${badgeRow.awarded_at} — matching an entitlement toggle before audit_logs was active.`
        : `No Stripe payment and no audit log entry exist. The Premium badge was awarded by source "${badgeRow.awarded_by}" at ${badgeRow.awarded_at}.`;
    } else if (hasPremiumFlag) {
      primarySourceType = 'manual_or_unknown';
      primarySourceLabel = 'Direct Database Flag (No Payment or Badge Record)';
      grantedAt = target.updated_at || target.created_at;
      explanation = `No Stripe payment, badge award, giveaway, or audit log exists, yet users.has_premium = 1 (updated_at: ${target.updated_at}).`;
    }

    res.json({
      searchedUsername: rawUsername,
      found: true,
      checkedAt,
      user: {
        id: target.id,
        username: target.username,
        displayName: target.display_name,
        role: resolveUserRole(target),
        accountStatus: (target.account_status === 'suspended' ? 'suspended' : 'active') as AccountStatus,
        hasPremiumFlag,
        hasActivePremium,
        premiumExpiresAt: expiresAt,
        isPermanent: hasPremiumFlag && !expiresAt,
        isExpired,
        createdAt: target.created_at,
        updatedAt: target.updated_at,
      },
      summary: {
        confirmedPaymentOccurred,
        primarySourceLabel,
        primarySourceType,
        explanation,
        grantedAt,
        grantedByUsername,
        grantedByRole,
      },
      premiumBadge: badgeRow
        ? {
            awarded: true,
            badgeId: badgeRow.badge_id,
            awardedByRaw: badgeRow.awarded_by,
            awardedByUsername: badgeActor?.username || badgeRow.awarded_by || 'unknown',
            awardedByRole: badgeActor?.role || null,
            awardedAt: badgeRow.awarded_at,
          }
        : null,
      auditLogs: auditRows.map((log) => ({
        id: log.id,
        action: log.action,
        actorUserId: log.actor_user_id,
        actorUsername: log.actor_username,
        actorRole: log.actor_role,
        targetUserId: log.target_user_id,
        targetUsername: log.target_username,
        reason: log.reason,
        metadataJson: sanitizeAuditMetadata(log.metadata_json),
        createdAt: log.created_at,
      })),
      badgeRequests: requestRows.map((r) => {
        const reviewer = resolveActorSummary(r.reviewed_by);
        return {
          id: r.id,
          badgeId: r.badge_id,
          requestType: r.request_type,
          status: r.status,
          amountEur: Number(r.amount_eur || 0),
          giftProduct: r.gift_product,
          requesterUsername: r.requester_username,
          recipientUsername: r.recipient_username,
          reviewedByUsername: reviewer.username,
          reviewedAt: r.reviewed_at,
          notes: r.notes,
          stripeSessionId: r.stripe_session_id,
          createdAt: r.created_at,
        };
      }),
      giveawayWinners: giveawayRows.map((w) => {
        const awarder = resolveActorSummary(w.awarded_by);
        return {
          id: w.id,
          title: w.title,
          userId: w.user_id,
          username: w.username,
          durationDays: w.duration_days,
          notes: w.notes,
          awardedBy: w.awarded_by,
          awardedByUsername: w.awarded_by_username || awarder.username.replace(/^@/, ''),
          createdAt: w.created_at,
        };
      }),
      stripeFulfillments: fulfillmentRows.map((f) => {
        let parsedBadges: string[] = [];
        try {
          const arr = JSON.parse(f.awarded_badges_json || '[]');
          if (Array.isArray(arr)) parsedBadges = arr.map(String);
        } catch {
          parsedBadges = [];
        }
        return {
          checkoutSessionId: f.checkout_session_id,
          paymentIntentId: f.payment_intent_id,
          product: f.product,
          amountTotal: Number(f.amount_total || 0),
          currency: f.currency,
          status: f.status,
          awardedBadges: parsedBadges,
          createdAt: f.created_at,
        };
      }),
      stripeWebhookEvents: webhookRows.map((w) => ({
        eventId: w.event_id,
        eventType: w.event_type,
        checkoutSessionId: w.checkout_session_id,
        paymentIntentId: w.payment_intent_id,
        product: w.product,
        paymentStatus: w.payment_status,
        fulfillmentStatus: w.fulfillment_status,
        amountTotal: Number(w.amount_total || 0),
        currency: w.currency,
        createdAt: w.created_at,
      })),
    });
  });

  // Admin: Giveaway Winners
  app.get('/api/admin/giveaways', requireAdmin, (_req: AuthedRequest, res) => {
    const settings = getAdminSettings();
    const winners = db
      .prepare('SELECT * FROM giveaway_winners ORDER BY created_at DESC LIMIT 80')
      .all() as GiveawayWinnerRow[];

    res.json({
      giveawaysEnabled: Boolean(settings.giveaways_enabled),
      winners: winners.map((w) => ({
        id: w.id,
        title: w.title,
        userId: w.user_id,
        username: w.username,
        durationDays: w.duration_days,
        notes: w.notes,
        awardedBy: w.awarded_by,
        awardedByUsername: w.awarded_by_username,
        createdAt: w.created_at,
      })),
    });
  });

  app.post('/api/admin/giveaways', requireAdmin, (req: AuthedRequest, res) => {
    const settings = getAdminSettings();
    if (!settings.giveaways_enabled) {
      res.status(403).json({ error: 'Giveaways are currently disabled in Admin Settings.' });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 80) : '';
    if (!title || title.length < 2) {
      res.status(400).json({ error: 'Giveaway title is required (at least 2 characters).' });
      return;
    }

    const mode = req.body?.mode === 'random' ? 'random' : 'specific';
    const duration = computePremiumExpiry(req.body?.duration || '30');
    if (!duration.valid) {
      res.status(400).json({ error: 'Invalid Premium duration. Allowed values: 7, 30, 90, permanent.' });
      return;
    }

    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 240) : '';
    let selectedUsers: UserRow[] = [];

    if (mode === 'random') {
      const requestedCount = Math.min(25, Math.max(1, Math.floor(Number(req.body?.count || 1))));
      const excludeNonEligible = req.body?.onlyWithoutPremium === true;
      const candidates = db
        .prepare(
          excludeNonEligible
            ? "SELECT * FROM users WHERE account_status = 'active' AND has_premium = 0"
            : "SELECT * FROM users WHERE account_status = 'active'"
        )
        .all() as UserRow[];

      if (candidates.length === 0) {
        res.status(400).json({ error: 'No eligible active accounts matched the giveaway criteria.' });
        return;
      }

      const pool = [...candidates];
      const pickCount = Math.min(requestedCount, pool.length);
      for (let i = 0; i < pickCount; i++) {
        const idx = crypto.randomInt(0, pool.length);
        selectedUsers.push(pool.splice(idx, 1)[0]);
      }
    } else {
      const rawUserIds = Array.isArray(req.body?.userIds)
        ? req.body.userIds.filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
        : [];
      const rawIdentifiers = Array.isArray(req.body?.identifiers)
        ? req.body.identifiers.filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
        : [];

      const uniqueUsers = new Map<string, UserRow>();
      for (const id of rawUserIds) {
        const found = findTargetUserByIdOrIdentifier(id, undefined);
        if (found) uniqueUsers.set(found.id, found);
      }
      for (const ident of rawIdentifiers) {
        const found = findTargetUserByIdOrIdentifier(undefined, ident);
        if (found) uniqueUsers.set(found.id, found);
      }

      selectedUsers = Array.from(uniqueUsers.values()).slice(0, 25);
      if (selectedUsers.length === 0) {
        res.status(400).json({ error: 'Select at least one valid user to award.' });
        return;
      }
    }

    const now = new Date().toISOString();
    const createdWinners: GiveawayWinnerRow[] = [];

    db.transaction(() => {
      for (const winner of selectedUsers) {
        const winnerId = crypto.randomUUID();
        db.prepare('UPDATE users SET has_premium = 1, premium_expires_at = ?, updated_at = ? WHERE id = ?').run(
          duration.expiresAt,
          now,
          winner.id
        );
        syncAutomaticBadgesForUser(winner.id, req.authUser!.id);

        db.prepare(
          `INSERT INTO giveaway_winners (id, title, user_id, username, duration_days, notes, awarded_by, awarded_by_username, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          winnerId,
          title,
          winner.id,
          winner.username,
          duration.durationDays,
          notes,
          req.authUser!.id,
          req.authUser!.username,
          now
        );

        createdWinners.push({
          id: winnerId,
          title,
          user_id: winner.id,
          username: winner.username,
          duration_days: duration.durationDays,
          notes,
          awarded_by: req.authUser!.id,
          awarded_by_username: req.authUser!.username,
          created_at: now,
        });

        recordAuditLog({
          action: 'giveaway_winner_awarded',
          actor: {
            id: req.authUser!.id,
            username: req.authUser!.username,
            role: req.authUser!.role,
          },
          targetUserId: winner.id,
          targetUsername: winner.username,
          reason: notes || `Giveaway "${title}" (${duration.label})`,
          metadata: { title, duration: duration.label, mode },
        });
      }
    })();

    res.status(201).json({
      winners: createdWinners.map((w) => ({
        id: w.id,
        title: w.title,
        userId: w.user_id,
        username: w.username,
        durationDays: w.duration_days,
        notes: w.notes,
        awardedBy: w.awarded_by,
        awardedByUsername: w.awarded_by_username,
        createdAt: w.created_at,
      })),
      message: `Awarded Premium (${duration.label}) to ${createdWinners.length} giveaway winner(s).`,
    });
  });

  // Admin: Website Management (Announcements, Banners, Notifications)
  app.get('/api/admin/content', requireAdmin, (_req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM site_contents ORDER BY created_at DESC LIMIT 100')
      .all() as SiteContentRow[];

    res.json({
      items: rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        title: row.title,
        message: row.message,
        linkLabel: row.link_label,
        linkUrl: row.link_url,
        tone: row.tone,
        isActive: Boolean(row.is_active),
        createdBy: row.created_by,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
    });
  });

  app.post('/api/admin/content', requireAdmin, (req: AuthedRequest, res) => {
    const body = req.body ?? {};
    const kind =
      body.kind === 'announcement' || body.kind === 'banner' || body.kind === 'notification'
        ? body.kind
        : 'announcement';
    const tone =
      body.tone === 'info' || body.tone === 'accent' || body.tone === 'warning' || body.tone === 'success'
        ? body.tone
        : 'accent';
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 100) : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';
    const linkLabel = typeof body.linkLabel === 'string' ? body.linkLabel.trim().slice(0, 40) : '';
    const linkUrl = sanitizeContentLinkUrl(body.linkUrl);
    const isActive = body.isActive === false ? 0 : 1;

    if (!title || title.length < 2) {
      res.status(400).json({ error: 'Title must be at least 2 characters.' });
      return;
    }
    if (linkUrl === null) {
      res.status(400).json({ error: 'Link URL must use https://, http://, or start with /.' });
      return;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.transaction(() => {
      db.prepare(
        `INSERT INTO site_contents (id, kind, title, message, link_label, link_url, tone, is_active, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, kind, title, message, linkLabel, linkUrl, tone, isActive, req.authUser!.id, now, now);

      recordAuditLog({
        action: 'site_content_created',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        reason: `Created ${kind}: ${title}`,
        metadata: { id, kind, tone, isActive: Boolean(isActive) },
      });
    })();

    res.status(201).json({
      item: {
        id,
        kind,
        title,
        message,
        linkLabel,
        linkUrl,
        tone,
        isActive: Boolean(isActive),
        createdBy: req.authUser!.id,
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  app.put('/api/admin/content/:id', requireAdmin, (req: AuthedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM site_contents WHERE id = ?').get(id) as SiteContentRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Content item not found.' });
      return;
    }

    const body = req.body ?? {};
    const kind =
      body.kind === 'announcement' || body.kind === 'banner' || body.kind === 'notification'
        ? body.kind
        : existing.kind;
    const tone =
      body.tone === 'info' || body.tone === 'accent' || body.tone === 'warning' || body.tone === 'success'
        ? body.tone
        : existing.tone;
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 100) : existing.title;
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : existing.message;
    const linkLabel = typeof body.linkLabel === 'string' ? body.linkLabel.trim().slice(0, 40) : existing.link_label;
    const linkUrl = body.linkUrl !== undefined ? sanitizeContentLinkUrl(body.linkUrl) : existing.link_url;
    const isActive = typeof body.isActive === 'boolean' ? (body.isActive ? 1 : 0) : existing.is_active;

    if (!title || title.length < 2) {
      res.status(400).json({ error: 'Title must be at least 2 characters.' });
      return;
    }
    if (linkUrl === null) {
      res.status(400).json({ error: 'Link URL must use https://, http://, or start with /.' });
      return;
    }

    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare(
        `UPDATE site_contents
         SET kind = ?, title = ?, message = ?, link_label = ?, link_url = ?, tone = ?, is_active = ?, updated_at = ?
         WHERE id = ?`
      ).run(kind, title, message, linkLabel, linkUrl, tone, isActive, now, id);

      recordAuditLog({
        action: 'site_content_updated',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        reason: `Updated ${kind}: ${title}`,
        metadata: { id, kind, tone, isActive: Boolean(isActive) },
      });
    })();

    res.json({
      item: {
        id,
        kind,
        title,
        message,
        linkLabel,
        linkUrl,
        tone,
        isActive: Boolean(isActive),
        createdBy: existing.created_by,
        createdAt: existing.created_at,
        updatedAt: now,
      },
    });
  });

  app.delete('/api/admin/content/:id', requireAdmin, (req: AuthedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM site_contents WHERE id = ?').get(id) as SiteContentRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Content item not found.' });
      return;
    }

    db.transaction(() => {
      db.prepare('DELETE FROM site_contents WHERE id = ?').run(id);
      recordAuditLog({
        action: 'site_content_deleted',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        reason: `Deleted ${existing.kind}: ${existing.title}`,
        metadata: { id, kind: existing.kind },
      });
    })();

    res.json({ success: true });
  });

  // Admin: Audit Logs
  app.get('/api/admin/audit-logs', requireAdmin, (req: AuthedRequest, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawAction = typeof req.query.action === 'string' ? req.query.action.trim() : '';
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (rawAction && rawAction !== 'all') {
      conditions.push('action = ?');
      params.push(rawAction);
    }
    if (rawQ) {
      const like = `%${rawQ.replace(/[%_\\]/g, '\\$&')}%`;
      conditions.push(
        "(LOWER(actor_username) LIKE LOWER(?) ESCAPE '\\' OR LOWER(target_username) LIKE LOWER(?) ESCAPE '\\' OR LOWER(reason) LIKE LOWER(?) ESCAPE '\\' OR LOWER(action) LIKE LOWER(?) ESCAPE '\\')"
      );
      params.push(like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM audit_logs ${whereClause} ORDER BY created_at DESC LIMIT 150`)
      .all(...params) as AuditLogRow[];

    res.json({
      logs: rows.map((log) => ({
        id: log.id,
        action: log.action,
        actorUserId: log.actor_user_id,
        actorUsername: log.actor_username,
        actorRole: log.actor_role,
        targetUserId: log.target_user_id,
        targetUsername: log.target_username,
        reason: log.reason,
        metadataJson: log.metadata_json,
        createdAt: log.created_at,
      })),
    });
  });

  // Workspace navigation: readable by signed-in users; editable by the configured Owner only.
  app.get('/api/dashboard/navigation', requireAuth, (_req: AuthedRequest, res) => {
    const row = db.prepare("SELECT navigation_json FROM admin_settings WHERE id = 'global'").get() as { navigation_json?: string } | undefined;
    if (!row?.navigation_json) { res.json({ groups: null }); return; }
    try { res.json({ groups: JSON.parse(row.navigation_json) }); }
    catch { res.json({ groups: null }); }
  });

  app.put('/api/admin/navigation', requireOwner, (req: AuthedRequest, res) => {
    const groups = req.body?.groups;
    if (!Array.isArray(groups) || groups.length > 20) { res.status(400).json({ error: 'Invalid navigation configuration.' }); return; }
    const allowed = new Set(['overview','admin-panel','shop','clans','friends','editor','look','backgrounds','effects','music','links','widgets','christmas-tree','analytics','settings','badges','custom-domains']);
    const seen = new Set<string>();
    for (const group of groups) {
      if (!group || typeof group.id !== 'string' || typeof group.label !== 'string' || !group.label.trim() || group.label.length > 40 || !Array.isArray(group.items) || group.items.length > 30) { res.status(400).json({ error: 'Invalid category details.' }); return; }
      if (group.dropdownLabel !== undefined && (typeof group.dropdownLabel !== 'string' || group.dropdownLabel.length > 40)) { res.status(400).json({ error: 'Invalid dropdown label.' }); return; }
      for (const item of group.items) {
        if (!item || !allowed.has(item.id) || typeof item.label !== 'string' || !item.label.trim() || item.label.length > 40 || typeof item.icon !== 'string' || item.icon.length > 40 || typeof item.visible !== 'boolean') { res.status(400).json({ error: 'Invalid or duplicate navigation item.' }); return; }
        seen.add(item.id);
      }
    }
    const now = new Date().toISOString();
    db.prepare("UPDATE admin_settings SET navigation_json = ?, updated_by = ?, updated_at = ? WHERE id = 'global'")
      .run(JSON.stringify(groups), req.authUser!.id, now);
    db.prepare("INSERT INTO audit_logs (id, action, actor_user_id, actor_username, actor_role, reason, metadata_json, created_at) VALUES (?, 'navigation_updated', ?, ?, ?, 'Updated workspace sidebar navigation', ?, ?)")
      .run(crypto.randomUUID(), req.authUser!.id, req.authUser!.username, req.authUser!.role || 'owner', JSON.stringify({ groupCount: groups.length, itemCount: seen.size }), now);
    res.json({ success: true });
  });

  // Admin: Settings (Read for Owner/Admin; Write for Owner only — never returns secrets or env values)
  app.get('/api/admin/settings', requireAdmin, (_req: AuthedRequest, res) => {
    const s = getAdminSettings();
    res.json({
      settings: {
        registrationsEnabled: Boolean(s.registrations_enabled),
        giveawaysEnabled: Boolean(s.giveaways_enabled),
        siteBannersEnabled: Boolean(s.site_banners_enabled),
        staffModerationEnabled: Boolean(s.staff_moderation_enabled),
        maintenanceMode: Boolean(s.maintenance_mode),
        maintenanceMessage: s.maintenance_message,
        updatedBy: s.updated_by,
        updatedAt: s.updated_at,
      },
      integrations: {
        stripeConfigured: Boolean(config.stripeSecretKey && config.stripePricePremium),
        smtpConfigured: getSmtpStatus().configured,
        discordConfigured: Boolean(config.discordUrl),
      },
    });
  });

  app.put('/api/admin/settings', requireOwner, (req: AuthedRequest, res) => {
    const current = getAdminSettings();
    const body = req.body ?? {};
    const registrationsEnabled =
      typeof body.registrationsEnabled === 'boolean'
        ? body.registrationsEnabled
          ? 1
          : 0
        : current.registrations_enabled;
    const giveawaysEnabled =
      typeof body.giveawaysEnabled === 'boolean' ? (body.giveawaysEnabled ? 1 : 0) : current.giveaways_enabled;
    const siteBannersEnabled =
      typeof body.siteBannersEnabled === 'boolean'
        ? body.siteBannersEnabled
          ? 1
          : 0
        : current.site_banners_enabled;
    const staffModerationEnabled =
      typeof body.staffModerationEnabled === 'boolean'
        ? body.staffModerationEnabled
          ? 1
          : 0
        : current.staff_moderation_enabled;
    const maintenanceMode =
      typeof body.maintenanceMode === 'boolean' ? (body.maintenanceMode ? 1 : 0) : current.maintenance_mode;
    const maintenanceMessage =
      typeof body.maintenanceMessage === 'string'
        ? body.maintenanceMessage.trim().slice(0, 240) || 'Vexra is currently undergoing scheduled maintenance.'
        : current.maintenance_message;

    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare(
        `UPDATE admin_settings
         SET registrations_enabled = ?, giveaways_enabled = ?, site_banners_enabled = ?,
             staff_moderation_enabled = ?, maintenance_mode = ?, maintenance_message = ?,
             updated_by = ?, updated_at = ?
         WHERE id = 'global'`
      ).run(
        registrationsEnabled,
        giveawaysEnabled,
        siteBannersEnabled,
        staffModerationEnabled,
        maintenanceMode,
        maintenanceMessage,
        req.authUser!.username,
        now
      );

      recordAuditLog({
        action: 'admin_settings_updated',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        reason: 'Updated administrative configuration',
        metadata: {
          registrationsEnabled: Boolean(registrationsEnabled),
          giveawaysEnabled: Boolean(giveawaysEnabled),
          siteBannersEnabled: Boolean(siteBannersEnabled),
          staffModerationEnabled: Boolean(staffModerationEnabled),
          maintenanceMode: Boolean(maintenanceMode),
        },
      });
    })();

    res.json({
      settings: {
        registrationsEnabled: Boolean(registrationsEnabled),
        giveawaysEnabled: Boolean(giveawaysEnabled),
        siteBannersEnabled: Boolean(siteBannersEnabled),
        staffModerationEnabled: Boolean(staffModerationEnabled),
        maintenanceMode: Boolean(maintenanceMode),
        maintenanceMessage,
        updatedBy: req.authUser!.username,
        updatedAt: now,
      },
    });
  });

  // Limited Staff Moderation endpoints (Staff can search standard users and suspend/restore standard user accounts only; zero access to Premium/Giveaways/Content/Settings)
  app.get('/api/staff/moderation/users', requireStaffModeration, (req: AuthedRequest, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const likePattern = `%${rawQ.replace(/[%_\\]/g, '\\$&')}%`;

    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.role, u.account_status, u.status_reason, u.created_at,
                COALESCE(p.display_name, u.username) AS display_name
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.role = 'user'
           AND (LOWER(u.username) LIKE LOWER(?) ESCAPE '\\' OR LOWER(COALESCE(p.display_name, '')) LIKE LOWER(?) ESCAPE '\\')
         ORDER BY u.created_at DESC
         LIMIT 40`
      )
      .all(likePattern, likePattern) as Array<{
      id: string;
      username: string;
      role: string;
      account_status: string;
      status_reason: string;
      created_at: string;
      display_name: string;
    }>;

    res.json({
      users: rows.map((r) => ({
        id: r.id,
        username: r.username,
        displayName: r.display_name,
        role: 'user' as const,
        accountStatus: (r.account_status === 'suspended' ? 'suspended' : 'active') as AccountStatus,
        statusReason: r.status_reason || '',
        createdAt: r.created_at,
      })),
    });
  });

  app.post('/api/staff/moderation/users/:userId/status', requireStaffModeration, (req: AuthedRequest, res) => {
    const userId = String(req.params.userId || '').trim();
    const nextStatus = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';

    if (nextStatus !== 'active' && nextStatus !== 'suspended') {
      res.status(400).json({ error: 'Valid status required: active or suspended.' });
      return;
    }

    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (resolveUserRole(target) !== 'user') {
      res.status(403).json({ error: 'Staff moderation only applies to standard user accounts.' });
      return;
    }

    const now = new Date().toISOString();
    const storedReason = nextStatus === 'suspended' ? reason || 'Moderated by Staff' : '';

    db.transaction(() => {
      db.prepare('UPDATE users SET account_status = ?, status_reason = ?, updated_at = ? WHERE id = ?').run(
        nextStatus,
        storedReason,
        now,
        target.id
      );
      if (nextStatus === 'suspended') {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
      }
      recordAuditLog({
        action: nextStatus === 'suspended' ? 'staff_user_suspended' : 'staff_user_activated',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: storedReason || 'Account restored by Staff',
      });
    })();

    res.json({
      success: true,
      userId: target.id,
      accountStatus: nextStatus as AccountStatus,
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
  app.post('/api/admin/badges', requireAdmin, (req: AuthedRequest, res) => {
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

    if (idCheck.normalized === 'owner') {
      res.status(403).json({ error: 'The VEXRA Owner badge is reserved and cannot be created or replaced manually.' });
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
    recordAuditLog({
      action: 'badge_created',
      actor: {
        id: req.authUser!.id,
        username: req.authUser!.username,
        role: req.authUser!.role,
      },
      reason: `Created badge "${created.name}" (${created.id})`,
    });
    res.status(201).json({
      badge: serializeBadge({ ...created, awarded_count: 0 }),
    });
  });

  // Admin: Edit an existing badge
  app.put('/api/admin/badges/:id', requireAdmin, (req: AuthedRequest, res) => {
    const idCheck = validateBadgeId(req.params.id);
    if (!idCheck.valid) {
      res.status(400).json({ error: idCheck.error });
      return;
    }

    if (idCheck.normalized === 'owner') {
      res.status(403).json({ error: 'The VEXRA Owner badge is protected and cannot be edited.' });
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

    recordAuditLog({
      action: 'badge_updated',
      actor: {
        id: req.authUser!.id,
        username: req.authUser!.username,
        role: req.authUser!.role,
      },
      reason: `Updated badge "${updated.name}" (${updated.id})`,
    });
    res.json({ badge: serializeBadge(updated) });
  });

  // Admin: Delete a badge
  app.delete('/api/admin/badges/:id', requireAdmin, (req: AuthedRequest, res) => {
    const idCheck = validateBadgeId(req.params.id);
    if (!idCheck.valid) {
      res.status(400).json({ error: idCheck.error });
      return;
    }

    if (idCheck.normalized === 'owner') {
      res.status(403).json({ error: 'The VEXRA Owner badge is protected and cannot be deleted.' });
      return;
    }

    const result = db.prepare('DELETE FROM badges WHERE id = ?').run(idCheck.normalized);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Badge not found.' });
      return;
    }
    recordAuditLog({
      action: 'badge_deleted',
      actor: {
        id: req.authUser!.id,
        username: req.authUser!.username,
        role: req.authUser!.role,
      },
      reason: `Deleted badge "${idCheck.normalized}"`,
    });
    res.json({ success: true });
  });

  // Admin: Search users and inspect their roles, status, entitlements, and awarded badges
  app.get('/api/admin/users', requireAdmin, (req: AuthedRequest, res) => {
    refreshExpiredPremiumIfNeeded();
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const roleFilter = typeof req.query.role === 'string' ? req.query.role.trim().toLowerCase() : 'all';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : 'all';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (rawQ) {
      const likePattern = `%${rawQ.replace(/[%_\\]/g, '\\$&')}%`;
      conditions.push(
        "(LOWER(u.username) LIKE LOWER(?) ESCAPE '\\' OR LOWER(COALESCE(p.display_name, '')) LIKE LOWER(?) ESCAPE '\\' OR (u.role != 'owner' AND LOWER(u.email) LIKE LOWER(?) ESCAPE '\\'))"
      );
      params.push(likePattern, likePattern, likePattern);
    }

    if (roleFilter === 'owner' || roleFilter === 'admin' || roleFilter === 'staff' || roleFilter === 'user') {
      if (roleFilter === 'staff') {
        conditions.push("(u.role = 'staff' OR (u.staff_role = 1 AND u.role = 'user'))");
      } else {
        conditions.push('u.role = ?');
        params.push(roleFilter);
      }
    }

    if (statusFilter === 'active' || statusFilter === 'suspended') {
      conditions.push('u.account_status = ?');
      params.push(statusFilter);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const users = db
      .prepare(
        `SELECT u.id, u.username, u.email, u.email_verified, u.is_admin, u.role,
                u.account_status, u.status_reason, u.staff_role, u.helper_eligible,
                u.has_premium, u.premium_expires_at, u.creator_verified,
                u.donated_eur, u.gifted_count, u.has_image_host, u.created_at,
                COALESCE(p.display_name, u.username) AS display_name,
                COALESCE(p.avatar_url, '') AS avatar_url,
                COALESCE(p.views_count, 0) AS views_count
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         ${whereClause}
         ORDER BY u.created_at DESC
         LIMIT 60`
      )
      .all(...params) as Array<
      UserRow & {
        display_name: string;
        avatar_url: string;
        views_count: number;
      }
    >;

    const rawQLower = rawQ.toLowerCase();
    const visibleUsers = rawQLower
      ? users.filter((u) => {
          if (!isProtectedAdminIdentity(u)) return true;
          return (
            u.username.toLowerCase().includes(rawQLower) ||
            (u.display_name || '').toLowerCase().includes(rawQLower)
          );
        })
      : users;

    res.json({
      users: visibleUsers.map((u) => ({
        id: u.id,
        username: u.username,
        ...(isProtectedAdminIdentity(u) ? {} : { email: u.email }),
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        emailVerified: Boolean(u.email_verified),
        isAdmin: isUserAdmin(u),
        role: resolveUserRole(u),
        accountStatus: (u.account_status === 'suspended' ? 'suspended' : 'active') as AccountStatus,
        statusReason: u.status_reason || '',
        viewsCount: Number(u.views_count || 0),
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

    const resolvedExistingRole = resolveUserRole(existing);
    const nextRole: UserRole =
      resolvedExistingRole === 'owner' || resolvedExistingRole === 'admin'
        ? resolvedExistingRole
        : staffRole === 1
          ? 'staff'
          : 'user';
    const nextPremiumExpiresAt =
      hasPremium === 0 ? null : existing.has_premium ? existing.premium_expires_at : null;

    const now = new Date().toISOString();
    let newlyAwarded: string[] = [];

    db.transaction(() => {
      db.prepare(
        `UPDATE users
         SET role = ?, staff_role = ?, helper_eligible = ?, has_premium = ?, premium_expires_at = ?,
             creator_verified = ?, donated_eur = ?, gifted_count = ?, has_image_host = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        nextRole,
        staffRole,
        helperEligible,
        hasPremium,
        nextPremiumExpiresAt,
        creatorVerified,
        donatedEur,
        giftedCount,
        hasImageHost,
        now,
        userId
      );

      if (hasPremium === 0) {
        db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = 'premium'").run(userId);
      }
      if (staffRole === 0 && nextRole === 'user') {
        db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = 'staff'").run(userId);
      }

      newlyAwarded = syncAutomaticBadgesForUser(userId, req.authUser!.id);
      recordAuditLog({
        action: 'user_entitlements_updated',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        targetUserId: existing.id,
        targetUsername: existing.username,
        reason: typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : 'Updated user entitlements',
        metadata: { staffRole: Boolean(staffRole), hasPremium: Boolean(hasPremium), creatorVerified: Boolean(creatorVerified) },
      });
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
        `SELECT br.*, u.username, u.email, u.role, u.is_admin, u.staff_role,
                b.name AS badge_name, b.color AS badge_color, b.award_rule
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
        role: string;
        is_admin: number;
        staff_role: number;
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
        ...(isProtectedAdminIdentity(r) ? {} : { email: r.email }),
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
      const targetUser = db.prepare('SELECT username FROM users WHERE id = ?').get(row.user_id) as { username?: string } | undefined;
      recordAuditLog({
        action: 'badge_request_confirmed',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        targetUserId: row.user_id,
        targetUsername: targetUser?.username || '',
        reason: `Confirmed ${row.request_type} request`,
      });
    })();

    res.json({
      success: true,
      awardedBadges: awarded,
      message: 'Request confirmed and qualifying badges awarded automatically.',
    });
  });

  app.post('/api/admin/badge-requests/:id/reject', requireAdmin, (req: AuthedRequest, res) => {
    const reqId = String(req.params.id || '').trim();
    const row = db.prepare('SELECT id, user_id, badge_id, status FROM badge_requests WHERE id = ?').get(reqId) as
      | { id: string; user_id: string; badge_id: string; status: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const now = new Date().toISOString();
    const targetUser = db.prepare('SELECT username FROM users WHERE id = ?').get(row.user_id) as { username?: string } | undefined;
    db.transaction(() => {
      db.prepare(
        "UPDATE badge_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?"
      ).run(req.authUser!.id, now, now, row.id);
      recordAuditLog({
        action: 'badge_request_rejected',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        targetUserId: row.user_id,
        targetUsername: targetUser?.username || '',
        reason: `Rejected ${row.badge_id} request`,
      });
    })();

    res.json({ success: true, message: 'Request rejected.' });
  });

  // Admin: Award a badge to a user (prevents duplicate assignments)
  app.post('/api/admin/users/:userId/badges', requireOwner, (req: AuthedRequest, res) => {
    const userId = String(req.params.userId || '').trim();
    const idCheck = validateBadgeId(req.body?.badgeId);
    if (!userId || !idCheck.valid) {
      res.status(400).json({ error: idCheck.error || 'Valid userId and badgeId are required.' });
      return;
    }

    if (idCheck.normalized === 'owner') {
      res.status(403).json({ error: 'The VEXRA Owner badge can only be assigned by server configuration.' });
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
    db.transaction(() => {
      db.prepare(
        `INSERT INTO user_badges (id, user_id, badge_id, awarded_by, awarded_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), targetUser.id, badge.id, req.authUser!.id, now);

      recordAuditLog({
        action: 'badge_awarded',
        actor: {
          id: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
        },
        targetUserId: targetUser.id,
        targetUsername: targetUser.username,
        reason: typeof req.body?.reason === 'string' && req.body.reason.trim() ? req.body.reason.trim().slice(0, 300) : `Awarded badge "${badge.name}"`,
      });
    })();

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
  app.delete('/api/admin/users/:userId/badges/:badgeId', requireOwner, (req: AuthedRequest, res) => {
    const userId = String(req.params.userId || '').trim();
    const idCheck = validateBadgeId(req.params.badgeId);
    if (!userId || !idCheck.valid) {
      res.status(400).json({ error: 'Valid userId and badgeId are required.' });
      return;
    }

    if (idCheck.normalized === 'owner') {
      res.status(403).json({ error: 'The VEXRA Owner badge cannot be revoked through the Admin Panel.' });
      return;
    }

    const targetUser = db.prepare('SELECT username FROM users WHERE id = ?').get(userId) as { username?: string } | undefined;
    const result = db
      .prepare('DELETE FROM user_badges WHERE user_id = ? AND badge_id = ?')
      .run(userId, idCheck.normalized);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Badge assignment not found.' });
      return;
    }

    recordAuditLog({
      action: 'badge_revoked',
      actor: {
        id: req.authUser!.id,
        username: req.authUser!.username,
        role: req.authUser!.role,
      },
      targetUserId: userId,
      targetUsername: targetUser?.username || '',
      reason: typeof req.body?.reason === 'string' && req.body.reason.trim() ? req.body.reason.trim().slice(0, 300) : `Revoked badge "${idCheck.normalized}"`,
    });

    res.json({
      success: true,
      userId,
      badges: getAwardedBadgesForUser(userId),
    });
  });

  // Profile community: comments, likes, blocks and creator showcase.
  app.get('/api/profiles/:username/community', (req: AuthedRequest, res) => {
    const check = validateUsername(req.params.username);
    if (!check.valid) { res.status(404).json({ error: 'Profile not found.' }); return; }
    const target = db.prepare("SELECT id, username FROM users WHERE username = ? AND account_status = 'active'").get(check.normalized) as {id:string;username:string}|undefined;
    if (!target) { res.status(404).json({ error: 'Profile not found.' }); return; }
    const viewer = resolveOptionalUser(req);
    const viewerBlocksTarget = viewer ? Boolean(db.prepare('SELECT 1 FROM user_blocks WHERE blocker_user_id = ? AND blocked_user_id = ?').get(viewer.id,target.id)) : false;
    const targetBlocksViewer = viewer ? Boolean(db.prepare('SELECT 1 FROM user_blocks WHERE blocker_user_id = ? AND blocked_user_id = ?').get(target.id,viewer.id)) : false;
    const comments = targetBlocksViewer || viewerBlocksTarget ? [] : db.prepare(
      `SELECT c.id,c.body,c.created_at AS createdAt,u.username FROM profile_comments c JOIN users u ON u.id=c.author_user_id WHERE c.profile_user_id=? ORDER BY c.created_at DESC LIMIT 50`
    ).all(target.id);
    const likeCount = (db.prepare('SELECT COUNT(*) AS count FROM profile_likes WHERE profile_user_id=?').get(target.id) as {count:number}).count;
    const liked = viewer ? Boolean(db.prepare('SELECT 1 FROM profile_likes WHERE profile_user_id=? AND user_id=?').get(target.id,viewer.id)) : false;
    const dislikeCount = (db.prepare('SELECT COUNT(*) AS count FROM profile_dislikes WHERE profile_user_id=?').get(target.id) as {count:number}).count;
    const disliked = viewer ? Boolean(db.prepare('SELECT 1 FROM profile_dislikes WHERE profile_user_id=? AND user_id=?').get(target.id,viewer.id)) : false;
    const blocked = viewer ? Boolean(db.prepare('SELECT 1 FROM user_blocks WHERE blocker_user_id=? AND blocked_user_id=?').get(viewer.id,target.id)) : false;
    const showcase = db.prepare("SELECT id,title,description,created_at AS createdAt,snapshot_json AS snapshot FROM profile_showcase WHERE user_id=? ORDER BY created_at DESC LIMIT 12").all(target.id) as Array<{id:string;title:string;description:string;createdAt:string;snapshot:string}>;
    res.json({ comments, likeCount, liked, dislikeCount, disliked, blocked, blockedByProfile: targetBlocksViewer, canInteract: !targetBlocksViewer && !viewerBlocksTarget, showcase: showcase.map(s => ({id:s.id,title:s.title,description:s.description,createdAt:s.createdAt,snapshot: JSON.parse(s.snapshot)})) });
  });

  app.post('/api/profiles/:username/comments', requireAuth, (req: AuthedRequest, res) => {
    const check = validateUsername(req.params.username);
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!check.valid || !body || body.length > 500) { res.status(400).json({ error: 'Comment must contain 1–500 characters.' }); return; }
    const target = db.prepare("SELECT id FROM users WHERE username=? AND account_status='active'").get(check.normalized) as {id:string}|undefined;
    if (!target) { res.status(404).json({ error: 'Profile not found.' }); return; }
    const authorId = req.authUser!.id;
    if (target.id === authorId || db.prepare('SELECT 1 FROM user_blocks WHERE blocker_user_id=? AND blocked_user_id=?').get(target.id,authorId) || db.prepare('SELECT 1 FROM user_blocks WHERE blocker_user_id=? AND blocked_user_id=?').get(authorId,target.id)) { res.status(403).json({ error: 'Comments are unavailable for this profile.' }); return; }
    const id=crypto.randomUUID(), now=new Date().toISOString();
    db.prepare('INSERT INTO profile_comments (id,profile_user_id,author_user_id,body,created_at) VALUES (?,?,?,?,?)').run(id,target.id,authorId,body,now);
    res.status(201).json({ comment:{id,body,createdAt:now,username:req.authUser!.username} });
  });

  app.delete('/api/profiles/:username/comments/:commentId', requireAuth, (req: AuthedRequest, res) => {
    const check=validateUsername(req.params.username);
    if(!check.valid){res.status(404).json({error:'Profile not found.'});return;}
    const target=db.prepare('SELECT id FROM users WHERE username=?').get(check.normalized) as {id:string}|undefined;
    if(!target){res.status(404).json({error:'Profile not found.'});return;}
    const comment=db.prepare('SELECT id,author_user_id FROM profile_comments WHERE id=? AND profile_user_id=?').get(req.params.commentId,target.id) as {id:string;author_user_id:string}|undefined;
    if(!comment){res.status(404).json({error:'Comment not found.'});return;}
    if(comment.author_user_id!==req.authUser!.id && target.id!==req.authUser!.id){res.status(403).json({error:'You cannot delete this comment.'});return;}
    db.prepare('DELETE FROM profile_comments WHERE id=?').run(comment.id);res.json({success:true});
  });

  app.post('/api/profiles/:username/like', requireAuth, (req: AuthedRequest, res) => {
    const check=validateUsername(req.params.username);
    if(!check.valid){res.status(404).json({error:'Profile not found.'});return;}
    const target=db.prepare("SELECT id FROM users WHERE username=? AND account_status='active'").get(check.normalized) as {id:string}|undefined;
    if(!target){res.status(404).json({error:'Profile not found.'});return;}
    if(target.id===req.authUser!.id || db.prepare('SELECT 1 FROM user_blocks WHERE blocker_user_id=? AND blocked_user_id=?').get(target.id,req.authUser!.id) || db.prepare('SELECT 1 FROM user_blocks WHERE blocker_user_id=? AND blocked_user_id=?').get(req.authUser!.id,target.id)){res.status(403).json({error:'You cannot like this profile.'});return;}
    const exists=db.prepare('SELECT 1 FROM profile_likes WHERE profile_user_id=? AND user_id=?').get(target.id,req.authUser!.id);
    if(exists) {
      db.prepare('DELETE FROM profile_likes WHERE profile_user_id=? AND user_id=?').run(target.id,req.authUser!.id);
    } else {
      db.prepare('DELETE FROM profile_dislikes WHERE profile_user_id=? AND user_id=?').run(target.id,req.authUser!.id);
      db.prepare('INSERT OR IGNORE INTO profile_likes(profile_user_id,user_id,created_at) VALUES(?,?,?)').run(target.id,req.authUser!.id,new Date().toISOString());
    }
    const likeCount=(db.prepare('SELECT COUNT(*) AS count FROM profile_likes WHERE profile_user_id=?').get(target.id) as {count:number}).count;
    const dislikeCount=(db.prepare('SELECT COUNT(*) AS count FROM profile_dislikes WHERE profile_user_id=?').get(target.id) as {count:number}).count;
    res.json({liked:!exists,likeCount,dislikeCount,disliked:false});
  });

  app.post('/api/profiles/:username/dislike', requireAuth, (req: AuthedRequest, res) => {
    const check=validateUsername(req.params.username);
    if(!check.valid){res.status(404).json({error:'Profile not found.'});return;}
    const target=db.prepare("SELECT id FROM users WHERE username=? AND account_status='active'").get(check.normalized) as {id:string}|undefined;
    if(!target){res.status(404).json({error:'Profile not found.'});return;}
    if(target.id===req.authUser!.id || db.prepare('SELECT 1 FROM user_blocks WHERE blocker_user_id=? AND blocked_user_id=?').get(target.id,req.authUser!.id) || db.prepare('SELECT 1 FROM user_blocks WHERE blocker_user_id=? AND blocked_user_id=?').get(req.authUser!.id,target.id)){res.status(403).json({error:'You cannot react to this profile.'});return;}
    const exists=db.prepare('SELECT 1 FROM profile_dislikes WHERE profile_user_id=? AND user_id=?').get(target.id,req.authUser!.id);
    if(exists) {
      db.prepare('DELETE FROM profile_dislikes WHERE profile_user_id=? AND user_id=?').run(target.id,req.authUser!.id);
    } else {
      db.prepare('DELETE FROM profile_likes WHERE profile_user_id=? AND user_id=?').run(target.id,req.authUser!.id);
      db.prepare('INSERT OR IGNORE INTO profile_dislikes(profile_user_id,user_id,created_at) VALUES(?,?,?)').run(target.id,req.authUser!.id,new Date().toISOString());
    }
    const likeCount=(db.prepare('SELECT COUNT(*) AS count FROM profile_likes WHERE profile_user_id=?').get(target.id) as {count:number}).count;
    const dislikeCount=(db.prepare('SELECT COUNT(*) AS count FROM profile_dislikes WHERE profile_user_id=?').get(target.id) as {count:number}).count;
    res.json({disliked:!exists,dislikeCount,likeCount,liked:false});
  });

  app.post('/api/users/:username/block', requireAuth, (req: AuthedRequest, res) => {
    const check=validateUsername(req.params.username);
    if(!check.valid){res.status(404).json({error:'User not found.'});return;}
    const target=db.prepare('SELECT id FROM users WHERE username=?').get(check.normalized) as {id:string}|undefined;
    if(!target){res.status(404).json({error:'User not found.'});return;}
    if(target.id===req.authUser!.id){res.status(400).json({error:'You cannot block yourself.'});return;}
    db.prepare('INSERT OR IGNORE INTO user_blocks(blocker_user_id,blocked_user_id,created_at) VALUES(?,?,?)').run(req.authUser!.id,target.id,new Date().toISOString());
    res.json({success:true,blocked:true});
  });
  app.delete('/api/users/:username/block', requireAuth, (req: AuthedRequest, res) => {
    const check=validateUsername(req.params.username);
    if(!check.valid){res.status(404).json({error:'User not found.'});return;}
    const target=db.prepare('SELECT id FROM users WHERE username=?').get(check.normalized) as {id:string}|undefined;
    if(!target){res.status(404).json({error:'User not found.'});return;}
    db.prepare('DELETE FROM user_blocks WHERE blocker_user_id=? AND blocked_user_id=?').run(req.authUser!.id,target.id);
    res.json({success:true,blocked:false});
  });

  app.get('/api/dashboard/showcase', requireAuth, (req: AuthedRequest, res) => {
    const rows = db.prepare('SELECT id,title,description,created_at AS createdAt,snapshot_json AS snapshot FROM profile_showcase WHERE user_id=? ORDER BY created_at DESC LIMIT 50').all(req.authUser!.id) as Array<{id:string;title:string;description:string;createdAt:string;snapshot:string}>;
    res.json({ templates: rows.map((row) => {
      let snapshot: Record<string, unknown> = {};
      try { snapshot = JSON.parse(row.snapshot) as Record<string, unknown>; } catch { /* skip malformed snapshot data */ }
      return { id: row.id, title: row.title, description: row.description, createdAt: row.createdAt, customCss: typeof snapshot.customCss === 'string' ? snapshot.customCss : '' };
    }) });
  });

  app.post('/api/dashboard/showcase', requireAuth, (req: AuthedRequest, res) => {
    const title=typeof req.body?.title==='string'?req.body.title.trim().slice(0,60):'';
    const description=typeof req.body?.description==='string'?req.body.description.trim().slice(0,240):'';
    const customCss = sanitizeProfileCss(req.body?.customCss);
    if (customCss === null) { res.status(400).json({error:'CSS could not be accepted. Use profile-scoped CSS with normal rules, @media or @keyframes; external URLs, imports and scripts are blocked.'}); return; }
    if(!title){res.status(400).json({error:'A template title is required.'});return;}
    const userId=req.authUser!.id;
    const profile=db.prepare('SELECT * FROM profiles WHERE user_id=?').get(userId) as ProfileRow|undefined;
    if(!profile){res.status(404).json({error:'Profile not found.'});return;}
    const snapshot={backgroundType:profile.background_type,backgroundBlur:profile.background_blur,backgroundOpacity:profile.background_opacity,cursorPreset:profile.cursor_preset,fontFamily:profile.font_family,accentColor:profile.accent_color,cardOpacity:profile.card_opacity,cardBlur:profile.card_blur,cardRadius:profile.card_radius,cardBorderGlow:Boolean(profile.card_border_glow),layoutAlign:profile.layout_align,profileEffect:profile.profile_effect,customCss};
    const id=crypto.randomUUID(),now=new Date().toISOString();
    db.prepare('INSERT INTO profile_showcase(id,user_id,title,description,snapshot_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(id,userId,title,description,JSON.stringify(snapshot),now,now);
    res.status(201).json({success:true,id});
  });
  app.post('/api/dashboard/showcase/:id/use', requireAuth, (req: AuthedRequest, res) => {
    const item=db.prepare('SELECT snapshot_json FROM profile_showcase WHERE id=?').get(req.params.id) as {snapshot_json:string}|undefined;
    if(!item){res.status(404).json({error:'Showcase template not found.'});return;}
    let snapshot:Record<string,unknown>;
    try{snapshot=JSON.parse(item.snapshot_json) as Record<string,unknown>;}catch{res.status(500).json({error:'Template data is invalid.'});return;}
    const current=db.prepare('SELECT * FROM profiles WHERE user_id=?').get(req.authUser!.id) as ProfileRow|undefined;
    if(!current){res.status(404).json({error:'Profile not found.'});return;}
    const fonts=ALLOWED_FONTS, effects=ALLOWED_EFFECTS, cursors=ALLOWED_CURSORS;
    const font=typeof snapshot.fontFamily==='string'&&fonts.has(snapshot.fontFamily)?snapshot.fontFamily:current.font_family;
    const effect=typeof snapshot.profileEffect==='string'&&effects.has(snapshot.profileEffect)?snapshot.profileEffect:current.profile_effect;
    const cursor=typeof snapshot.cursorPreset==='string'&&cursors.has(snapshot.cursorPreset)?snapshot.cursorPreset:current.cursor_preset;
    const color=typeof snapshot.accentColor==='string'&&/^#[0-9a-fA-F]{6}$/.test(snapshot.accentColor)?snapshot.accentColor:current.accent_color;
    const number=(key:string,min:number,max:number,fallback:number)=>{const n=Number(snapshot[key]);return Number.isFinite(n)?Math.min(max,Math.max(min,Math.round(n))):fallback;};
    const templateCss = sanitizeProfileCss(typeof snapshot.customCss === 'string' ? snapshot.customCss : '');
    if (templateCss === null) { res.status(400).json({ error: 'This template contains unsupported CSS. It was not applied.' }); return; }
    db.prepare(`UPDATE profiles SET font_family=?,profile_effect=?,cursor_preset=?,accent_color=?,background_type=?,background_blur=?,background_opacity=?,card_opacity=?,card_blur=?,card_radius=?,card_border_glow=?,layout_align=?,custom_css=?,updated_at=? WHERE user_id=?`).run(
      font,effect,cursor,color,
      snapshot.backgroundType==='image'||snapshot.backgroundType==='video'||snapshot.backgroundType==='none'?snapshot.backgroundType:current.background_type,
      number('backgroundBlur',0,24,current.background_blur),number('backgroundOpacity',10,100,current.background_opacity),
      number('cardOpacity',20,100,current.card_opacity),number('cardBlur',0,32,current.card_blur),number('cardRadius',0,28,current.card_radius),
      typeof snapshot.cardBorderGlow==='boolean'?(snapshot.cardBorderGlow?1:0):current.card_border_glow,
      snapshot.layoutAlign==='left'||snapshot.layoutAlign==='center'?snapshot.layoutAlign:current.layout_align,
      templateCss,new Date().toISOString(),req.authUser!.id
    );
    res.json({success:true,message:'Template applied to your profile styling.'});
  });

  app.delete('/api/dashboard/showcase/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare('DELETE FROM profile_showcase WHERE id=? AND user_id=?').run(req.params.id,req.authUser!.id);
    res.json({success:true});
  });

  // Public: Featured / published profiles directory (real DB profiles only)
  app.get('/api/profiles/featured', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT u.username, u.email_verified, p.display_name, p.bio, p.avatar_url, p.accent_color, p.views_count
         FROM users u
         JOIN profiles p ON p.user_id = u.id
         WHERE p.is_published = 1 AND u.account_status = 'active'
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
      .prepare('SELECT id, username, email_verified, account_status, created_at FROM users WHERE username = ?')
      .get(check.normalized) as
      | Pick<UserRow, 'id' | 'username' | 'email_verified' | 'account_status' | 'created_at'>
      | undefined;

    if (!user) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const viewer = resolveOptionalUser(req);
    const isAdminViewer = viewer?.role === 'owner' || viewer?.role === 'admin';
    if (user.account_status === 'suspended' && !isAdminViewer) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    refreshExpiredPremiumIfNeeded(user.id);
    const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id) as ProfileRow | undefined;
    if (!profile) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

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

  // Custom domains: requests are manually reviewed by the VEXRA team.
  app.get('/api/dashboard/custom-domain', requireAuth, (req: AuthedRequest, res) => {
    const row = db.prepare(
      "SELECT id, status, created_at, updated_at FROM custom_domain_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 1"
    ).get(req.authUser!.id) as { id: string; status: 'pending' | 'approved' | 'rejected'; created_at: string; updated_at: string } | undefined;
    const assignment = db.prepare("SELECT custom_url FROM custom_domain_assignments WHERE user_id = ?").get(req.authUser!.id) as { custom_url: string } | undefined;
    res.json({ request: row ? { id: row.id, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at } : null, canCreate: row?.status === 'approved', assignedUrl: assignment?.custom_url || null });
  });

  app.post('/api/dashboard/custom-domain/request', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const existing = db.prepare(
      "SELECT id, status FROM custom_domain_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 1"
    ).get(userId) as { id: string; status: string } | undefined;
    if (existing?.status === 'approved') { res.status(409).json({ error: 'Custom domain access is already approved.' }); return; }
    if (existing?.status === 'pending') { res.status(409).json({ error: 'Your custom domain request is already pending.' }); return; }
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    db.prepare(
      "INSERT INTO custom_domain_requests (id, user_id, status, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?)"
    ).run(id, userId, now, now);
    res.status(201).json({ success: true, request: { id, status: 'pending', createdAt: now, updatedAt: now }, discordUrl: 'https://discord.gg/vexrawtf' });
  });

  app.get('/api/admin/custom-domain-requests', requireAdmin, (_req, res) => {
    const rows = db.prepare(
      `SELECT r.id, r.user_id, r.status, r.created_at, r.updated_at, r.reviewed_at,
              u.username, a.custom_url
       FROM custom_domain_requests r JOIN users u ON u.id = r.user_id
       LEFT JOIN custom_domain_assignments a ON a.user_id = u.id
       ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC LIMIT 100`
    ).all() as Array<{ id:string; user_id:string; status:string; created_at:string; updated_at:string; reviewed_at:string|null; username:string; custom_url:string|null }>;
    res.json({ requests: rows.map(r => ({ id:r.id, userId:r.user_id, username:r.username, assignedUrl:r.custom_url, status:r.status, createdAt:r.created_at, updatedAt:r.updated_at, reviewedAt:r.reviewed_at })) });
  });

  app.post('/api/admin/custom-domain-requests/:id/:decision', requireAdmin, (req: AuthedRequest, res) => {
    const decision = req.params.decision;
    if (decision !== 'approve' && decision !== 'reject') { res.status(400).json({ error: 'Invalid decision.' }); return; }
    const status = decision === 'approve' ? 'approved' : 'rejected';
    const now = new Date().toISOString();
    const result = db.prepare(
      "UPDATE custom_domain_requests SET status = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'"
    ).run(status, req.authUser!.id, now, now, req.params.id);
    if (!result.changes) { res.status(404).json({ error: 'Pending custom domain request not found.' }); return; }
    const request = db.prepare("SELECT user_id FROM custom_domain_requests WHERE id = ?").get(req.params.id) as { user_id:string };
    recordAuditLog({ action: status === 'approved' ? 'custom_domain_request_approved' : 'custom_domain_request_rejected', actor: { id:req.authUser!.id, username:req.authUser!.username, role:req.authUser!.role }, targetUserId:request.user_id, reason:'Custom domain request reviewed' });
    res.json({ success: true, status });
  });

  app.post('/api/admin/custom-domains/assign', requireAdmin, (req: AuthedRequest, res) => {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const rawUrl = String(req.body?.customUrl || '').trim();
    const check = validateUsername(username);
    if (!check.valid) { res.status(400).json({ error: 'Enter a valid username.' }); return; }
    let parsed: URL;
    try { parsed = new URL(rawUrl); } catch { res.status(400).json({ error: 'Enter a valid HTTPS URL.' }); return; }
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password || parsed.search || parsed.hash) {
      res.status(400).json({ error: 'Use an HTTPS URL without login details, query parameters or fragments.' }); return;
    }
    const normalizedUrl = parsed.toString().replace(/\/$/, '');
    const target = db.prepare("SELECT id FROM users WHERE username = ?").get(check.normalized) as { id:string } | undefined;
    if (!target) { res.status(404).json({ error: 'VEXRA user not found.' }); return; }
    const now = new Date().toISOString();
    try {
      db.prepare(`INSERT INTO custom_domain_assignments (id, user_id, custom_url, assigned_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET custom_url = excluded.custom_url, assigned_by = excluded.assigned_by, updated_at = excluded.updated_at`)
        .run(crypto.randomUUID(), target.id, normalizedUrl, req.authUser!.id, now, now);
    } catch (error) {
      res.status(409).json({ error: 'This URL is already assigned to another VEXRA profile.' }); return;
    }
    recordAuditLog({ action:'custom_domain_assigned', actor:{ id:req.authUser!.id, username:req.authUser!.username, role:req.authUser!.role }, targetUserId:target.id, reason:'Custom URL assigned: '+normalizedUrl });
    res.json({ success:true, username:check.normalized, assignedUrl:normalizedUrl });
  });

  app.delete('/api/admin/custom-domains/assign/:username', requireAdmin, (req: AuthedRequest, res) => {
    const check = validateUsername(req.params.username);
    if (!check.valid) { res.status(400).json({ error:'Invalid username.' }); return; }
    const target = db.prepare("SELECT id FROM users WHERE username = ?").get(check.normalized) as { id:string } | undefined;
    if (!target) { res.status(404).json({ error:'VEXRA user not found.' }); return; }
    db.prepare("DELETE FROM custom_domain_assignments WHERE user_id = ?").run(target.id);
    res.json({ success:true });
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
