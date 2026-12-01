import fs from 'fs';
import path from 'path';
import initSqlJs, { Database as SqlJsDatabase, SqlValue } from 'sql.js';
import { config } from './config';

let rawDb: SqlJsDatabase | null = null;
let initPromise: Promise<void> | null = null;
let txDepth = 0;

function ensureDb(): SqlJsDatabase {
  if (!rawDb) {
    throw new Error('Database is not initialized. Ensure initDatabase() completes before handling requests.');
  }
  return rawDb;
}

function normalizeParams(args: unknown[]): SqlValue[] {
  const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
  return flat.map((val) => {
    if (val === undefined || val === null) return null;
    if (typeof val === 'boolean') return val ? 1 : 0;
    if (typeof val === 'number' || typeof val === 'string' || val instanceof Uint8Array) {
      return val;
    }
    return String(val);
  });
}

function persistToDisk(): void {
  const instance = ensureDb();
  const dir = path.dirname(config.dbPath);
  fs.mkdirSync(dir, { recursive: true });
  const data = Buffer.from(instance.export());
  const tmpPath = `${config.dbPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, data);
  fs.renameSync(tmpPath, config.dbPath);
}

class PreparedStatement {
  private readonly sql: string;

  constructor(sql: string) {
    this.sql = sql;
  }

  get(...params: unknown[]): unknown {
    const instance = ensureDb();
    const stmt = instance.prepare(this.sql);
    try {
      const bound = normalizeParams(params);
      if (bound.length > 0) {
        stmt.bind(bound);
      }
      if (!stmt.step()) {
        return undefined;
      }
      return stmt.getAsObject();
    } finally {
      stmt.free();
    }
  }

  all(...params: unknown[]): unknown[] {
    const instance = ensureDb();
    const stmt = instance.prepare(this.sql);
    try {
      const bound = normalizeParams(params);
      if (bound.length > 0) {
        stmt.bind(bound);
      }
      const rows: unknown[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  run(...params: unknown[]): { changes: number; lastInsertRowid: number } {
    const instance = ensureDb();
    const stmt = instance.prepare(this.sql);
    try {
      const bound = normalizeParams(params);
      if (bound.length > 0) {
        stmt.bind(bound);
      }
      stmt.step();
    } finally {
      stmt.free();
    }

    const changes = instance.getRowsModified();
    let lastInsertRowid = 0;
    const rowIdStmt = instance.prepare('SELECT last_insert_rowid() AS id');
    try {
      if (rowIdStmt.step()) {
        const res = rowIdStmt.getAsObject() as { id?: unknown };
        lastInsertRowid = typeof res.id === 'number' ? res.id : Number(res.id || 0);
      }
    } finally {
      rowIdStmt.free();
    }

    if (txDepth === 0) {
      persistToDisk();
    }

    return { changes, lastInsertRowid };
  }
}

export const db = {
  prepare(sql: string): PreparedStatement {
    return new PreparedStatement(sql);
  },

  exec(sql: string): void {
    const instance = ensureDb();
    instance.exec(sql);
    if (
      txDepth === 0 &&
      /\b(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|REPLACE|VACUUM)\b/i.test(sql)
    ) {
      persistToDisk();
    }
  },

  pragma(pragmaStatement: string): unknown {
    const instance = ensureDb();
    const normalized = pragmaStatement.trim();
    if (/^journal_mode\s*=/i.test(normalized)) {
      // sql.js operates on single-file SQLite images without WAL sidecars
      return 'memory';
    }
    const results = instance.exec(`PRAGMA ${normalized};`);
    if (!results.length || !results[0].values.length) {
      return undefined;
    }
    return results[0].values[0][0];
  },

  transaction<TArgs extends unknown[], TResult>(
    fn: (...args: TArgs) => TResult
  ): (...args: TArgs) => TResult {
    return (...args: TArgs): TResult => {
      const instance = ensureDb();
      const depth = txDepth;
      const savepointName = `sp_${depth}`;

      if (depth === 0) {
        instance.exec('BEGIN IMMEDIATE;');
      } else {
        instance.exec(`SAVEPOINT ${savepointName};`);
      }

      txDepth = depth + 1;
      try {
        const result = fn(...args);
        if (depth === 0) {
          instance.exec('COMMIT;');
        } else {
          instance.exec(`RELEASE SAVEPOINT ${savepointName};`);
        }
        txDepth = depth;
        if (depth === 0) {
          persistToDisk();
        }
        return result;
      } catch (err) {
        try {
          if (depth === 0) {
            instance.exec('ROLLBACK;');
          } else {
            instance.exec(`ROLLBACK TO SAVEPOINT ${savepointName};`);
            instance.exec(`RELEASE SAVEPOINT ${savepointName};`);
          }
        } catch {
          // Ignore secondary rollback errors
        }
        txDepth = depth;
        throw err;
      }
    };
  },

  close(): void {
    if (rawDb) {
      try {
        persistToDisk();
      } catch {
        // Ignore flush failure on shutdown
      }
      rawDb.close();
      rawDb = null;
      initPromise = null;
      txDepth = 0;
    }
  },
};

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    is_admin INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    user_agent TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS email_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL CHECK (type IN ('verify', 'reset')),
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS profiles (
    user_id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '/src/assets/images/preset_avatar_orb_1795957892439.jpg',
    background_url TEXT NOT NULL DEFAULT '/src/assets/images/preset_bg_abyss_1795957890963.jpg',
    background_type TEXT NOT NULL DEFAULT 'image' CHECK (background_type IN ('image', 'video', 'none')),
    background_blur INTEGER NOT NULL DEFAULT 2,
    background_opacity INTEGER NOT NULL DEFAULT 60,
    music_url TEXT NOT NULL DEFAULT '',
    music_title TEXT NOT NULL DEFAULT '',
    music_artist TEXT NOT NULL DEFAULT '',
    music_cover_url TEXT NOT NULL DEFAULT '',
    music_autoplay INTEGER NOT NULL DEFAULT 1,
    music_visible INTEGER NOT NULL DEFAULT 1,
    cursor_preset TEXT NOT NULL DEFAULT 'ring',
    cursor_url TEXT NOT NULL DEFAULT '',
    cursor_trail INTEGER NOT NULL DEFAULT 0,
    font_family TEXT NOT NULL DEFAULT 'Outfit',
    accent_color TEXT NOT NULL DEFAULT '#168BFF',
    card_opacity INTEGER NOT NULL DEFAULT 74,
    card_blur INTEGER NOT NULL DEFAULT 18,
    card_radius INTEGER NOT NULL DEFAULT 16,
    card_border_glow INTEGER NOT NULL DEFAULT 1,
    layout_align TEXT NOT NULL DEFAULT 'center' CHECK (layout_align IN ('center', 'left')),
    profile_effect TEXT NOT NULL DEFAULT 'starfield' CHECK (profile_effect IN ('none', 'snow', 'rain', 'starfield', 'embers', 'scanlines')),
    click_to_enter INTEGER NOT NULL DEFAULT 1,
    enter_text TEXT NOT NULL DEFAULT 'Click to enter',
    show_views INTEGER NOT NULL DEFAULT 1,
    is_published INTEGER NOT NULL DEFAULT 1,
    views_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS social_links (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    url TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    enabled INTEGER NOT NULL DEFAULT 1,
    clicks_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS custom_buttons (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'link',
    style TEXT NOT NULL DEFAULT 'glass' CHECK (style IN ('glass', 'solid', 'outline')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    enabled INTEGER NOT NULL DEFAULT 1,
    clicks_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS analytics_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    event_type TEXT NOT NULL CHECK (event_type IN ('view', 'social_click', 'button_click')),
    target_id TEXT NOT NULL DEFAULT '',
    target_label TEXT NOT NULL DEFAULT '',
    referrer TEXT NOT NULL DEFAULT 'Direct',
    device_type TEXT NOT NULL DEFAULT 'desktop',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS uploaded_files (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('avatar', 'background', 'music', 'music_cover', 'cursor')),
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    url TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS badges (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    svg_icon TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    color TEXT NOT NULL DEFAULT '#168BFF',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_badges (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    badge_id TEXT NOT NULL,
    awarded_by TEXT NOT NULL DEFAULT '',
    awarded_at TEXT NOT NULL,
    UNIQUE(user_id, badge_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (badge_id) REFERENCES badges(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_email_tokens_user_id ON email_tokens(user_id);
  CREATE INDEX IF NOT EXISTS idx_social_links_user_id ON social_links(user_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_custom_buttons_user_id ON custom_buttons(user_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_analytics_user_created ON analytics_events(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_uploaded_files_user ON uploaded_files(user_id, category);
  CREATE INDEX IF NOT EXISTS idx_badges_category ON badges(category);
  CREATE INDEX IF NOT EXISTS idx_user_badges_user ON user_badges(user_id, awarded_at);
  CREATE INDEX IF NOT EXISTS idx_user_badges_badge ON user_badges(badge_id);
`;

export function initDatabase(): Promise<void> {
  if (rawDb) return Promise.resolve();
  if (initPromise) return initPromise;

  initPromise = (async () => {
    fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

    const SQL = await initSqlJs();
    let existingBytes: Buffer | undefined;
    let needsInitialPersist = false;

    if (fs.existsSync(config.dbPath)) {
      const stat = fs.statSync(config.dbPath);
      if (stat.size > 0) {
        const walPath = `${config.dbPath}-wal`;
        if (fs.existsSync(walPath) && fs.statSync(walPath).size > 0) {
          console.warn(
            `[db] Detected non-empty WAL file at ${walPath}. Creating pre-migration backup and continuing cleanly; checkpoint WAL if transferring from an open WAL database.`
          );
          const backupPath = `${config.dbPath}.pre-migration.bak`;
          if (!fs.existsSync(backupPath)) {
            fs.copyFileSync(config.dbPath, backupPath);
          }
        }
        existingBytes = fs.readFileSync(config.dbPath);
      } else {
        needsInitialPersist = true;
      }
    } else {
      needsInitialPersist = true;
    }

    rawDb = existingBytes ? new SQL.Database(existingBytes) : new SQL.Database();
    rawDb.exec('PRAGMA foreign_keys = ON;');
    rawDb.exec('PRAGMA journal_mode = DELETE;');
    rawDb.exec(SCHEMA_SQL);

    // Idempotent column migration for existing vexra.db databases
    const userColsResult = rawDb.exec('PRAGMA table_info(users);');
    const userColNames = new Set(
      (userColsResult[0]?.values || []).map((row) => String(row[1] || '').toLowerCase())
    );
    if (!userColNames.has('is_admin')) {
      rawDb.exec('ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;');
      needsInitialPersist = true;
    }

    if (needsInitialPersist) {
      persistToDisk();
    }
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

export interface UserRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  email_verified: number;
  is_admin?: number;
  created_at: string;
  updated_at: string;
}

export interface BadgeRow {
  id: string;
  name: string;
  description: string;
  svg_icon: string;
  category: string;
  color: string;
  created_at: string;
  updated_at: string;
}

export interface UserBadgeRow {
  id: string;
  user_id: string;
  badge_id: string;
  awarded_by: string;
  awarded_at: string;
}

export interface ProfileRow {
  user_id: string;
  display_name: string;
  bio: string;
  avatar_url: string;
  background_url: string;
  background_type: 'image' | 'video' | 'none';
  background_blur: number;
  background_opacity: number;
  music_url: string;
  music_title: string;
  music_artist: string;
  music_cover_url: string;
  music_autoplay: number;
  music_visible: number;
  cursor_preset: string;
  cursor_url: string;
  cursor_trail: number;
  font_family: string;
  accent_color: string;
  card_opacity: number;
  card_blur: number;
  card_radius: number;
  card_border_glow: number;
  layout_align: 'center' | 'left';
  profile_effect: 'none' | 'snow' | 'rain' | 'starfield' | 'embers' | 'scanlines';
  click_to_enter: number;
  enter_text: string;
  show_views: number;
  is_published: number;
  views_count: number;
  updated_at: string;
}

export interface SocialLinkRow {
  id: string;
  user_id: string;
  platform: string;
  url: string;
  label: string;
  sort_order: number;
  enabled: number;
  clicks_count: number;
  created_at: string;
}

export interface CustomButtonRow {
  id: string;
  user_id: string;
  title: string;
  subtitle: string;
  url: string;
  icon: string;
  style: 'glass' | 'solid' | 'outline';
  sort_order: number;
  enabled: number;
  clicks_count: number;
  created_at: string;
}
