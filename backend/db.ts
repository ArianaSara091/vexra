import crypto from 'crypto';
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
    account_number INTEGER UNIQUE,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    is_admin INTEGER NOT NULL DEFAULT 0,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('owner', 'admin', 'staff', 'user')),
    account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended')),
    status_reason TEXT NOT NULL DEFAULT '',
    staff_role INTEGER NOT NULL DEFAULT 0,
    helper_eligible INTEGER NOT NULL DEFAULT 0,
    has_premium INTEGER NOT NULL DEFAULT 0,
    premium_expires_at TEXT,
    creator_verified INTEGER NOT NULL DEFAULT 0,
    donated_eur REAL NOT NULL DEFAULT 0,
    gifted_count INTEGER NOT NULL DEFAULT 0,
    has_image_host INTEGER NOT NULL DEFAULT 0,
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

  CREATE TABLE IF NOT EXISTS referral_accounts (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    code TEXT NOT NULL UNIQUE,
    points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS referrals (
    id TEXT PRIMARY KEY,
    referrer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    referred_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    referral_code TEXT NOT NULL,
    points_awarded INTEGER NOT NULL DEFAULT 0,
    awarded_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS rewards (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    points_cost INTEGER NOT NULL CHECK (points_cost > 0),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS reward_claims (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reward_id TEXT REFERENCES rewards(id) ON DELETE SET NULL,
    reward_name TEXT NOT NULL,
    points_cost INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Pending Delivery', 'Completed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS profiles (
    user_id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '/src/assets/images/preset_avatar_orb_1795957892439.jpg',
    avatar_decoration_url TEXT NOT NULL DEFAULT '',
    background_url TEXT NOT NULL DEFAULT '/src/assets/images/preset_bg_abyss_1795957890963.jpg',
    background_type TEXT NOT NULL DEFAULT 'image' CHECK (background_type IN ('image', 'video', 'none')),
    custom_css TEXT NOT NULL DEFAULT '',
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
    requirement TEXT NOT NULL DEFAULT '',
    action_label TEXT NOT NULL DEFAULT '',
    action_url TEXT NOT NULL DEFAULT '',
    award_rule TEXT NOT NULL DEFAULT 'manual',
    award_text TEXT NOT NULL DEFAULT '',
    svg_icon TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    color TEXT NOT NULL DEFAULT '#168BFF',
    sort_order INTEGER NOT NULL DEFAULT 100,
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

  CREATE TABLE IF NOT EXISTS badge_requests (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    badge_id TEXT NOT NULL,
    request_type TEXT NOT NULL,
    amount_eur REAL NOT NULL DEFAULT 0,
    recipient_username TEXT NOT NULL DEFAULT '',
    gift_product TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    stripe_session_id TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'rejected')),
    reviewed_by TEXT NOT NULL DEFAULT '',
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (badge_id) REFERENCES badges(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS custom_domain_requests (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by TEXT NOT NULL DEFAULT '',
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_custom_domain_requests_status ON custom_domain_requests(status, created_at DESC);

  CREATE TABLE IF NOT EXISTS custom_domain_assignments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    custom_url TEXT NOT NULL UNIQUE,
    assigned_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_custom_domain_assignments_url ON custom_domain_assignments(custom_url);

  CREATE TABLE IF NOT EXISTS stripe_webhook_events (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    checkout_session_id TEXT NOT NULL DEFAULT '',
    payment_intent_id TEXT NOT NULL DEFAULT '',
    user_id TEXT NOT NULL DEFAULT '',
    product TEXT NOT NULL DEFAULT '',
    payment_status TEXT NOT NULL DEFAULT '',
    fulfillment_status TEXT NOT NULL DEFAULT 'processed',
    amount_total INTEGER NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS stripe_fulfillments (
    checkout_session_id TEXT PRIMARY KEY,
    payment_intent_id TEXT NOT NULL DEFAULT '',
    user_id TEXT NOT NULL,
    product TEXT NOT NULL,
    amount_total INTEGER NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'fulfilled',
    awarded_badges_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS christmas_tree_ornaments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#F87171',
    event_day TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(user_id, event_day)
  );
  CREATE INDEX IF NOT EXISTS idx_christmas_tree_created ON christmas_tree_ornaments(created_at DESC);

  CREATE TABLE IF NOT EXISTS token_wallets (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS token_transactions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('purchase', 'clan_create', 'admin_adjustment', 'refund')),
    reference_id TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_token_transactions_user ON token_transactions(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS avatar_decoration_catalog (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    price_tokens INTEGER NOT NULL CHECK (price_tokens >= 1),
    active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    source_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_avatar_decoration_catalog_active ON avatar_decoration_catalog(active, sort_order, name);
  CREATE TABLE IF NOT EXISTS user_avatar_decorations (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    decoration_id TEXT NOT NULL REFERENCES avatar_decoration_catalog(id) ON DELETE RESTRICT,
    purchased_at TEXT NOT NULL,
    PRIMARY KEY (user_id, decoration_id)
  );
  CREATE INDEX IF NOT EXISTS idx_user_avatar_decorations_user ON user_avatar_decorations(user_id, purchased_at DESC);

  CREATE TABLE IF NOT EXISTS clans (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    tag TEXT NOT NULL UNIQUE COLLATE NOCASE,
    description TEXT NOT NULL DEFAULT '',
    icon_url TEXT NOT NULL DEFAULT '',
    banner_url TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '#7DD3FC',
    owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS clan_members (
    clan_id TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'co_leader', 'officer', 'member')),
    joined_at TEXT NOT NULL,
    PRIMARY KEY (clan_id, user_id),
    UNIQUE(user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_clan_members_user ON clan_members(user_id);
  CREATE TABLE IF NOT EXISTS clan_applications (
    id TEXT PRIMARY KEY,
    clan_id TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
    reviewed_by TEXT NOT NULL DEFAULT '',
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(clan_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_clan_applications_clan_status ON clan_applications(clan_id, status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_clan_applications_user ON clan_applications(user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS clan_role_permissions (
    clan_id TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    rank INTEGER NOT NULL CHECK (rank IN (5, 3)),
    permissions_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (clan_id, rank)
  );

  CREATE TABLE IF NOT EXISTS shop_products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'general',
    reward_type TEXT NOT NULL CHECK (reward_type IN ('premium', 'tokens', 'image-host', 'badge', 'custom', 'manual')),
    reward_config_json TEXT NOT NULL DEFAULT '{}',
    stripe_enabled INTEGER NOT NULL DEFAULT 0,
    stripe_price_cents INTEGER NOT NULL DEFAULT 0,
    token_enabled INTEGER NOT NULL DEFAULT 0,
    token_price INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_shop_products_active ON shop_products(active, created_at DESC);

  CREATE TABLE IF NOT EXISTS shop_orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id TEXT REFERENCES shop_products(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    reward_type TEXT NOT NULL,
    reward_config_json TEXT NOT NULL DEFAULT '{}',
    payment_method TEXT NOT NULL CHECK (payment_method IN ('stripe', 'tokens')),
    amount_paid INTEGER NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'eur',
    stripe_session_id TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'pending_delivery', 'completed', 'failed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_shop_orders_user ON shop_orders(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_shop_orders_status ON shop_orders(status, created_at DESC);

  CREATE TABLE IF NOT EXISTS site_contents (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('announcement', 'banner', 'notification')),
    title TEXT NOT NULL,
    message TEXT NOT NULL DEFAULT '',
    link_label TEXT NOT NULL DEFAULT '',
    link_url TEXT NOT NULL DEFAULT '',
    tone TEXT NOT NULL DEFAULT 'accent' CHECK (tone IN ('info', 'accent', 'warning', 'success')),
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS giveaway_winners (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    duration_days INTEGER,
    notes TEXT NOT NULL DEFAULT '',
    awarded_by TEXT NOT NULL,
    awarded_by_username TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    actor_user_id TEXT NOT NULL,
    actor_username TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    target_user_id TEXT NOT NULL DEFAULT '',
    target_username TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_settings (
    id TEXT PRIMARY KEY,
    registrations_enabled INTEGER NOT NULL DEFAULT 1,
    giveaways_enabled INTEGER NOT NULL DEFAULT 1,
    site_banners_enabled INTEGER NOT NULL DEFAULT 1,
    staff_moderation_enabled INTEGER NOT NULL DEFAULT 1,
    maintenance_mode INTEGER NOT NULL DEFAULT 0,
    maintenance_message TEXT NOT NULL DEFAULT 'Vexra is currently undergoing scheduled maintenance.',
    updated_by TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS profile_comments (
    id TEXT PRIMARY KEY, profile_user_id TEXT NOT NULL, author_user_id TEXT NOT NULL,
    body TEXT NOT NULL, created_at TEXT NOT NULL,
    FOREIGN KEY(profile_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(author_user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS profile_likes (
    profile_user_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL,
    PRIMARY KEY(profile_user_id, user_id),
    FOREIGN KEY(profile_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS profile_dislikes (
    profile_user_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL,
    PRIMARY KEY(profile_user_id, user_id),
    FOREIGN KEY(profile_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS user_blocks (
    blocker_user_id TEXT NOT NULL, blocked_user_id TEXT NOT NULL, created_at TEXT NOT NULL,
    PRIMARY KEY(blocker_user_id, blocked_user_id),
    CHECK(blocker_user_id != blocked_user_id),
    FOREIGN KEY(blocker_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(blocked_user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS friendships (
    id TEXT PRIMARY KEY,
    requester_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    CHECK (requester_user_id != addressee_user_id)
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_friendships_pair ON friendships(
    CASE WHEN requester_user_id < addressee_user_id THEN requester_user_id ELSE addressee_user_id END,
    CASE WHEN requester_user_id < addressee_user_id THEN addressee_user_id ELSE requester_user_id END
  );
  CREATE INDEX IF NOT EXISTS idx_friendships_addressee_status ON friendships(addressee_user_id, status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_friendships_requester_status ON friendships(requester_user_id, status, created_at DESC);
  CREATE TABLE IF NOT EXISTS profile_showcase (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '', snapshot_json TEXT NOT NULL,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_profile_comments_profile ON profile_comments(profile_user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_profile_showcase_user ON profile_showcase(user_id, created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_email_tokens_user_id ON email_tokens(user_id);
  CREATE INDEX IF NOT EXISTS idx_social_links_user_id ON social_links(user_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_custom_buttons_user_id ON custom_buttons(user_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_analytics_user_created ON analytics_events(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_uploaded_files_user ON uploaded_files(user_id, category);
  CREATE INDEX IF NOT EXISTS idx_badges_category ON badges(category);
  CREATE INDEX IF NOT EXISTS idx_user_badges_user ON user_badges(user_id, awarded_at);
  CREATE INDEX IF NOT EXISTS idx_user_badges_badge ON user_badges(badge_id);
  CREATE INDEX IF NOT EXISTS idx_badge_requests_user ON badge_requests(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_badge_requests_status ON badge_requests(status, created_at);
  CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_session ON stripe_webhook_events(checkout_session_id);
  CREATE INDEX IF NOT EXISTS idx_stripe_fulfillments_user ON stripe_fulfillments(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_site_contents_kind_active ON site_contents(kind, is_active, created_at);
  CREATE INDEX IF NOT EXISTS idx_giveaway_winners_created ON giveaway_winners(created_at);
  CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
`;

const OFFICIAL_BADGES_SEED = [
  {
    id: 'owner',
    name: 'VEXRA Owner',
    description: 'The official founder and owner of VEXRA.',
    requirement: 'Reserved exclusively for the account configured as OWNER_USER_ID.',
    action_label: '',
    action_url: '',
    award_rule: 'manual',
    award_text: 'Automatically assigned to the configured VEXRA Owner account.',
    category: 'staff',
    color: '#D8B46A',
    sort_order: 0,
    svg_icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><path d="M12 2.2 14.8 5l4 .6.6 4L22.2 12l-2.8 2.8-.6 4-4 .6-2.8 2.8-2.8-2.8-4-.6-.6-4L1.8 12l2.8-2.8.6-4 4-.6L12 2.2Z" fill="#D8B46A" fill-opacity=".2" stroke="#F4D58D" stroke-width="1.25"/><path d="m12 5.3 1.8 4 4.3.5-3.2 3 .9 4.3-3.8-2.2-3.8 2.2.9-4.3-3.2-3 4.3-.5 1.8-4Z" fill="#F4D58D"/><circle cx="12" cy="12" r="1.4" fill="#FFF7DF"/></svg>',
  },
  {
    id: 'staff',
    name: 'Staff',
    description: 'Be a part of the Vexra staff team.',
    requirement: 'Be an active member of the Vexra staff team.',
    action_label: '',
    action_url: '',
    award_rule: 'staff_role',
    award_text: 'Automatically when assigned the Staff role.',
    category: 'staff',
    color: '#168BFF',
    sort_order: 1,
    svg_icon:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#168BFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
  },
  {
    id: 'helper',
    name: 'Helper',
    description: 'Be active and help users in the community.',
    requirement: 'Actively help and support members of the Vexra community.',
    action_label: 'Join Discord',
    action_url: '',
    award_rule: 'helper_eligibility',
    award_text: 'Automatically after eligibility is verified.',
    category: 'community',
    color: '#34D399',
    sort_order: 2,
    svg_icon:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="m9 12 2 2 4-4"/></svg>',
  },
  {
    id: 'premium',
    name: 'Premium',
    description: 'Purchase the Premium package.',
    requirement: 'Successfully purchase a Premium subscription.',
    action_label: 'Purchase',
    action_url: '',
    award_rule: 'premium_purchase',
    award_text: 'Automatically after payment confirmation.',
    category: 'supporter',
    color: '#FBBF24',
    sort_order: 3,
    svg_icon:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#FBBF24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/></svg>',
  },
  {
    id: 'verified',
    name: 'Verified',
    description: 'Purchase or be a recognized content creator.',
    requirement: 'Be approved as a recognized content creator or meet the configured verification requirements.',
    action_label: 'Unlock',
    action_url: '',
    award_rule: 'verified_approval',
    award_text: 'Automatically after verification approval.',
    category: 'verified',
    color: '#38BDF8',
    sort_order: 4,
    svg_icon:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#38BDF8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/></svg>',
  },
  {
    id: 'donor',
    name: 'Donor',
    description: 'Donate at least €10 to Vexra.',
    requirement: 'Make confirmed donations totaling at least €10.',
    action_label: 'Donate',
    action_url: '',
    award_rule: 'donor_threshold',
    award_text: 'Automatically after donation confirmation.',
    category: 'supporter',
    color: '#FB7185',
    sort_order: 5,
    svg_icon:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#FB7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>',
  },
  {
    id: 'gifter',
    name: 'Gifter',
    description: 'Gift a Vexra product to another user.',
    requirement: 'Successfully purchase and send a gift to another user.',
    action_label: 'Gift',
    action_url: '',
    award_rule: 'gift_confirmation',
    award_text: 'Automatically after gift confirmation.',
    category: 'community',
    color: '#A78BFA',
    sort_order: 6,
    svg_icon:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#A78BFA" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/></svg>',
  },
  {
    id: 'christmas-spirit',
    name: 'Christmas Spirit',
    description: 'Decorated the VEXRA community Christmas tree for the first time.',
    requirement: 'Add your first ornament to the community Christmas tree.',
    action_label: '',
    action_url: '',
    award_rule: 'manual',
    award_text: 'Automatically awarded after your first Christmas tree ornament.',
    category: 'event',
    color: '#34D399',
    sort_order: 9,
    svg_icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 2.5 5h-5L12 2Z"/><path d="m12 6 7 7h-5l4 5H6l4-5H5l7-7Z"/><path d="M12 18v4"/><circle cx="8" cy="12" r="1" fill="#FBBF24"/><circle cx="15" cy="15" r="1" fill="#F87171"/></svg>',
  },
  {
    id: 'image-host',
    name: 'Image Host',
    description: 'Purchase the Image Host.',
    requirement: 'Successfully purchase the Image Host package.',
    action_label: 'Purchase',
    action_url: '',
    award_rule: 'image_host_purchase',
    award_text: 'Automatically after payment confirmation.',
    category: 'supporter',
    color: '#F97316',
    sort_order: 7,
    svg_icon:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#F97316" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>',
  },
];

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

    // VEXRA Community: persistent servers, memberships, text channels and messages.
    rawDb.exec(`
      CREATE TABLE IF NOT EXISTS community_servers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS community_members (
        server_id TEXT NOT NULL REFERENCES community_servers(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
        joined_at TEXT NOT NULL,
        PRIMARY KEY (server_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS community_channels (
        id TEXT PRIMARY KEY,
        server_id TEXT NOT NULL REFERENCES community_servers(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        channel_type TEXT NOT NULL DEFAULT 'text' CHECK (channel_type = 'text'),
        position INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        UNIQUE (server_id, name)
      );
      CREATE TABLE IF NOT EXISTS community_messages (
        id TEXT PRIMARY KEY,
        channel_id TEXT NOT NULL REFERENCES community_channels(id) ON DELETE CASCADE,
        author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS community_invites (
        id TEXT PRIMARY KEY,
        server_id TEXT NOT NULL REFERENCES community_servers(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        max_uses INTEGER NOT NULL DEFAULT 100,
        uses_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_community_invites_server ON community_invites(server_id);
      CREATE TABLE IF NOT EXISTS dm_conversations (
        id TEXT PRIMARY KEY,
        participant_a_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        participant_b_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (participant_a_id < participant_b_id),
        UNIQUE (participant_a_id, participant_b_id)
      );
      CREATE TABLE IF NOT EXISTS dm_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES dm_conversations(id) ON DELETE CASCADE,
        author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS community_reactions (
        id TEXT PRIMARY KEY,
        message_id TEXT NOT NULL REFERENCES community_messages(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        emoji TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(message_id, user_id, emoji)
      );
      CREATE INDEX IF NOT EXISTS idx_community_reactions_message ON community_reactions(message_id);
      CREATE INDEX IF NOT EXISTS idx_dm_messages_conversation ON dm_messages(conversation_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_dm_conversations_a ON dm_conversations(participant_a_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_dm_conversations_b ON dm_conversations(participant_b_id, updated_at DESC);


      CREATE INDEX IF NOT EXISTS idx_community_members_user ON community_members(user_id);
      CREATE INDEX IF NOT EXISTS idx_community_channels_server ON community_channels(server_id, position);
      CREATE INDEX IF NOT EXISTS idx_community_messages_channel ON community_messages(channel_id, created_at);
    `);

    // Seed the manually awarded OG community badge without overwriting existing badge data.
    rawDb.exec(`
      INSERT OR IGNORE INTO badges
        (id, name, description, requirement, action_label, action_url, award_rule, award_text, svg_icon, category, color, sort_order, created_at, updated_at)
      VALUES
        (
          'og',
          'OG',
          'An original VEXRA member recognized by the owner.',
          'Manually awarded by the VEXRA owner.',
          '',
          '',
          'manual',
          'Exclusively awarded manually by the VEXRA owner.',
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><path d="M12 2.5 14.7 5l3.7.5.5 3.7 2.6 2.8-2.6 2.8-.5 3.7-3.7.5-2.7 2.5-2.7-2.5-3.7-.5-.5-3.7L2.5 12l2.6-2.8.5-3.7L9.3 5 12 2.5Z" fill="#D6A84F" fill-opacity=".18" stroke="#E8C36A" stroke-width="1.4"/><path d="m12 6.7 1.55 3.15 3.48.5-2.52 2.45.6 3.46L12 14.63l-3.11 1.63.59-3.46-2.51-2.45 3.47-.5L12 6.7Z" fill="#E8C36A"/></svg>',
          'achievement',
          '#E8C36A',
          5,
          CURRENT_TIMESTAMP,
          CURRENT_TIMESTAMP
        );
    `);

    // Seasonal Snow badge: available to accounts registered from 14–28 December 2026 (UTC).
    rawDb.exec(`
      INSERT OR IGNORE INTO badges
        (id, name, description, requirement, action_label, action_url, award_rule, award_text, svg_icon, category, color, sort_order, created_at, updated_at)
      VALUES
        ('snow', 'Snow',
         'A seasonal winter badge for members who joined VEXRA between December 14 and December 28, 2026.',
         'Create a VEXRA account between December 14 and December 28, 2026 (inclusive).',
         '', '', 'manual',
         'Automatically awarded to accounts created during the winter event.',
         '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#7DD3FC" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M4 7l16 10M4 17 20 7M8.5 3.8 12 6l3.5-2.2M8.5 20.2 12 18l3.5 2.2M3.8 8.5 6 12l-2.2 3.5M20.2 8.5 18 12l2.2 3.5"/></svg>',
         'event', '#7DD3FC', 8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    `);
    if (rawDb.getRowsModified() > 0) needsInitialPersist = true;

    // Idempotent column migrations for existing vexra.db databases
    const ensureColumns = (table: string, cols: Array<[string, string]>) => {
      const info = rawDb!.exec(`PRAGMA table_info(${table});`);
      const existing = new Set(
        (info[0]?.values || []).map((row) => String(row[1] || '').toLowerCase())
      );
      for (const [colName, ddl] of cols) {
        if (!existing.has(colName.toLowerCase())) {
          rawDb!.exec(`ALTER TABLE ${table} ADD COLUMN ${colName} ${ddl};`);
          needsInitialPersist = true;
        }
      }
    };

    ensureColumns('sessions', [['last_seen_at', "TEXT NOT NULL DEFAULT ''"]]);
    ensureColumns('avatar_decoration_catalog', [
      ['collection_name', "TEXT NOT NULL DEFAULT 'Other'"],
      ['collection_description', "TEXT NOT NULL DEFAULT ''"],
      ['collection_badge', "TEXT NOT NULL DEFAULT ''"],
      ['collection_background', "TEXT NOT NULL DEFAULT ''"],
    ]);
    ensureColumns('profiles', [
      ['custom_css', "TEXT NOT NULL DEFAULT ''"],
      ['avatar_decoration_url', "TEXT NOT NULL DEFAULT ''"],
    ]);
    ensureColumns('admin_settings', [['navigation_json', "TEXT NOT NULL DEFAULT ''"]]);

    // Add all user columns before any migration query references them.
    ensureColumns('users', [
      ['account_number', 'INTEGER'],
      ['is_admin', 'INTEGER NOT NULL DEFAULT 0'],
      ['role', "TEXT NOT NULL DEFAULT 'user'"],
      ['account_status', "TEXT NOT NULL DEFAULT 'active'"],
      ['status_reason', "TEXT NOT NULL DEFAULT ''"],
      ['staff_role', 'INTEGER NOT NULL DEFAULT 0'],
      ['helper_eligible', 'INTEGER NOT NULL DEFAULT 0'],
      ['has_premium', 'INTEGER NOT NULL DEFAULT 0'],
      ['premium_expires_at', 'TEXT'],
      ['creator_verified', 'INTEGER NOT NULL DEFAULT 0'],
      ['donated_eur', 'REAL NOT NULL DEFAULT 0'],
      ['gifted_count', 'INTEGER NOT NULL DEFAULT 0'],
      ['has_image_host', 'INTEGER NOT NULL DEFAULT 0'],
      ['discord_id', 'TEXT'],
      ['discord_username', "TEXT NOT NULL DEFAULT ''"],
    ]);

    // Preserve assigned account numbers; assign missing numbers in original account creation order.
    const missingAccountNumbers = rawDb.exec(
      'SELECT id FROM users WHERE account_number IS NULL ORDER BY created_at ASC, rowid ASC;'
    );
    const maxAccountNumber = rawDb.exec(
      'SELECT COALESCE(MAX(account_number), 0) FROM users;'
    );
    let nextAccountNumber = Number(maxAccountNumber[0]?.values?.[0]?.[0] || 0) + 1;
    const missingUsers = missingAccountNumbers[0]?.values || [];
    if (missingUsers.length) {
      const assignAccountNumber = rawDb.prepare(
        'UPDATE users SET account_number = ? WHERE id = ? AND account_number IS NULL;'
      );
      try {
        for (const [userId] of missingUsers) {
          assignAccountNumber.bind([nextAccountNumber++, userId]);
          assignAccountNumber.step();
          assignAccountNumber.reset();
        }
      } finally {
        assignAccountNumber.free();
      }
      needsInitialPersist = true;
    }
    rawDb.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_account_number ON users(account_number);');

    ensureColumns('clan_members', [['rank', 'INTEGER NOT NULL DEFAULT 2']]);
    ensureColumns('clans', [['guild_tag_icon', "TEXT NOT NULL DEFAULT ''"]]);
    rawDb.exec("UPDATE clan_members SET rank = 6 WHERE role = 'owner' AND rank = 2;");
    if (rawDb.getRowsModified() > 0) needsInitialPersist = true;
    rawDb.exec("UPDATE clan_members SET rank = 2 WHERE rank = 4;");
    if (rawDb.getRowsModified() > 0) needsInitialPersist = true;
    rawDb.exec("UPDATE clan_members SET rank = 5 WHERE role = 'co_leader' AND rank = 2;");
    if (rawDb.getRowsModified() > 0) needsInitialPersist = true;

    rawDb.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_discord_id ON users(discord_id) WHERE discord_id IS NOT NULL;');

    // Backfill legacy is_admin / staff_role users cleanly into role ('owner' | 'admin' | 'staff' | 'user')
    const ownerRes = rawDb.exec("SELECT id FROM users WHERE role = 'owner' LIMIT 1;");
    const hasOwner = Boolean(ownerRes[0]?.values?.length);
    if (!hasOwner) {
      const legacyAdmin = rawDb.exec(
        "SELECT id FROM users WHERE is_admin = 1 ORDER BY created_at ASC LIMIT 1;"
      );
      const firstAdminId = legacyAdmin[0]?.values?.[0]?.[0];
      if (typeof firstAdminId === 'string' && firstAdminId) {
        const promoStmt = rawDb.prepare("UPDATE users SET role = 'owner' WHERE id = ? AND role = 'user';");
        try {
          promoStmt.bind([firstAdminId]);
          promoStmt.step();
          if (rawDb.getRowsModified() > 0) needsInitialPersist = true;
        } finally {
          promoStmt.free();
        }
      }
    }
    rawDb.exec("UPDATE users SET role = 'admin' WHERE is_admin = 1 AND role = 'user';");
    if (rawDb.getRowsModified() > 0) needsInitialPersist = true;
    rawDb.exec("UPDATE users SET role = 'staff' WHERE staff_role = 1 AND is_admin = 0 AND role = 'user';");
    if (rawDb.getRowsModified() > 0) needsInitialPersist = true;

    ensureColumns('badges', [
      ['requirement', "TEXT NOT NULL DEFAULT ''"],
      ['action_label', "TEXT NOT NULL DEFAULT ''"],
      ['action_url', "TEXT NOT NULL DEFAULT ''"],
      ['award_rule', "TEXT NOT NULL DEFAULT 'manual'"],
      ['award_text', "TEXT NOT NULL DEFAULT ''"],
      ['sort_order', 'INTEGER NOT NULL DEFAULT 100'],
    ]);

    ensureColumns('badge_requests', [
      ['stripe_session_id', "TEXT NOT NULL DEFAULT ''"],
    ]);

    rawDb.exec(
      'CREATE INDEX IF NOT EXISTS idx_badge_requests_stripe_session ON badge_requests(stripe_session_id);'
    );

    // Clear any previously seeded fallback Discord URL so DISCORD_URL remains the single source of truth
    rawDb.exec(
      "UPDATE badges SET action_url = '' WHERE id = 'helper' AND action_url = 'https://discord.gg/vexra';"
    );

    // Seed official English-only Vexra badges if missing (preserve existing admin edits if already present)
    const now = new Date().toISOString();
    const seedStmt = rawDb.prepare(
      `INSERT OR IGNORE INTO badges
       (id, name, description, requirement, action_label, action_url, award_rule, award_text, svg_icon, category, color, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (const b of OFFICIAL_BADGES_SEED) {
        seedStmt.bind([
          b.id,
          b.name,
          b.description,
          b.requirement,
          b.action_label,
          b.action_url,
          b.award_rule,
          b.award_text,
          b.svg_icon,
          b.category,
          b.color,
          b.sort_order,
          now,
          now,
        ]);
        seedStmt.step();
        seedStmt.reset();
        if (rawDb.getRowsModified() > 0) {
          needsInitialPersist = true;
        }
      }
    } finally {
      seedStmt.free();
    }

    // The configured Owner receives the exclusive Owner badge; no role or email can substitute for it.
    if (config.ownerUserId) {
      const ownerUser = rawDb.prepare("SELECT id FROM users WHERE id = ? AND account_status = 'active'");
      try {
        ownerUser.bind([config.ownerUserId]);
        if (ownerUser.step()) {
          const awardOwner = rawDb.prepare(
            "INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, awarded_by, awarded_at) VALUES (?, ?, 'owner', 'system', ?)"
          );
          try {
            awardOwner.bind([crypto.randomUUID(), config.ownerUserId, now]);
            awardOwner.step();
            if (rawDb.getRowsModified() > 0) needsInitialPersist = true;
          } finally {
            awardOwner.free();
          }
        }
      } finally {
        ownerUser.free();
      }
    }

    // Seed default global admin settings if missing
    const settingsStmt = rawDb.prepare(
      `INSERT OR IGNORE INTO admin_settings
       (id, registrations_enabled, giveaways_enabled, site_banners_enabled, staff_moderation_enabled, maintenance_mode, maintenance_message, updated_by, updated_at)
       VALUES ('global', 1, 1, 1, 1, 0, 'Vexra is currently undergoing scheduled maintenance.', '', ?)`
    );
    try {
      settingsStmt.bind([now]);
      settingsStmt.step();
      if (rawDb.getRowsModified() > 0) {
        needsInitialPersist = true;
      }
    } finally {
      settingsStmt.free();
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

export type UserRole = 'owner' | 'admin' | 'staff' | 'user';
export type AccountStatus = 'active' | 'suspended';

export interface UserRow {
  id: string;
  account_number?: number;
  username: string;
  email: string;
  password_hash: string;
  email_verified: number;
  is_admin?: number;
  role?: UserRole;
  account_status?: AccountStatus;
  status_reason?: string;
  staff_role?: number;
  helper_eligible?: number;
  has_premium?: number;
  premium_expires_at?: string | null;
  creator_verified?: number;
  donated_eur?: number;
  gifted_count?: number;
  has_image_host?: number;
  created_at: string;
  updated_at: string;
}

export interface SiteContentRow {
  id: string;
  kind: 'announcement' | 'banner' | 'notification';
  title: string;
  message: string;
  link_label: string;
  link_url: string;
  tone: 'info' | 'accent' | 'warning' | 'success';
  is_active: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface GiveawayWinnerRow {
  id: string;
  title: string;
  user_id: string;
  username: string;
  duration_days: number | null;
  notes: string;
  awarded_by: string;
  awarded_by_username: string;
  created_at: string;
}

export interface AuditLogRow {
  id: string;
  action: string;
  actor_user_id: string;
  actor_username: string;
  actor_role: string;
  target_user_id: string;
  target_username: string;
  reason: string;
  metadata_json: string;
  created_at: string;
}

export interface AdminSettingsRow {
  id: string;
  registrations_enabled: number;
  giveaways_enabled: number;
  site_banners_enabled: number;
  staff_moderation_enabled: number;
  maintenance_mode: number;
  maintenance_message: string;
  updated_by: string;
  updated_at: string;
}

export interface BadgeRow {
  id: string;
  name: string;
  description: string;
  requirement: string;
  action_label: string;
  action_url: string;
  award_rule: string;
  award_text: string;
  svg_icon: string;
  category: string;
  color: string;
  sort_order: number;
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

export interface BadgeRequestRow {
  id: string;
  user_id: string;
  badge_id: string;
  request_type: string;
  amount_eur: number;
  recipient_username: string;
  gift_product: string;
  notes: string;
  stripe_session_id: string;
  status: 'pending' | 'confirmed' | 'rejected';
  reviewed_by: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StripeWebhookEventRow {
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
}

export interface StripeFulfillmentRow {
  checkout_session_id: string;
  payment_intent_id: string;
  user_id: string;
  product: string;
  amount_total: number;
  currency: string;
  status: string;
  awarded_badges_json: string;
  created_at: string;
}

export interface ProfileRow {
  user_id: string;
  display_name: string;
  bio: string;
  avatar_url: string;
  avatar_decoration_url: string;
  background_url: string;
  background_type: 'image' | 'video' | 'none';
  custom_css: string;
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
