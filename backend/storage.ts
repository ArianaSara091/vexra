import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { config } from './config';

export type UploadCategory = 'avatar' | 'background' | 'music' | 'music_cover' | 'cursor';

const CATEGORY_RULES: Record<UploadCategory, { mimes: Set<string>; exts: Set<string>; maxBytes: number }> = {
  avatar: {
    mimes: new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
    exts: new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']),
    maxBytes: 8 * 1024 * 1024,
  },
  background: {
    mimes: new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']),
    exts: new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.mp4', '.webm']),
    maxBytes: 30 * 1024 * 1024,
  },
  music: {
    mimes: new Set(['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/aac']),
    exts: new Set(['.mp3', '.wav', '.ogg', '.m4a']),
    maxBytes: 25 * 1024 * 1024,
  },
  music_cover: {
    mimes: new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
    exts: new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']),
    maxBytes: 8 * 1024 * 1024,
  },
  cursor: {
    mimes: new Set(['image/png', 'image/webp', 'image/gif', 'image/x-icon', 'application/octet-stream']),
    exts: new Set(['.png', '.webp', '.gif', '.cur']),
    maxBytes: 2 * 1024 * 1024,
  },
};

fs.mkdirSync(config.uploadDir, { recursive: true });

export function isValidCategory(value: string): value is UploadCategory {
  return value in CATEGORY_RULES;
}

export function resolveSafeUploadPath(relativeFilename: string): string | null {
  const baseDir = path.resolve(config.uploadDir);
  const resolved = path.resolve(baseDir, relativeFilename);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

export function deleteUploadedFileByUrl(url: string): void {
  if (!url || !url.startsWith('/uploads/')) return;
  const rel = url.slice('/uploads/'.length);
  const safePath = resolveSafeUploadPath(rel);
  if (safePath && fs.existsSync(safePath)) {
    try {
      fs.unlinkSync(safePath);
    } catch {
      // Ignore cleanup failure
    }
  }
}

export function createUploadMiddleware(category: UploadCategory) {
  const rules = CATEGORY_RULES[category];

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      const catDir = path.resolve(config.uploadDir, category);
      fs.mkdirSync(catDir, { recursive: true });
      cb(null, catDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = rules.exts.has(ext) ? ext : '';
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: rules.maxBytes },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!rules.exts.has(ext) || !rules.mimes.has(file.mimetype)) {
        cb(new Error(`Unsupported file type (${ext || file.mimetype}) for ${category}.`));
        return;
      }
      cb(null, true);
    },
  });
}
