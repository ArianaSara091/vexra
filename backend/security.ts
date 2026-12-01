import crypto from 'crypto';
import { config } from './config';

export const RESERVED_USERNAMES = new Set([
  'login',
  'register',
  'signup',
  'signin',
  'logout',
  'dashboard',
  'verify-email',
  'forgot-password',
  'reset-password',
  'api',
  'uploads',
  'assets',
  'src',
  'health',
  'admin',
  'settings',
  'analytics',
  'explore',
  'terms',
  'privacy',
  'vexra',
  'support',
  'help',
]);

export function validateUsername(username: unknown): { valid: boolean; normalized: string; error?: string } {
  if (typeof username !== 'string') {
    return { valid: false, normalized: '', error: 'Username must be a string.' };
  }
  const normalized = username.trim().toLowerCase();
  if (normalized.length < 2 || normalized.length > 24) {
    return { valid: false, normalized, error: 'Username must be between 2 and 24 characters.' };
  }
  if (!/^[a-z0-9][a-z0-9_.-]*[a-z0-9]$/.test(normalized) && !/^[a-z0-9]{2}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Username can only use letters, numbers, underscores, hyphens, and dots.',
    };
  }
  if (normalized.includes('..')) {
    return { valid: false, normalized, error: 'Username cannot contain consecutive dots.' };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return { valid: false, normalized, error: 'This username is reserved.' };
  }
  return { valid: true, normalized };
}

export function validateEmail(email: unknown): { valid: boolean; normalized: string; error?: string } {
  if (typeof email !== 'string') {
    return { valid: false, normalized: '', error: 'Email is required.' };
  }
  const normalized = email.trim().toLowerCase();
  if (normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { valid: false, normalized, error: 'Please enter a valid email address.' };
  }
  return { valid: true, normalized };
}

export function sanitizeUrl(raw: unknown, allowEmpty = true): string | null {
  if (raw === undefined || raw === null || raw === '') {
    return allowEmpty ? '' : null;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return allowEmpty ? '' : null;

  // Allow safe internal asset or upload paths
  if (
    (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/')) &&
    !trimmed.includes('..') &&
    !/[\s<>"'`]/.test(trimmed)
  ) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  if (keyBuf.length !== derivedKey.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedKey);
}

export interface SessionJwtPayload {
  sub: string;
  sid: string;
  username: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signSessionJwt(userId: string, sessionId: string, username: string, ttlSeconds = 60 * 60 * 24 * 7): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: SessionJwtPayload = {
    sub: userId,
    sid: sessionId,
    username,
    iat: now,
    exp: now + ttlSeconds,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', config.jwtSecret).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${signature}`;
}

export function verifySessionJwt(token: string): SessionJwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', config.jwtSecret).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(body)) as SessionJwtPayload;
    if (!payload || !payload.sub || !payload.sid || !payload.exp) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function hashOpaqueToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function validateBadgeId(rawId: unknown): { valid: boolean; normalized: string; error?: string } {
  if (typeof rawId !== 'string') {
    return { valid: false, normalized: '', error: 'Badge ID is required.' };
  }
  const normalized = rawId
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');

  if (normalized.length < 2 || normalized.length > 48) {
    return { valid: false, normalized, error: 'Badge ID must be between 2 and 48 characters (a-z, 0-9, -, _).' };
  }
  if (!/^[a-z0-9][a-z0-9_-]*[a-z0-9]$/.test(normalized) && !/^[a-z0-9]{2}$/.test(normalized)) {
    return { valid: false, normalized, error: 'Badge ID must start and end with a letter or number.' };
  }
  return { valid: true, normalized };
}

export function validateAndSanitizeSvg(rawSvg: unknown): { valid: boolean; svg?: string; error?: string } {
  if (typeof rawSvg !== 'string') {
    return { valid: false, error: 'SVG markup must be a text string.' };
  }

  let cleaned = rawSvg
    .replace(/^\uFEFF/, '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();

  if (!cleaned) {
    return { valid: false, error: 'SVG file is empty.' };
  }

  if (Buffer.byteLength(cleaned, 'utf8') > 128 * 1024) {
    return { valid: false, error: 'SVG file exceeds the 128 KB size limit.' };
  }

  if (/\x00/.test(cleaned)) {
    return { valid: false, error: 'SVG contains invalid binary bytes.' };
  }

  // Reject dangerous active content, external resource injection, or XML entity attacks
  const forbiddenPatterns: Array<[RegExp, string]> = [
    [/<!DOCTYPE/i, 'DOCTYPE declarations are not permitted in SVGs.'],
    [/<!ENTITY/i, 'XML entity declarations are not permitted in SVGs.'],
    [/<!ELEMENT/i, 'XML element declarations are not permitted in SVGs.'],
    [/<script\b/i, 'Script tags are not permitted in SVG icons.'],
    [/<foreignObject\b/i, 'foreignObject elements are not permitted in SVG icons.'],
    [/<iframe\b|<object\b|<embed\b|<applet\b|<base\b|<meta\b|<link\b/i, 'Embedded HTML elements are not permitted in SVG icons.'],
    [/\son[a-z]+\s*=/i, 'Inline event handlers (on*) are not permitted in SVG icons.'],
    [/javascript:|vbscript:|data\s*:\s*text\/html/i, 'Executable URI schemes are not permitted in SVG icons.'],
    [/(?:xlink:)?href\s*=\s*["']\s*(?!#)/i, 'External href references are not permitted in SVG icons.'],
    [/url\(\s*["']?\s*(?!#)/i, 'External CSS url() references are not permitted in SVG icons.'],
    [/@import/i, 'CSS @import rules are not permitted in SVG icons.'],
  ];

  for (const [pattern, reason] of forbiddenPatterns) {
    if (pattern.test(cleaned)) {
      return { valid: false, error: reason };
    }
  }

  const startMatch = cleaned.match(/^<svg\b([^>]*)>/i);
  if (!startMatch || !/<\/svg>\s*$/i.test(cleaned)) {
    return { valid: false, error: 'File must contain a valid root <svg>...</svg> element.' };
  }

  // Ensure xmlns is set so SVG renders cleanly via data URI in <img> elements
  if (!/\bxmlns\s*=/i.test(startMatch[1])) {
    cleaned = cleaned.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  return { valid: true, svg: cleaned };
}
