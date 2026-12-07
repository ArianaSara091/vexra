var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// backend/app.ts
var import_crypto4 = __toESM(require("crypto"), 1);
var import_fs3 = __toESM(require("fs"), 1);
var import_express = __toESM(require("express"), 1);
var import_cors = __toESM(require("cors"), 1);
var import_express_rate_limit = __toESM(require("express-rate-limit"), 1);
var import_multer2 = __toESM(require("multer"), 1);
var import_path4 = __toESM(require("path"), 1);
var import_stripe = __toESM(require("stripe"), 1);
var import_genai = require("@google/genai");

// backend/config.ts
var import_crypto = __toESM(require("crypto"), 1);
var import_path = __toESM(require("path"), 1);
var import_dotenv = __toESM(require("dotenv"), 1);
import_dotenv.default.config();
var fallbackJwtSecret = import_crypto.default.randomBytes(32).toString("hex");
function cleanEnv(val) {
  const trimmed = (val || "").trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}
function getSmtpConfig() {
  const host = cleanEnv(process.env.SMTP_HOST) || "smtp-relay.brevo.com";
  const rawPort = Number(cleanEnv(process.env.SMTP_PORT) || 587);
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 587;
  const rawSecure = cleanEnv(process.env.SMTP_SECURE).toLowerCase();
  const secure = port === 587 ? false : rawSecure ? rawSecure === "true" || rawSecure === "1" : port === 465;
  const user = cleanEnv(process.env.SMTP_USER);
  const pass = (process.env.SMTP_PASS || "").trim();
  const from = cleanEnv(process.env.SMTP_FROM) || "noreply@vexra.wtf";
  return {
    host,
    port,
    secure,
    requireTls: !secure,
    user,
    pass,
    from
  };
}
var REQUIRED_ENV_VARS = [
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_PRICE_PREMIUM",
  "STRIPE_PRICE_IMAGE_HOST",
  "DISCORD_URL",
  "FRONTEND_URL",
  "JWT_SECRET",
  "DB_PATH",
  "UPLOAD_DIR"
];
function validateEnvironment() {
  const missing = [];
  for (const key of REQUIRED_ENV_VARS) {
    const val = cleanEnv(process.env[key]);
    if (!val) {
      missing.push(key);
    }
  }
  return {
    valid: missing.length === 0,
    missing
  };
}
function sanitizeDiscordUrl(raw) {
  const cleaned = cleanEnv(raw);
  if (!cleaned) return "";
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}
var config = {
  port: Number(process.env.PORT || 3e3),
  backendPort: Number(process.env.PORT || 8080),
  nodeEnv: process.env.NODE_ENV || "development",
  appUrl: (cleanEnv(process.env.APP_URL) || cleanEnv(process.env.FRONTEND_URL) || "http://localhost:3000").replace(
    /\/+$/,
    ""
  ),
  frontendUrl: cleanEnv(process.env.FRONTEND_URL).replace(/\/+$/, ""),
  dbPath: import_path.default.resolve(process.cwd(), cleanEnv(process.env.DB_PATH) || "./data/vexra.db"),
  uploadDir: import_path.default.resolve(process.cwd(), cleanEnv(process.env.UPLOAD_DIR) || "./uploads"),
  jwtSecret: cleanEnv(process.env.JWT_SECRET).length >= 16 ? cleanEnv(process.env.JWT_SECRET) : fallbackJwtSecret,
  get smtp() {
    return getSmtpConfig();
  },
  adminEmails: (process.env.ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
  discordUrl: sanitizeDiscordUrl(process.env.DISCORD_URL),
  geminiApiKey: cleanEnv(process.env.GEMINI_API_KEY),
  paymentWebhookSecret: cleanEnv(process.env.PAYMENT_WEBHOOK_SECRET),
  stripeSecretKey: cleanEnv(process.env.STRIPE_SECRET_KEY),
  stripeWebhookSecret: cleanEnv(process.env.STRIPE_WEBHOOK_SECRET),
  stripePricePremium: cleanEnv(process.env.STRIPE_PRICE_PREMIUM),
  stripePriceImageHost: cleanEnv(process.env.STRIPE_PRICE_IMAGE_HOST),
  allowedOrigins: Array.from(
    new Set(
      [
        cleanEnv(process.env.APP_URL),
        cleanEnv(process.env.FRONTEND_URL),
        "https://vexra.wtf",
        "https://www.vexra.wtf",
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:3000"
      ].filter((v) => Boolean(v)).map((v) => v.replace(/\/+$/, ""))
    )
  )
};

// backend/db.ts
var import_fs = __toESM(require("fs"), 1);
var import_path2 = __toESM(require("path"), 1);
var import_sql = __toESM(require("sql.js"), 1);
var rawDb = null;
var initPromise = null;
var txDepth = 0;
function ensureDb() {
  if (!rawDb) {
    throw new Error("Database is not initialized. Ensure initDatabase() completes before handling requests.");
  }
  return rawDb;
}
function normalizeParams(args) {
  const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
  return flat.map((val) => {
    if (val === void 0 || val === null) return null;
    if (typeof val === "boolean") return val ? 1 : 0;
    if (typeof val === "number" || typeof val === "string" || val instanceof Uint8Array) {
      return val;
    }
    return String(val);
  });
}
function persistToDisk() {
  const instance = ensureDb();
  const dir = import_path2.default.dirname(config.dbPath);
  import_fs.default.mkdirSync(dir, { recursive: true });
  const data = Buffer.from(instance.export());
  const tmpPath = `${config.dbPath}.${process.pid}.tmp`;
  import_fs.default.writeFileSync(tmpPath, data);
  import_fs.default.renameSync(tmpPath, config.dbPath);
}
var PreparedStatement = class {
  constructor(sql) {
    this.sql = sql;
  }
  get(...params) {
    const instance = ensureDb();
    const stmt = instance.prepare(this.sql);
    try {
      const bound = normalizeParams(params);
      if (bound.length > 0) {
        stmt.bind(bound);
      }
      if (!stmt.step()) {
        return void 0;
      }
      return stmt.getAsObject();
    } finally {
      stmt.free();
    }
  }
  all(...params) {
    const instance = ensureDb();
    const stmt = instance.prepare(this.sql);
    try {
      const bound = normalizeParams(params);
      if (bound.length > 0) {
        stmt.bind(bound);
      }
      const rows = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      return rows;
    } finally {
      stmt.free();
    }
  }
  run(...params) {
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
    const rowIdStmt = instance.prepare("SELECT last_insert_rowid() AS id");
    try {
      if (rowIdStmt.step()) {
        const res = rowIdStmt.getAsObject();
        lastInsertRowid = typeof res.id === "number" ? res.id : Number(res.id || 0);
      }
    } finally {
      rowIdStmt.free();
    }
    if (txDepth === 0) {
      persistToDisk();
    }
    return { changes, lastInsertRowid };
  }
};
var db = {
  prepare(sql) {
    return new PreparedStatement(sql);
  },
  exec(sql) {
    const instance = ensureDb();
    instance.exec(sql);
    if (txDepth === 0 && /\b(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|REPLACE|VACUUM)\b/i.test(sql)) {
      persistToDisk();
    }
  },
  pragma(pragmaStatement) {
    const instance = ensureDb();
    const normalized = pragmaStatement.trim();
    if (/^journal_mode\s*=/i.test(normalized)) {
      return "memory";
    }
    const results = instance.exec(`PRAGMA ${normalized};`);
    if (!results.length || !results[0].values.length) {
      return void 0;
    }
    return results[0].values[0][0];
  },
  transaction(fn) {
    return (...args) => {
      const instance = ensureDb();
      const depth = txDepth;
      const savepointName = `sp_${depth}`;
      if (depth === 0) {
        instance.exec("BEGIN IMMEDIATE;");
      } else {
        instance.exec(`SAVEPOINT ${savepointName};`);
      }
      txDepth = depth + 1;
      try {
        const result = fn(...args);
        if (depth === 0) {
          instance.exec("COMMIT;");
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
            instance.exec("ROLLBACK;");
          } else {
            instance.exec(`ROLLBACK TO SAVEPOINT ${savepointName};`);
            instance.exec(`RELEASE SAVEPOINT ${savepointName};`);
          }
        } catch {
        }
        txDepth = depth;
        throw err;
      }
    };
  },
  close() {
    if (rawDb) {
      try {
        persistToDisk();
      } catch {
      }
      rawDb.close();
      rawDb = null;
      initPromise = null;
      txDepth = 0;
    }
  }
};
var SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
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
var OFFICIAL_BADGES_SEED = [
  {
    id: "staff",
    name: "Staff",
    description: "Be a part of the Vexra staff team.",
    requirement: "Be an active member of the Vexra staff team.",
    action_label: "",
    action_url: "",
    award_rule: "staff_role",
    award_text: "Automatically when assigned the Staff role.",
    category: "staff",
    color: "#168BFF",
    sort_order: 1,
    svg_icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#168BFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>'
  },
  {
    id: "helper",
    name: "Helper",
    description: "Be active and help users in the community.",
    requirement: "Actively help and support members of the Vexra community.",
    action_label: "Join Discord",
    action_url: "",
    award_rule: "helper_eligibility",
    award_text: "Automatically after eligibility is verified.",
    category: "community",
    color: "#34D399",
    sort_order: 2,
    svg_icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="m9 12 2 2 4-4"/></svg>'
  },
  {
    id: "premium",
    name: "Premium",
    description: "Purchase the Premium package.",
    requirement: "Successfully purchase a Premium subscription.",
    action_label: "Purchase",
    action_url: "",
    award_rule: "premium_purchase",
    award_text: "Automatically after payment confirmation.",
    category: "supporter",
    color: "#FBBF24",
    sort_order: 3,
    svg_icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#FBBF24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/></svg>'
  },
  {
    id: "verified",
    name: "Verified",
    description: "Purchase or be a recognized content creator.",
    requirement: "Be approved as a recognized content creator or meet the configured verification requirements.",
    action_label: "Unlock",
    action_url: "",
    award_rule: "verified_approval",
    award_text: "Automatically after verification approval.",
    category: "verified",
    color: "#38BDF8",
    sort_order: 4,
    svg_icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#38BDF8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/></svg>'
  },
  {
    id: "donor",
    name: "Donor",
    description: "Donate at least \u20AC10 to Vexra.",
    requirement: "Make confirmed donations totaling at least \u20AC10.",
    action_label: "Donate",
    action_url: "",
    award_rule: "donor_threshold",
    award_text: "Automatically after donation confirmation.",
    category: "supporter",
    color: "#FB7185",
    sort_order: 5,
    svg_icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#FB7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>'
  },
  {
    id: "gifter",
    name: "Gifter",
    description: "Gift a Vexra product to another user.",
    requirement: "Successfully purchase and send a gift to another user.",
    action_label: "Gift",
    action_url: "",
    award_rule: "gift_confirmation",
    award_text: "Automatically after gift confirmation.",
    category: "community",
    color: "#A78BFA",
    sort_order: 6,
    svg_icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#A78BFA" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/></svg>'
  },
  {
    id: "image-host",
    name: "Image Host",
    description: "Purchase the Image Host.",
    requirement: "Successfully purchase the Image Host package.",
    action_label: "Purchase",
    action_url: "",
    award_rule: "image_host_purchase",
    award_text: "Automatically after payment confirmation.",
    category: "supporter",
    color: "#F97316",
    sort_order: 7,
    svg_icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#F97316" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>'
  }
];
function initDatabase() {
  if (rawDb) return Promise.resolve();
  if (initPromise) return initPromise;
  initPromise = (async () => {
    import_fs.default.mkdirSync(import_path2.default.dirname(config.dbPath), { recursive: true });
    const SQL = await (0, import_sql.default)();
    let existingBytes;
    let needsInitialPersist = false;
    if (import_fs.default.existsSync(config.dbPath)) {
      const stat = import_fs.default.statSync(config.dbPath);
      if (stat.size > 0) {
        const walPath = `${config.dbPath}-wal`;
        if (import_fs.default.existsSync(walPath) && import_fs.default.statSync(walPath).size > 0) {
          console.warn(
            `[db] Detected non-empty WAL file at ${walPath}. Creating pre-migration backup and continuing cleanly; checkpoint WAL if transferring from an open WAL database.`
          );
          const backupPath = `${config.dbPath}.pre-migration.bak`;
          if (!import_fs.default.existsSync(backupPath)) {
            import_fs.default.copyFileSync(config.dbPath, backupPath);
          }
        }
        existingBytes = import_fs.default.readFileSync(config.dbPath);
      } else {
        needsInitialPersist = true;
      }
    } else {
      needsInitialPersist = true;
    }
    rawDb = existingBytes ? new SQL.Database(existingBytes) : new SQL.Database();
    rawDb.exec("PRAGMA foreign_keys = ON;");
    rawDb.exec("PRAGMA journal_mode = DELETE;");
    rawDb.exec(SCHEMA_SQL);
    const ensureColumns = (table, cols) => {
      const info = rawDb.exec(`PRAGMA table_info(${table});`);
      const existing = new Set(
        (info[0]?.values || []).map((row) => String(row[1] || "").toLowerCase())
      );
      for (const [colName, ddl] of cols) {
        if (!existing.has(colName.toLowerCase())) {
          rawDb.exec(`ALTER TABLE ${table} ADD COLUMN ${colName} ${ddl};`);
          needsInitialPersist = true;
        }
      }
    };
    ensureColumns("users", [
      ["is_admin", "INTEGER NOT NULL DEFAULT 0"],
      ["role", "TEXT NOT NULL DEFAULT 'user'"],
      ["account_status", "TEXT NOT NULL DEFAULT 'active'"],
      ["status_reason", "TEXT NOT NULL DEFAULT ''"],
      ["staff_role", "INTEGER NOT NULL DEFAULT 0"],
      ["helper_eligible", "INTEGER NOT NULL DEFAULT 0"],
      ["has_premium", "INTEGER NOT NULL DEFAULT 0"],
      ["premium_expires_at", "TEXT"],
      ["creator_verified", "INTEGER NOT NULL DEFAULT 0"],
      ["donated_eur", "REAL NOT NULL DEFAULT 0"],
      ["gifted_count", "INTEGER NOT NULL DEFAULT 0"],
      ["has_image_host", "INTEGER NOT NULL DEFAULT 0"]
    ]);
    const ownerRes = rawDb.exec("SELECT id FROM users WHERE role = 'owner' LIMIT 1;");
    const hasOwner = Boolean(ownerRes[0]?.values?.length);
    if (!hasOwner) {
      const legacyAdmin = rawDb.exec(
        "SELECT id FROM users WHERE is_admin = 1 ORDER BY created_at ASC LIMIT 1;"
      );
      const firstAdminId = legacyAdmin[0]?.values?.[0]?.[0];
      if (typeof firstAdminId === "string" && firstAdminId) {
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
    ensureColumns("badges", [
      ["requirement", "TEXT NOT NULL DEFAULT ''"],
      ["action_label", "TEXT NOT NULL DEFAULT ''"],
      ["action_url", "TEXT NOT NULL DEFAULT ''"],
      ["award_rule", "TEXT NOT NULL DEFAULT 'manual'"],
      ["award_text", "TEXT NOT NULL DEFAULT ''"],
      ["sort_order", "INTEGER NOT NULL DEFAULT 100"]
    ]);
    ensureColumns("badge_requests", [
      ["stripe_session_id", "TEXT NOT NULL DEFAULT ''"]
    ]);
    rawDb.exec(
      "CREATE INDEX IF NOT EXISTS idx_badge_requests_stripe_session ON badge_requests(stripe_session_id);"
    );
    rawDb.exec(
      "UPDATE badges SET action_url = '' WHERE id = 'helper' AND action_url = 'https://discord.gg/vexra';"
    );
    const now = (/* @__PURE__ */ new Date()).toISOString();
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
          now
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

// backend/mailer.ts
var import_nodemailer = __toESM(require("nodemailer"), 1);
function getMissingSmtpVars(smtp) {
  const missing = [];
  if (!smtp.host) missing.push("SMTP_HOST");
  if (!smtp.user) missing.push("SMTP_USER");
  if (!smtp.pass) missing.push("SMTP_PASS");
  return missing;
}
function getSmtpStatus() {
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
    missingVars
  };
}
function sanitizeSmtpError(err, smtp) {
  const raw = err;
  let msg = raw && typeof raw.message === "string" && raw.message.trim() ? raw.message.trim() : "SMTP connection or delivery failed.";
  if (smtp.pass) {
    msg = msg.split(smtp.pass).join("[REDACTED]");
  }
  if (smtp.user) {
    msg = msg.split(smtp.user).join("[REDACTED_USER]");
  }
  msg = msg.replace(/AUTH\s+(PLAIN|LOGIN)\s+[A-Za-z0-9+/=]+/gi, "AUTH $1 [REDACTED]");
  msg = msg.replace(/(pass(word)?|secret|token|api[-_]?key)\s*[:=]\s*\S+/gi, "$1=[REDACTED]");
  if (raw?.responseCode === 525 || /unauthorized ip/i.test(msg)) {
    msg = `${msg} (Brevo's Authorized IPs filter is blocking this server's outbound IP.)`;
  }
  if (msg.length > 260) {
    msg = `${msg.slice(0, 257)}...`;
  }
  return {
    message: msg,
    code: typeof raw?.code === "string" ? raw.code : void 0,
    responseCode: typeof raw?.responseCode === "number" ? raw.responseCode : void 0,
    command: typeof raw?.command === "string" ? raw.command : void 0
  };
}
function getTransporter() {
  const smtp = getSmtpConfig();
  const missingVars = getMissingSmtpVars(smtp);
  if (missingVars.length > 0) {
    return { transporter: null, smtp, missingVars };
  }
  const transporter = import_nodemailer.default.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    requireTLS: smtp.requireTls,
    auth: {
      user: smtp.user,
      pass: smtp.pass
    },
    tls: {
      minVersion: "TLSv1.2"
    },
    connectionTimeout: 1e4,
    greetingTimeout: 1e4,
    socketTimeout: 15e3
  });
  return { transporter, smtp, missingVars };
}
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
async function verifySmtpConnection() {
  const checkedAt = (/* @__PURE__ */ new Date()).toISOString();
  const { transporter, smtp, missingVars } = getTransporter();
  const status = {
    configured: missingVars.length === 0,
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    requireTls: smtp.requireTls,
    from: smtp.from,
    hasUser: Boolean(smtp.user),
    hasPass: Boolean(smtp.pass),
    missingVars
  };
  if (!transporter) {
    return {
      ...status,
      ok: false,
      error: `Missing SMTP environment variables in backend runtime: ${missingVars.join(", ")}.`,
      checkedAt
    };
  }
  try {
    await transporter.verify();
    return {
      ...status,
      ok: true,
      checkedAt
    };
  } catch (err) {
    const safe = sanitizeSmtpError(err, smtp);
    console.error("[mailer] SMTP verify failed:", {
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      code: safe.code,
      responseCode: safe.responseCode,
      command: safe.command,
      error: safe.message
    });
    return {
      ...status,
      ok: false,
      error: safe.message,
      code: safe.code,
      responseCode: safe.responseCode,
      command: safe.command,
      checkedAt
    };
  }
}
async function sendVerificationCodeEmail(toEmail, username, code) {
  const { transporter, smtp, missingVars } = getTransporter();
  if (!transporter) return { sent: false, configured: false, error: `Missing SMTP environment variables in backend runtime: ${missingVars.join(", ")}.` };
  try {
    const info = await transporter.sendMail({
      from: `"vexra.wtf" <${smtp.from}>`,
      replyTo: smtp.from,
      to: toEmail,
      subject: "Your vexra.wtf verification code",
      text: `Hello ${username},

Your verification code is ${code}. It expires in 10 minutes.

\u2014 vexra.wtf`,
      html: `<div style="background:#080808;color:#fff;padding:36px;font-family:Arial,sans-serif"><div style="max-width:460px;margin:auto;background:#15100f;border:1px solid #57302e;border-radius:18px;padding:30px"><b style="font-size:20px">vexra.wtf</b><h1>Verify your email address</h1><p>Hi ${escapeHtml(username)}, enter this code to finish creating your account.</p><div style="background:#090707;border:1px solid #57302e;border-radius:12px;padding:20px;text-align:center;color:#ff4169;font-size:32px;font-weight:bold;letter-spacing:12px">${code}</div><p style="color:#aaa;margin-top:22px">This code expires in 10 minutes.</p></div></div>`
    });
    if (Array.isArray(info.rejected) && info.rejected.length && (!info.accepted || !info.accepted.length)) return { sent: false, configured: true, error: "Verification email was rejected by the SMTP server." };
    return { sent: true, configured: true, messageId: info.messageId };
  } catch (err) {
    const safe = sanitizeSmtpError(err, smtp);
    console.error("[mailer] Verification code delivery failed:", safe);
    return { sent: false, configured: true, error: safe.message, code: safe.code, responseCode: safe.responseCode };
  }
}
async function sendPasswordResetEmail(toEmail, username, resetUrl) {
  const { transporter, smtp, missingVars } = getTransporter();
  if (!transporter) {
    const error = `Missing SMTP environment variables in backend runtime: ${missingVars.join(", ")}.`;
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
      subject: "Reset your vexra.wtf password",
      text: `Hello ${username},

Reset your vexra.wtf password using the link below:
${resetUrl}

This link expires in 1 hour.

\u2014 vexra.wtf`,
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
      `
    });
    if (Array.isArray(info.rejected) && info.rejected.length > 0 && (!info.accepted || info.accepted.length === 0)) {
      console.error("[mailer] Password reset email rejected by SMTP server");
      return {
        sent: false,
        configured: true,
        error: "Password reset email was rejected by the SMTP server."
      };
    }
    return { sent: true, configured: true, messageId: info.messageId };
  } catch (err) {
    const safe = sanitizeSmtpError(err, smtp);
    console.error("[mailer] Failed to send reset email:", {
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      code: safe.code,
      responseCode: safe.responseCode,
      command: safe.command,
      error: safe.message
    });
    return {
      sent: false,
      configured: true,
      error: safe.message,
      code: safe.code,
      responseCode: safe.responseCode
    };
  }
}

// backend/security.ts
var import_crypto2 = __toESM(require("crypto"), 1);
var RESERVED_USERNAMES = /* @__PURE__ */ new Set([
  "login",
  "register",
  "signup",
  "signin",
  "logout",
  "dashboard",
  "verify-email",
  "forgot-password",
  "reset-password",
  "api",
  "uploads",
  "assets",
  "src",
  "health",
  "admin",
  "settings",
  "analytics",
  "explore",
  "terms",
  "privacy",
  "vexra",
  "support",
  "help"
]);
function validateUsername(username) {
  if (typeof username !== "string") {
    return { valid: false, normalized: "", error: "Username must be a string." };
  }
  const normalized = username.trim().toLowerCase();
  if (normalized.length < 2 || normalized.length > 24) {
    return { valid: false, normalized, error: "Username must be between 2 and 24 characters." };
  }
  if (!/^[a-z0-9][a-z0-9_.-]*[a-z0-9]$/.test(normalized) && !/^[a-z0-9]{2}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Username can only use letters, numbers, underscores, hyphens, and dots."
    };
  }
  if (normalized.includes("..")) {
    return { valid: false, normalized, error: "Username cannot contain consecutive dots." };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return { valid: false, normalized, error: "This username is reserved." };
  }
  return { valid: true, normalized };
}
function validateEmail(email) {
  if (typeof email !== "string") {
    return { valid: false, normalized: "", error: "Email is required." };
  }
  const normalized = email.trim().toLowerCase();
  if (normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { valid: false, normalized, error: "Please enter a valid email address." };
  }
  return { valid: true, normalized };
}
function sanitizeUrl(raw, allowEmpty = true) {
  if (raw === void 0 || raw === null || raw === "") {
    return allowEmpty ? "" : null;
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return allowEmpty ? "" : null;
  if ((trimmed.startsWith("/uploads/") || trimmed.startsWith("/src/assets/")) && !trimmed.includes("..") && !/[\s<>"'`]/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
async function hashPassword(password) {
  const salt = import_crypto2.default.randomBytes(16).toString("hex");
  const derivedKey = await new Promise((resolve, reject) => {
    import_crypto2.default.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derivedKey.toString("hex")}`;
}
async function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedKey = await new Promise((resolve, reject) => {
    import_crypto2.default.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  if (keyBuf.length !== derivedKey.length) return false;
  return import_crypto2.default.timingSafeEqual(keyBuf, derivedKey);
}
function base64UrlEncode(input) {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function base64UrlDecode(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  return Buffer.from(padded, "base64").toString("utf8");
}
function signSessionJwt(userId, sessionId, username, ttlSeconds = 60 * 60 * 24 * 7) {
  const now = Math.floor(Date.now() / 1e3);
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = {
    sub: userId,
    sid: sessionId,
    username,
    iat: now,
    exp: now + ttlSeconds
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(
    import_crypto2.default.createHmac("sha256", config.jwtSecret).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${signature}`;
}
function verifySessionJwt(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = base64UrlEncode(
      import_crypto2.default.createHmac("sha256", config.jwtSecret).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !import_crypto2.default.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(body));
    if (!payload || !payload.sub || !payload.sid || !payload.exp) return null;
    if (payload.exp < Math.floor(Date.now() / 1e3)) return null;
    return payload;
  } catch {
    return null;
  }
}
function hashOpaqueToken(token) {
  return import_crypto2.default.createHash("sha256").update(token).digest("hex");
}
function generateOpaqueToken() {
  return import_crypto2.default.randomBytes(32).toString("hex");
}
function validateBadgeId(rawId) {
  if (typeof rawId !== "string") {
    return { valid: false, normalized: "", error: "Badge ID is required." };
  }
  const normalized = rawId.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9_-]/g, "");
  if (normalized.length < 2 || normalized.length > 48) {
    return { valid: false, normalized, error: "Badge ID must be between 2 and 48 characters (a-z, 0-9, -, _)." };
  }
  if (!/^[a-z0-9][a-z0-9_-]*[a-z0-9]$/.test(normalized) && !/^[a-z0-9]{2}$/.test(normalized)) {
    return { valid: false, normalized, error: "Badge ID must start and end with a letter or number." };
  }
  return { valid: true, normalized };
}
function validateAndSanitizeSvg(rawSvg) {
  if (typeof rawSvg !== "string") {
    return { valid: false, error: "SVG markup must be a text string." };
  }
  let cleaned = rawSvg.replace(/^\uFEFF/, "").replace(/<\?xml[\s\S]*?\?>/gi, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  if (!cleaned) {
    return { valid: false, error: "SVG file is empty." };
  }
  if (Buffer.byteLength(cleaned, "utf8") > 128 * 1024) {
    return { valid: false, error: "SVG file exceeds the 128 KB size limit." };
  }
  if (/\x00/.test(cleaned)) {
    return { valid: false, error: "SVG contains invalid binary bytes." };
  }
  const forbiddenPatterns = [
    [/<!DOCTYPE/i, "DOCTYPE declarations are not permitted in SVGs."],
    [/<!ENTITY/i, "XML entity declarations are not permitted in SVGs."],
    [/<!ELEMENT/i, "XML element declarations are not permitted in SVGs."],
    [/<script\b/i, "Script tags are not permitted in SVG icons."],
    [/<foreignObject\b/i, "foreignObject elements are not permitted in SVG icons."],
    [/<iframe\b|<object\b|<embed\b|<applet\b|<base\b|<meta\b|<link\b/i, "Embedded HTML elements are not permitted in SVG icons."],
    [/\son[a-z]+\s*=/i, "Inline event handlers (on*) are not permitted in SVG icons."],
    [/javascript:|vbscript:|data\s*:\s*text\/html/i, "Executable URI schemes are not permitted in SVG icons."],
    [/(?:xlink:)?href\s*=\s*["']\s*(?!#)/i, "External href references are not permitted in SVG icons."],
    [/url\(\s*["']?\s*(?!#)/i, "External CSS url() references are not permitted in SVG icons."],
    [/@import/i, "CSS @import rules are not permitted in SVG icons."]
  ];
  for (const [pattern, reason] of forbiddenPatterns) {
    if (pattern.test(cleaned)) {
      return { valid: false, error: reason };
    }
  }
  const startMatch = cleaned.match(/^<svg\b([^>]*)>/i);
  if (!startMatch || !/<\/svg>\s*$/i.test(cleaned)) {
    return { valid: false, error: "File must contain a valid root <svg>...</svg> element." };
  }
  if (!/\bxmlns\s*=/i.test(startMatch[1])) {
    cleaned = cleaned.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return { valid: true, svg: cleaned };
}

// backend/storage.ts
var import_crypto3 = __toESM(require("crypto"), 1);
var import_fs2 = __toESM(require("fs"), 1);
var import_path3 = __toESM(require("path"), 1);
var import_multer = __toESM(require("multer"), 1);
var CATEGORY_RULES = {
  avatar: {
    mimes: /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]),
    exts: /* @__PURE__ */ new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]),
    maxBytes: 8 * 1024 * 1024
  },
  background: {
    mimes: /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "video/mp4", "video/webm"]),
    exts: /* @__PURE__ */ new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp4", ".webm"]),
    maxBytes: 30 * 1024 * 1024
  },
  music: {
    mimes: /* @__PURE__ */ new Set(["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/ogg", "audio/mp4", "audio/aac"]),
    exts: /* @__PURE__ */ new Set([".mp3", ".wav", ".ogg", ".m4a"]),
    maxBytes: 25 * 1024 * 1024
  },
  music_cover: {
    mimes: /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]),
    exts: /* @__PURE__ */ new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]),
    maxBytes: 8 * 1024 * 1024
  },
  cursor: {
    mimes: /* @__PURE__ */ new Set(["image/png", "image/webp", "image/gif", "image/x-icon", "application/octet-stream"]),
    exts: /* @__PURE__ */ new Set([".png", ".webp", ".gif", ".cur"]),
    maxBytes: 2 * 1024 * 1024
  }
};
import_fs2.default.mkdirSync(config.uploadDir, { recursive: true });
function isValidCategory(value) {
  return value in CATEGORY_RULES;
}
function resolveSafeUploadPath(relativeFilename) {
  const baseDir = import_path3.default.resolve(config.uploadDir);
  const resolved = import_path3.default.resolve(baseDir, relativeFilename);
  if (!resolved.startsWith(baseDir + import_path3.default.sep)) {
    return null;
  }
  return resolved;
}
function deleteUploadedFileByUrl(url) {
  if (!url || !url.startsWith("/uploads/")) return;
  const rel = url.slice("/uploads/".length);
  const safePath = resolveSafeUploadPath(rel);
  if (safePath && import_fs2.default.existsSync(safePath)) {
    try {
      import_fs2.default.unlinkSync(safePath);
    } catch {
    }
  }
}
function createUploadMiddleware(category) {
  const rules = CATEGORY_RULES[category];
  const storage = import_multer.default.diskStorage({
    destination: (_req, _file, cb) => {
      const catDir = import_path3.default.resolve(config.uploadDir, category);
      import_fs2.default.mkdirSync(catDir, { recursive: true });
      cb(null, catDir);
    },
    filename: (_req, file, cb) => {
      const ext = import_path3.default.extname(file.originalname).toLowerCase();
      const safeExt = rules.exts.has(ext) ? ext : "";
      cb(null, `${import_crypto3.default.randomUUID()}${safeExt}`);
    }
  });
  return (0, import_multer.default)({
    storage,
    limits: { fileSize: rules.maxBytes },
    fileFilter: (_req, file, cb) => {
      const ext = import_path3.default.extname(file.originalname).toLowerCase();
      if (!rules.exts.has(ext) || !rules.mimes.has(file.mimetype)) {
        cb(new Error(`Unsupported file type (${ext || file.mimetype}) for ${category}.`));
        return;
      }
      cb(null, true);
    }
  });
}

// backend/app.ts
var ALLOWED_FONTS = /* @__PURE__ */ new Set([
  "Outfit",
  "Plus Jakarta Sans",
  "Syne",
  "JetBrains Mono",
  "Cormorant Garamond",
  "Oswald",
  "Space Mono"
]);
var ALLOWED_EFFECTS = /* @__PURE__ */ new Set(["none", "snow", "rain", "starfield", "embers", "scanlines"]);
var ALLOWED_CURSORS = /* @__PURE__ */ new Set(["default", "ring", "dot", "crosshair", "spark", "custom"]);
var ALLOWED_PLATFORMS = /* @__PURE__ */ new Set([
  "discord",
  "x",
  "github",
  "instagram",
  "youtube",
  "tiktok",
  "twitch",
  "spotify",
  "steam",
  "telegram",
  "soundcloud",
  "linkedin",
  "email",
  "website"
]);
function resolveUserRole(row) {
  const emailLower = (row.email || "").toLowerCase();
  const adminIdx = config.adminEmails.indexOf(emailLower);
  if (adminIdx === 0) return "owner";
  if (adminIdx > 0) return "admin";
  if (row.role === "owner" || row.role === "admin" || row.role === "staff" || row.role === "user") {
    return row.role;
  }
  if (row.is_admin) return "admin";
  if (row.staff_role) return "staff";
  return "user";
}
function isUserAdmin(row) {
  const role = resolveUserRole(row);
  return role === "owner" || role === "admin";
}
function getActiveOwnerUsers() {
  const candidates = db.prepare(
    `SELECT id, username, email, role, is_admin, staff_role, account_status
       FROM users
       WHERE account_status = 'active'`
  ).all();
  return candidates.filter((u) => resolveUserRole(u) === "owner");
}
function isProtectedAdminIdentity(row) {
  const emailLower = (row.email || "").trim().toLowerCase();
  if (emailLower && config.adminEmails.includes(emailLower)) {
    return true;
  }
  return resolveUserRole({ email: emailLower, role: row.role, is_admin: row.is_admin, staff_role: row.staff_role }) === "owner";
}
function serializeAuthUser(row) {
  const role = resolveUserRole(row);
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    emailVerified: Boolean(row.email_verified),
    isAdmin: role === "owner" || role === "admin",
    role,
    accountStatus: row.account_status === "suspended" ? "suspended" : "active",
    createdAt: row.created_at
  };
}
function recordAuditLog(params) {
  db.prepare(
    `INSERT INTO audit_logs
     (id, action, actor_user_id, actor_username, actor_role, target_user_id, target_username, reason, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    import_crypto4.default.randomUUID(),
    params.action,
    params.actor.id,
    params.actor.username,
    params.actor.role,
    params.targetUserId || "",
    params.targetUsername || "",
    (params.reason || "").trim().slice(0, 300),
    JSON.stringify(params.metadata || {}),
    (/* @__PURE__ */ new Date()).toISOString()
  );
}
function refreshExpiredPremiumIfNeeded(userId) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const expiredRows = userId ? db.prepare(
    "SELECT id FROM users WHERE id = ? AND has_premium = 1 AND premium_expires_at IS NOT NULL AND premium_expires_at != '' AND premium_expires_at <= ?"
  ).all(userId, now) : db.prepare(
    "SELECT id FROM users WHERE has_premium = 1 AND premium_expires_at IS NOT NULL AND premium_expires_at != '' AND premium_expires_at <= ?"
  ).all(now);
  if (expiredRows.length === 0) return;
  db.transaction(() => {
    for (const row of expiredRows) {
      db.prepare("UPDATE users SET has_premium = 0, premium_expires_at = NULL, updated_at = ? WHERE id = ?").run(
        now,
        row.id
      );
      db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = 'premium'").run(row.id);
    }
  })();
}
function getAdminSettings() {
  const row = db.prepare("SELECT * FROM admin_settings WHERE id = 'global'").get();
  if (row) return row;
  return {
    id: "global",
    registrations_enabled: 1,
    giveaways_enabled: 1,
    site_banners_enabled: 1,
    staff_moderation_enabled: 1,
    maintenance_mode: 0,
    maintenance_message: "Vexra is currently undergoing scheduled maintenance.",
    updated_by: "",
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  };
}
var ALLOWED_BADGE_CATEGORIES = /* @__PURE__ */ new Set([
  "general",
  "staff",
  "community",
  "verified",
  "event",
  "supporter",
  "creator",
  "achievement"
]);
var ALLOWED_AWARD_RULES = /* @__PURE__ */ new Set([
  "manual",
  "staff_role",
  "helper_eligibility",
  "premium_purchase",
  "verified_approval",
  "donor_threshold",
  "gift_confirmation",
  "image_host_purchase"
]);
var svgUploadMiddleware = (0, import_multer2.default)({
  storage: import_multer2.default.memoryStorage(),
  limits: { fileSize: 128 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = import_path4.default.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || "").toLowerCase();
    if (ext !== ".svg" && mime !== "image/svg+xml") {
      cb(new Error("Only .svg files are allowed."));
      return;
    }
    cb(null, true);
  }
}).single("file");
function parseCookies(cookieHeader) {
  if (!cookieHeader) return {};
  const result = {};
  for (const pair of cookieHeader.split(";")) {
    const idx = pair.indexOf("=");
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
function setSessionCookie(res, req, token) {
  const isHttps = req.secure || req.get("x-forwarded-proto") === "https";
  const parts = [
    `vexra_session=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${60 * 60 * 24 * 7}`
  ];
  if (isHttps) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}
function clearSessionCookie(res, req) {
  const isHttps = req.secure || req.get("x-forwarded-proto") === "https";
  const parts = ["vexra_session=", "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (isHttps) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}
function extractAuth(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, source: "bearer" };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.vexra_session) {
    return { token: cookies.vexra_session, source: "cookie" };
  }
  return null;
}
function verifyCsrfForCookie(req) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return true;
  }
  const origin = req.get("origin");
  const host = req.get("x-forwarded-host") || req.get("host");
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
      if (config.allowedOrigins.includes(origin.replace(/\/+$/, ""))) return true;
    } catch {
      return false;
    }
  }
  if (req.get("x-requested-with") === "vexra-client") {
    return true;
  }
  return false;
}
function resolveOptionalUser(req) {
  const extracted = extractAuth(req);
  if (!extracted) return void 0;
  const payload = verifySessionJwt(extracted.token);
  if (!payload) return void 0;
  const tokenHash = hashOpaqueToken(extracted.token);
  const row = db.prepare(
    `SELECT s.id AS session_id, s.expires_at, u.id, u.username, u.email, u.email_verified,
              u.is_admin, u.role, u.staff_role, u.account_status
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.token_hash = ?`
  ).get(payload.sid, tokenHash);
  if (!row) return void 0;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(row.session_id);
    return void 0;
  }
  if (row.account_status === "suspended") {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(row.session_id);
    return void 0;
  }
  const role = resolveUserRole(row);
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    emailVerified: Boolean(row.email_verified),
    isAdmin: role === "owner" || role === "admin",
    role,
    accountStatus: "active",
    sessionId: row.session_id,
    authSource: extracted.source
  };
}
function requireAuth(req, res, next) {
  const user = resolveOptionalUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  if (user.authSource === "cookie" && !verifyCsrfForCookie(req)) {
    res.status(403).json({ error: "Origin verification failed." });
    return;
  }
  req.authUser = user;
  next();
}
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    const role = req.authUser?.role;
    if (role !== "owner" && role !== "admin") {
      res.status(403).json({ error: "Owner or Admin permissions required." });
      return;
    }
    next();
  });
}
function requireOwner(req, res, next) {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== "owner") {
      res.status(403).json({ error: "Owner permissions required." });
      return;
    }
    next();
  });
}
function requireStaffModeration(req, res, next) {
  requireAuth(req, res, () => {
    const role = req.authUser?.role;
    if (role !== "owner" && role !== "admin" && role !== "staff") {
      res.status(403).json({ error: "Staff moderation permissions required." });
      return;
    }
    if (role === "staff" && !getAdminSettings().staff_moderation_enabled) {
      res.status(403).json({ error: "Staff moderation is currently disabled in admin settings." });
      return;
    }
    next();
  });
}
function getRequestOrigin(req) {
  const proto = req.get("x-forwarded-proto") || req.protocol || "https";
  const host = req.get("x-forwarded-host") || req.get("host");
  if (host) return `${proto}://${host}`;
  return config.appUrl;
}
function getFrontendBaseUrl(req) {
  const reqOrigin = req.get("origin")?.replace(/\/+$/, "");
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
function detectDeviceType(ua) {
  if (!ua) return "desktop";
  const lower = ua.toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(lower)) return "tablet";
  if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile/.test(lower)) return "mobile";
  return "desktop";
}
function normalizeReferrer(rawRef) {
  if (typeof rawRef !== "string" || !rawRef.trim()) return "Direct";
  try {
    const parsed = new URL(rawRef);
    return parsed.hostname.replace(/^www\./, "") || "Direct";
  } catch {
    return "Direct";
  }
}
function serializeProfile(user, profile) {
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
    updatedAt: profile.updated_at
  };
}
function serializeSocialLink(row) {
  return {
    id: row.id,
    platform: row.platform,
    url: row.url,
    label: row.label,
    sortOrder: row.sort_order,
    enabled: Boolean(row.enabled),
    clicksCount: row.clicks_count
  };
}
function serializeCustomButton(row) {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    url: row.url,
    icon: row.icon,
    style: row.style,
    sortOrder: row.sort_order,
    enabled: Boolean(row.enabled),
    clicksCount: row.clicks_count
  };
}
function serializeBadge(row) {
  const effectiveActionUrl = row.award_rule === "helper_eligibility" ? config.discordUrl : row.action_url || "";
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    requirement: row.requirement || "",
    actionLabel: row.action_label || "",
    actionUrl: effectiveActionUrl,
    awardRule: row.award_rule || "manual",
    awardText: row.award_text || "",
    svgIcon: row.svg_icon,
    category: row.category,
    color: row.color,
    sortOrder: row.sort_order ?? 100,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...typeof row.awarded_count === "number" ? { awardedCount: row.awarded_count } : {}
  };
}
function getAwardedBadgesForUser(userId) {
  const rows = db.prepare(
    `SELECT b.id, b.name, b.description, b.requirement, b.action_label, b.action_url,
              b.award_rule, b.award_text, b.svg_icon, b.category, b.color, b.sort_order,
              b.created_at, b.updated_at, ub.awarded_at
       FROM user_badges ub
       JOIN badges b ON b.id = ub.badge_id
       WHERE ub.user_id = ?
       ORDER BY b.sort_order ASC, ub.awarded_at DESC, b.name ASC`
  ).all(userId);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    requirement: row.requirement || "",
    actionLabel: row.action_label || "",
    actionUrl: row.action_url || "",
    awardRule: row.award_rule || "manual",
    awardText: row.award_text || "",
    svgIcon: row.svg_icon,
    category: row.category,
    color: row.color,
    createdAt: row.created_at,
    awardedAt: row.awarded_at
  }));
}
function serializeEntitlements(row) {
  const expiresAt = row.premium_expires_at ? String(row.premium_expires_at) : null;
  const expired = Boolean(expiresAt && expiresAt <= (/* @__PURE__ */ new Date()).toISOString());
  return {
    staffRole: Boolean(row.staff_role),
    helperEligible: Boolean(row.helper_eligible),
    hasPremium: Boolean(row.has_premium) && !expired,
    premiumExpiresAt: expired ? null : expiresAt,
    creatorVerified: Boolean(row.creator_verified),
    donatedEur: Number(row.donated_eur || 0),
    giftedCount: Number(row.gifted_count || 0),
    hasImageHost: Boolean(row.has_image_host)
  };
}
function doesUserQualifyForRule(rule, ent) {
  switch (rule) {
    case "staff_role":
      return ent.staffRole;
    case "helper_eligibility":
      return ent.helperEligible;
    case "premium_purchase":
      return ent.hasPremium;
    case "verified_approval":
      return ent.creatorVerified;
    case "donor_threshold":
      return ent.donatedEur >= 10;
    case "gift_confirmation":
      return ent.giftedCount >= 1;
    case "image_host_purchase":
      return ent.hasImageHost;
    default:
      return false;
  }
}
function syncAutomaticBadgesForUser(userId, awardedBy = "system") {
  const userRow = db.prepare(
    `SELECT id, staff_role, helper_eligible, has_premium, premium_expires_at, creator_verified, donated_eur, gifted_count, has_image_host
       FROM users WHERE id = ?`
  ).get(userId);
  if (!userRow) return [];
  const ent = serializeEntitlements(userRow);
  const badges = db.prepare("SELECT id, award_rule FROM badges").all();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const newlyAwarded = [];
  for (const badge of badges) {
    if (!doesUserQualifyForRule(badge.award_rule, ent)) continue;
    const res = db.prepare(
      `INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, awarded_by, awarded_at)
         VALUES (?, ?, ?, ?, ?)`
    ).run(import_crypto4.default.randomUUID(), userId, badge.id, awardedBy, now);
    if (res.changes > 0) {
      newlyAwarded.push(badge.id);
    }
  }
  return newlyAwarded;
}
function getStripeClient() {
  if (!config.stripeSecretKey) return null;
  return new import_stripe.default(config.stripeSecretKey);
}
function normalizePaidStripeProduct(raw) {
  if (typeof raw !== "string") return null;
  const val = raw.trim().toLowerCase();
  if (val === "premium") return "premium";
  if (val === "image-host") return "image-host";
  return null;
}
function resolveTrustedStripeUser(session) {
  const metaUserId = typeof session.metadata?.vexraUserId === "string" && session.metadata.vexraUserId.trim() ? session.metadata.vexraUserId.trim() : typeof session.metadata?.userId === "string" && session.metadata.userId.trim() ? session.metadata.userId.trim() : typeof session.client_reference_id === "string" && session.client_reference_id.trim() ? session.client_reference_id.trim() : "";
  if (!metaUserId) return void 0;
  return db.prepare("SELECT * FROM users WHERE id = ?").get(metaUserId);
}
function resolveTrustedStripeProduct(session) {
  return normalizePaidStripeProduct(session.metadata?.product) || normalizePaidStripeProduct(session.metadata?.badgeId);
}
function getStripePaymentIntentId(session) {
  if (typeof session.payment_intent === "string") return session.payment_intent;
  if (session.payment_intent && typeof session.payment_intent === "object") {
    return session.payment_intent.id || "";
  }
  return "";
}
function recordStripeWebhookEvent(params) {
  db.prepare(
    `INSERT OR IGNORE INTO stripe_webhook_events
     (event_id, event_type, checkout_session_id, payment_intent_id, user_id, product, payment_status, fulfillment_status, amount_total, currency, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.eventId,
    params.eventType,
    params.sessionId || "",
    params.paymentIntentId || "",
    params.userId || "",
    params.product || "",
    params.paymentStatus || "",
    params.fulfillmentStatus,
    Number(params.amountTotal || 0),
    params.currency || "",
    params.now
  );
}
function fulfillConfirmedStripeSession(params) {
  const { eventId, eventType, session, user, product } = params;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const paymentIntentId = getStripePaymentIntentId(session);
  const amountTotal = Number(session.amount_total || 0);
  const currency = String(session.currency || "").toLowerCase();
  const paymentStatus = String(session.payment_status || "");
  return db.transaction(() => {
    const existingEvent = db.prepare("SELECT event_id FROM stripe_webhook_events WHERE event_id = ?").get(eventId);
    if (existingEvent) {
      return {
        duplicate: true,
        fulfilled: false,
        userId: user.id,
        product,
        awardedBadges: []
      };
    }
    const existingFulfillment = db.prepare("SELECT checkout_session_id FROM stripe_fulfillments WHERE checkout_session_id = ?").get(session.id);
    if (existingFulfillment) {
      recordStripeWebhookEvent({
        eventId,
        eventType,
        sessionId: session.id,
        paymentIntentId,
        userId: user.id,
        product,
        paymentStatus,
        fulfillmentStatus: "duplicate_session",
        amountTotal,
        currency,
        now
      });
      return {
        duplicate: true,
        fulfilled: false,
        userId: user.id,
        product,
        awardedBadges: []
      };
    }
    db.prepare(
      `INSERT INTO stripe_fulfillments
       (checkout_session_id, payment_intent_id, user_id, product, amount_total, currency, status, awarded_badges_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'fulfilled', '[]', ?)`
    ).run(session.id, paymentIntentId, user.id, product, amountTotal, currency, now);
    if (product === "premium") {
      db.prepare("UPDATE users SET has_premium = 1, premium_expires_at = NULL, updated_at = ? WHERE id = ?").run(
        now,
        user.id
      );
    } else if (product === "image-host") {
      db.prepare("UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?").run(now, user.id);
    }
    const awardedBadges = syncAutomaticBadgesForUser(user.id, "stripe_webhook");
    const requestId = typeof session.metadata?.requestId === "string" ? session.metadata.requestId.trim() : "";
    if (requestId) {
      db.prepare(
        "UPDATE badge_requests SET status = 'confirmed', stripe_session_id = ?, reviewed_by = 'stripe_webhook', reviewed_at = ?, updated_at = ? WHERE id = ?"
      ).run(session.id, now, now, requestId);
    } else {
      db.prepare(
        "UPDATE badge_requests SET status = 'confirmed', reviewed_by = 'stripe_webhook', reviewed_at = ?, updated_at = ? WHERE stripe_session_id = ? AND status = 'pending'"
      ).run(now, now, session.id);
    }
    db.prepare("UPDATE stripe_fulfillments SET awarded_badges_json = ? WHERE checkout_session_id = ?").run(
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
      fulfillmentStatus: "fulfilled",
      amountTotal,
      currency,
      now
    });
    return {
      duplicate: false,
      fulfilled: true,
      userId: user.id,
      product,
      awardedBadges
    };
  })();
}
function resolveFrontendDistDir() {
  const baseDir = typeof __dirname !== "undefined" ? __dirname : process.cwd();
  const candidates = [
    process.env.FRONTEND_DIST_DIR ? import_path4.default.resolve(process.cwd(), process.env.FRONTEND_DIST_DIR) : null,
    import_path4.default.resolve(process.cwd(), "dist"),
    import_path4.default.resolve(baseDir, "../dist"),
    import_path4.default.resolve(baseDir, "dist"),
    import_path4.default.resolve(process.cwd(), "../dist")
  ].filter((dir) => Boolean(dir));
  for (const dir of candidates) {
    if (import_fs3.default.existsSync(import_path4.default.join(dir, "index.html"))) {
      return dir;
    }
  }
  return null;
}
function createBackendApp(options) {
  const app = (0, import_express.default)();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (req.secure || req.get("x-forwarded-proto") === "https") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000");
    }
    next();
  });
  app.use(
    (0, import_cors.default)({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, "");
        if (config.allowedOrigins.includes(normalized) || normalized.endsWith(".run.app")) {
          callback(null, true);
          return;
        }
        callback(new Error("CORS origin not allowed"));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"]
    })
  );
  app.post("/api/webhooks/stripe", import_express.default.raw({ type: "application/json", limit: "2mb" }), (req, res) => {
    const missingConfig = [];
    if (!config.stripeSecretKey) missingConfig.push("STRIPE_SECRET_KEY");
    if (!config.stripeWebhookSecret) missingConfig.push("STRIPE_WEBHOOK_SECRET");
    if (missingConfig.length > 0) {
      res.status(503).json({
        error: `Missing required Stripe webhook configuration: ${missingConfig.join(", ")}`
      });
      return;
    }
    const stripe = getStripeClient();
    const signature = req.get("stripe-signature");
    if (!signature || !Buffer.isBuffer(req.body)) {
      res.status(400).json({ error: "Missing Stripe signature or raw request body." });
      return;
    }
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, signature, config.stripeWebhookSecret);
    } catch {
      res.status(400).json({ error: "Invalid Stripe webhook signature." });
      return;
    }
    const existingEvent = db.prepare("SELECT event_id, fulfillment_status FROM stripe_webhook_events WHERE event_id = ?").get(event.id);
    if (existingEvent) {
      res.json({ received: true, duplicate: true, fulfilled: false, status: existingEvent.fulfillment_status });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object;
      const user = resolveTrustedStripeUser(session);
      if (!user) {
        res.status(400).json({ error: "Invalid or missing user metadata." });
        return;
      }
      const product = resolveTrustedStripeProduct(session);
      if (!product) {
        res.status(400).json({ error: "Unsupported or missing product metadata." });
        return;
      }
      if (event.type === "checkout.session.completed" && session.payment_status !== "paid") {
        recordStripeWebhookEvent({
          eventId: event.id,
          eventType: event.type,
          sessionId: session.id,
          paymentIntentId: getStripePaymentIntentId(session),
          userId: user.id,
          product,
          paymentStatus: String(session.payment_status || "unpaid"),
          fulfillmentStatus: "awaiting_async_payment",
          amountTotal: Number(session.amount_total || 0),
          currency: String(session.currency || ""),
          now
        });
        res.json({ received: true, fulfilled: false, status: "awaiting_payment" });
        return;
      }
      const result = fulfillConfirmedStripeSession({
        eventId: event.id,
        eventType: event.type,
        session,
        user,
        product
      });
      res.json({
        received: true,
        duplicate: result.duplicate,
        fulfilled: result.fulfilled,
        product: result.product,
        awardedBadges: result.awardedBadges
      });
      return;
    }
    if (event.type === "checkout.session.async_payment_failed") {
      const session = event.data.object;
      const user = resolveTrustedStripeUser(session);
      const product = resolveTrustedStripeProduct(session);
      const requestId = typeof session.metadata?.requestId === "string" ? session.metadata.requestId.trim() : "";
      db.transaction(() => {
        const dup = db.prepare("SELECT event_id FROM stripe_webhook_events WHERE event_id = ?").get(event.id);
        if (dup) return;
        recordStripeWebhookEvent({
          eventId: event.id,
          eventType: event.type,
          sessionId: session.id,
          paymentIntentId: getStripePaymentIntentId(session),
          userId: user?.id || "",
          product: product || "",
          paymentStatus: String(session.payment_status || "unpaid"),
          fulfillmentStatus: "payment_failed",
          amountTotal: Number(session.amount_total || 0),
          currency: String(session.currency || ""),
          now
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
      res.json({ received: true, fulfilled: false, status: "payment_failed" });
      return;
    }
    recordStripeWebhookEvent({
      eventId: event.id,
      eventType: event.type,
      fulfillmentStatus: "ignored",
      now
    });
    res.json({ received: true, ignored: true });
  });
  app.use(import_express.default.json({ limit: "1mb" }));
  const authLimiter = (0, import_express_rate_limit.default)({
    windowMs: 15 * 60 * 1e3,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many authentication attempts. Please try again shortly." }
  });
  const checkoutLimiter = (0, import_express_rate_limit.default)({
    windowMs: 10 * 60 * 1e3,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many checkout requests. Please wait a few minutes." }
  });
  const uploadLimiter = (0, import_express_rate_limit.default)({
    windowMs: 10 * 60 * 1e3,
    max: 50,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Upload rate limit exceeded. Please wait a few minutes." }
  });
  const publicEventLimiter = (0, import_express_rate_limit.default)({
    windowMs: 60 * 1e3,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false
  });
  app.get("/uploads/:category/:filename", (req, res) => {
    const { category, filename } = req.params;
    if (!isValidCategory(category) || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: "Invalid media path." });
      return;
    }
    const safePath = resolveSafeUploadPath(import_path4.default.join(category, filename));
    if (!safePath) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.sendFile(safePath, (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: "Media not found." });
      }
    });
  });
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "vexra.wtf-api",
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.get("/api/auth/smtp-status", (_req, res) => {
    res.json(getSmtpStatus());
  });
  app.get("/api/dashboard/smtp-diagnostic", authLimiter, requireAuth, async (_req, res) => {
    const result = await verifySmtpConnection();
    res.json(result);
  });
  app.get("/api/auth/check-username/:username", (req, res) => {
    const check = validateUsername(req.params.username);
    if (!check.valid) {
      res.json({ available: false, normalized: check.normalized, error: check.error });
      return;
    }
    const existing = db.prepare("SELECT id FROM users WHERE username = ?").get(check.normalized);
    res.json({
      available: !existing,
      normalized: check.normalized,
      error: existing ? "Username is already taken." : void 0
    });
  });
  app.get("/api/site/content", (_req, res) => {
    const settings = getAdminSettings();
    const rows = settings.site_banners_enabled ? db.prepare(
      `SELECT id, kind, title, message, link_label, link_url, tone, is_active, created_at, updated_at
             FROM site_contents
             WHERE is_active = 1
             ORDER BY created_at DESC
             LIMIT 20`
    ).all() : [];
    res.json({
      maintenanceMode: Boolean(settings.maintenance_mode),
      maintenanceMessage: settings.maintenance_message || "",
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
        updatedAt: row.updated_at
      }))
    });
  });
  app.post("/api/auth/register", authLimiter, async (req, res) => {
    try {
      const settings = getAdminSettings();
      if (!settings.registrations_enabled) {
        res.status(403).json({ error: "New account registrations are currently paused by an administrator." });
        return;
      }
      const { username, email, password, displayName } = req.body ?? {};
      const submittedReferralCode = typeof req.body?.referralCode === "string" ? req.body.referralCode.trim().toUpperCase() : "";
      let referringAccount;
      if (submittedReferralCode) {
        if (!/^[A-Z0-9]{6,12}$/.test(submittedReferralCode)) {
          res.status(400).json({ error: "Referral code is invalid." });
          return;
        }
        referringAccount = db.prepare("SELECT user_id, code FROM referral_accounts WHERE code = ?").get(submittedReferralCode);
        if (!referringAccount) {
          res.status(400).json({ error: "Referral code was not found." });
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
      if (typeof password !== "string" || password.length < 8 || password.length > 128) {
        res.status(400).json({ error: "Password must be between 8 and 128 characters." });
        return;
      }
      const existingUser = db.prepare("SELECT username, email FROM users WHERE username = ? OR email = ?").get(userCheck.normalized, emailCheck.normalized);
      if (existingUser) {
        if (existingUser.username.toLowerCase() === userCheck.normalized) {
          res.status(409).json({ error: "This username is already claimed." });
          return;
        }
        res.status(409).json({ error: "An account with this email already exists." });
        return;
      }
      const passwordHash = await hashPassword(password);
      const userId = import_crypto4.default.randomUUID();
      const sessionId = import_crypto4.default.randomUUID();
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const sessionExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString();
      const verificationCode = String(import_crypto4.default.randomInt(0, 1e6)).padStart(6, "0");
      const verifyTokenHash = hashOpaqueToken(verificationCode);
      const verifyExpires = new Date(Date.now() + 10 * 60 * 1e3).toISOString();
      const token = signSessionJwt(userId, sessionId, userCheck.normalized);
      const sessionTokenHash = hashOpaqueToken(token);
      const cleanDisplayName = typeof displayName === "string" && displayName.trim() ? displayName.trim().slice(0, 48) : userCheck.normalized;
      const adminEmailIdx = config.adminEmails.indexOf(emailCheck.normalized);
      const initialRole = adminEmailIdx === 0 ? "owner" : adminEmailIdx > 0 ? "admin" : "user";
      const initialIsAdmin = initialRole === "owner" || initialRole === "admin" ? 1 : 0;
      let ownReferralCode = "";
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidate = import_crypto4.default.randomBytes(5).toString("hex").toUpperCase();
        const exists = db.prepare("SELECT 1 FROM referral_accounts WHERE code = ?").get(candidate);
        if (!exists) {
          ownReferralCode = candidate;
          break;
        }
      }
      if (!ownReferralCode) throw new Error("Unable to allocate a referral code.");
      const createAccountTx = db.transaction(() => {
        db.prepare(
          `INSERT INTO users (id, username, email, password_hash, email_verified, is_admin, role, account_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, ?, ?, 'active', ?, ?)`
        ).run(userId, userCheck.normalized, emailCheck.normalized, passwordHash, initialIsAdmin, initialRole, now, now);
        db.prepare("INSERT INTO referral_accounts (user_id, code, points, created_at) VALUES (?, ?, 0, ?)").run(userId, ownReferralCode, now);
        if (referringAccount && referringAccount.user_id !== userId) {
          db.prepare("INSERT INTO referrals (id, referrer_user_id, referred_user_id, referral_code, created_at) VALUES (?, ?, ?, ?, ?)").run(import_crypto4.default.randomUUID(), referringAccount.user_id, userId, referringAccount.code, now);
        }
        db.prepare(
          `INSERT INTO profiles (user_id, display_name, bio, updated_at)
           VALUES (?, ?, ?, ?)`
        ).run(userId, cleanDisplayName, "Minimalist digital space on vexra.wtf", now);
        db.prepare(
          `INSERT INTO email_tokens (id, user_id, token_hash, type, expires_at, created_at)
           VALUES (?, ?, ?, 'verify', ?, ?)`
        ).run(import_crypto4.default.randomUUID(), userId, verifyTokenHash, verifyExpires, now);
        db.prepare(
          `INSERT INTO sessions (id, user_id, token_hash, user_agent, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(sessionId, userId, sessionTokenHash, String(req.get("user-agent") || "").slice(0, 200), sessionExpires, now);
      });
      createAccountTx();
      const mailResult = await sendVerificationCodeEmail(emailCheck.normalized, userCheck.normalized, verificationCode);
      setSessionCookie(res, req, token);
      res.status(201).json({
        token,
        user: serializeAuthUser({
          id: userId,
          username: userCheck.normalized,
          email: emailCheck.normalized,
          email_verified: 0,
          is_admin: initialIsAdmin,
          role: initialRole,
          staff_role: 0,
          account_status: "active",
          created_at: now
        }),
        emailSent: mailResult.sent,
        smtpConfigured: mailResult.configured,
        emailError: mailResult.sent ? void 0 : mailResult.error,
        code: mailResult.code,
        responseCode: mailResult.responseCode,
        message: mailResult.sent ? `Verification email sent to ${emailCheck.normalized} from noreply@vexra.wtf.` : mailResult.error || "Account created, but verification email could not be delivered."
      });
    } catch (err) {
      console.error("[auth/register]", err);
      res.status(500).json({ error: "Unable to create account right now." });
    }
  });
  app.post("/api/auth/login", authLimiter, async (req, res) => {
    try {
      const { identifier, password } = req.body ?? {};
      if (typeof identifier !== "string" || typeof password !== "string" || !identifier.trim() || !password) {
        res.status(400).json({ error: "Username or email and password are required." });
        return;
      }
      const normalized = identifier.trim().toLowerCase();
      const user = db.prepare("SELECT * FROM users WHERE username = ? OR email = ?").get(normalized, normalized);
      if (!user) {
        res.status(401).json({ error: "Invalid credentials." });
        return;
      }
      const valid = await verifyPassword(password, user.password_hash);
      if (!valid) {
        res.status(401).json({ error: "Invalid credentials." });
        return;
      }
      if (user.account_status === "suspended") {
        res.status(403).json({
          error: user.status_reason ? `This account has been suspended: ${user.status_reason}` : "This account has been suspended by an administrator."
        });
        return;
      }
      const sessionId = import_crypto4.default.randomUUID();
      const token = signSessionJwt(user.id, sessionId, user.username);
      const tokenHash = hashOpaqueToken(token);
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString();
      db.prepare(
        `INSERT INTO sessions (id, user_id, token_hash, user_agent, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(sessionId, user.id, tokenHash, String(req.get("user-agent") || "").slice(0, 200), expiresAt, now);
      setSessionCookie(res, req, token);
      res.json({
        token,
        user: serializeAuthUser(user)
      });
    } catch (err) {
      console.error("[auth/login]", err);
      res.status(500).json({ error: "Unable to sign in." });
    }
  });
  app.get("/api/auth/me", (req, res) => {
    const user = resolveOptionalUser(req);
    if (!user) {
      res.status(401).json({ error: "Not authenticated." });
      return;
    }
    const row = db.prepare("SELECT id, username, email, email_verified, is_admin, role, staff_role, account_status, created_at FROM users WHERE id = ?").get(user.id);
    if (!row || row.account_status === "suspended") {
      res.status(401).json({ error: "Session invalid." });
      return;
    }
    res.json({
      user: serializeAuthUser(row)
    });
  });
  app.post("/api/auth/logout", (req, res) => {
    const user = resolveOptionalUser(req);
    if (user) {
      db.prepare("DELETE FROM sessions WHERE id = ?").run(user.sessionId);
    }
    clearSessionCookie(res, req);
    res.json({ success: true });
  });
  app.post("/api/auth/resend-verification", authLimiter, requireAuth, async (req, res) => {
    const user = req.authUser;
    if (user.emailVerified) {
      res.json({
        success: true,
        alreadyVerified: true,
        emailSent: false,
        smtpConfigured: getSmtpStatus().configured,
        message: "Email address is already verified."
      });
      return;
    }
    const verificationCode = String(import_crypto4.default.randomInt(0, 1e6)).padStart(6, "0");
    const tokenHash = hashOpaqueToken(verificationCode);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1e3).toISOString();
    db.prepare(`DELETE FROM email_tokens WHERE user_id = ? AND type = 'verify' AND used_at IS NULL`).run(user.id);
    db.prepare(
      `INSERT INTO email_tokens (id, user_id, token_hash, type, expires_at, created_at)
       VALUES (?, ?, ?, 'verify', ?, ?)`
    ).run(import_crypto4.default.randomUUID(), user.id, tokenHash, expiresAt, now);
    const mailResult = await sendVerificationCodeEmail(user.email, user.username, verificationCode);
    if (!mailResult.configured) {
      res.status(503).json({
        success: false,
        emailSent: false,
        smtpConfigured: false,
        error: mailResult.error || "SMTP credentials are not configured in the backend runtime.",
        message: mailResult.error || "SMTP credentials are not configured in the backend runtime."
      });
      return;
    }
    if (!mailResult.sent) {
      res.status(502).json({
        success: false,
        emailSent: false,
        smtpConfigured: true,
        error: mailResult.error || "Failed to deliver verification email.",
        code: mailResult.code,
        responseCode: mailResult.responseCode,
        message: mailResult.error || "Failed to deliver verification email."
      });
      return;
    }
    res.json({
      success: true,
      emailSent: true,
      smtpConfigured: true,
      message: `Verification email sent to ${user.email} from noreply@vexra.wtf.`
    });
  });
  app.post("/api/auth/change-verification-email", authLimiter, requireAuth, async (req, res) => {
    const user = req.authUser;
    const emailCheck = validateEmail(req.body?.email);
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }
    const existing = db.prepare("SELECT id FROM users WHERE email = ? AND id != ?").get(emailCheck.normalized, user.id);
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }
    const verificationCode = String(import_crypto4.default.randomInt(0, 1e6)).padStart(6, "0");
    const tokenHash = hashOpaqueToken(verificationCode);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1e3).toISOString();
    const mailResult = await sendVerificationCodeEmail(emailCheck.normalized, user.username, verificationCode);
    if (!mailResult.sent) {
      res.status(502).json({ error: mailResult.error || "Unable to send a verification code to this email." });
      return;
    }
    db.transaction(() => {
      db.prepare("UPDATE users SET email = ?, email_verified = 0, updated_at = ? WHERE id = ?").run(emailCheck.normalized, now, user.id);
      db.prepare("DELETE FROM email_tokens WHERE user_id = ? AND type = 'verify' AND used_at IS NULL").run(user.id);
      db.prepare("INSERT INTO email_tokens (id, user_id, token_hash, type, expires_at, created_at) VALUES (?, ?, ?, 'verify', ?, ?)").run(import_crypto4.default.randomUUID(), user.id, tokenHash, expiresAt, now);
    })();
    res.json({ success: true, email: emailCheck.normalized, message: "A new verification code was sent." });
  });
  app.post("/api/auth/verify-email", authLimiter, requireAuth, (req, res) => {
    const { token, code } = req.body ?? {};
    const submittedCode = typeof code === "string" ? code.trim() : typeof token === "string" ? token.trim() : "";
    if (!/^\d{6}$/.test(submittedCode)) {
      res.status(400).json({ error: "Enter the 6-digit verification code." });
      return;
    }
    const tokenHash = hashOpaqueToken(submittedCode);
    const row = db.prepare(
      `SELECT id, user_id, expires_at, used_at FROM email_tokens
         WHERE token_hash = ? AND type = 'verify'`
    ).get(tokenHash);
    if (!row || row.user_id !== req.authUser.id || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: "The code is incorrect or has expired. Request a new code." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.transaction(() => {
      db.prepare("UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?").run(now, row.user_id);
      db.prepare("UPDATE email_tokens SET used_at = ? WHERE id = ?").run(now, row.id);
      const referral = db.prepare(
        "SELECT id, referrer_user_id FROM referrals WHERE referred_user_id = ? AND awarded_at IS NULL"
      ).get(row.user_id);
      if (referral) {
        db.prepare("UPDATE referral_accounts SET points = points + 100 WHERE user_id = ?").run(referral.referrer_user_id);
        db.prepare("UPDATE referrals SET points_awarded = 100, awarded_at = ? WHERE id = ? AND awarded_at IS NULL").run(now, referral.id);
      }
    })();
    res.json({ success: true, message: "Email verified successfully." });
  });
  app.post("/api/auth/forgot-password", authLimiter, async (req, res) => {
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
        error: `Email delivery unavailable: missing ${smtpStatus.missingVars.join(", ")} in the backend runtime.`
      });
      return;
    }
    const user = db.prepare("SELECT id, username, email FROM users WHERE email = ?").get(emailCheck.normalized);
    if (user) {
      const rawToken = generateOpaqueToken();
      const tokenHash = hashOpaqueToken(rawToken);
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const expiresAt = new Date(Date.now() + 60 * 60 * 1e3).toISOString();
      db.prepare(`DELETE FROM email_tokens WHERE user_id = ? AND type = 'reset' AND used_at IS NULL`).run(user.id);
      db.prepare(
        `INSERT INTO email_tokens (id, user_id, token_hash, type, expires_at, created_at)
         VALUES (?, ?, ?, 'reset', ?, ?)`
      ).run(import_crypto4.default.randomUUID(), user.id, tokenHash, expiresAt, now);
      const baseUrl = getFrontendBaseUrl(req);
      const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
      const mailResult = await sendPasswordResetEmail(user.email, user.username, resetUrl);
      if (!mailResult.sent) {
        res.status(502).json({
          success: false,
          emailSent: false,
          smtpConfigured: mailResult.configured,
          error: mailResult.error || "Failed to deliver password reset email.",
          code: mailResult.code,
          responseCode: mailResult.responseCode
        });
        return;
      }
    }
    res.json({
      success: true,
      smtpConfigured: true,
      message: "If an account matches that email, a password reset link was sent from noreply@vexra.wtf."
    });
  });
  app.post("/api/auth/reset-password", authLimiter, async (req, res) => {
    const { token, newPassword } = req.body ?? {};
    if (typeof token !== "string" || !token.trim()) {
      res.status(400).json({ error: "Reset token is required." });
      return;
    }
    if (typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: "New password must be between 8 and 128 characters." });
      return;
    }
    const tokenHash = hashOpaqueToken(token.trim());
    const row = db.prepare(
      `SELECT id, user_id, expires_at, used_at FROM email_tokens
         WHERE token_hash = ? AND type = 'reset'`
    ).get(tokenHash);
    if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: "Reset link is invalid or has expired." });
      return;
    }
    const newHash = await hashPassword(newPassword);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.transaction(() => {
      db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(newHash, now, row.user_id);
      db.prepare("UPDATE email_tokens SET used_at = ? WHERE id = ?").run(now, row.id);
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(row.user_id);
    })();
    clearSessionCookie(res, req);
    res.json({ success: true, message: "Password updated. You can now sign in." });
  });
  app.post("/api/auth/change-password", authLimiter, requireAuth, async (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
      res.status(400).json({ error: "Current and new passwords are required." });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: "New password must be between 8 and 128 characters." });
      return;
    }
    const user = db.prepare("SELECT id, password_hash FROM users WHERE id = ?").get(req.authUser.id);
    if (!user || !await verifyPassword(currentPassword, user.password_hash)) {
      res.status(401).json({ error: "Current password is incorrect." });
      return;
    }
    const newHash = await hashPassword(newPassword);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(newHash, now, user.id);
    res.json({ success: true });
  });
  app.delete("/api/auth/account", authLimiter, requireAuth, async (req, res) => {
    const { password } = req.body ?? {};
    if (typeof password !== "string" || !password) {
      res.status(400).json({ error: "Password confirmation is required." });
      return;
    }
    const user = db.prepare("SELECT id, password_hash FROM users WHERE id = ?").get(req.authUser.id);
    if (!user || !await verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: "Incorrect password." });
      return;
    }
    const files = db.prepare("SELECT url FROM uploaded_files WHERE user_id = ?").all(user.id);
    for (const f of files) {
      deleteUploadedFileByUrl(f.url);
    }
    db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
    clearSessionCookie(res, req);
    res.json({ success: true });
  });
  app.get("/api/rewards", requireAuth, (req, res) => {
    const userId = req.authUser.id;
    let account = db.prepare("SELECT code, points FROM referral_accounts WHERE user_id = ?").get(userId);
    if (!account) {
      const now = (/* @__PURE__ */ new Date()).toISOString();
      let code = "";
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidate = import_crypto4.default.randomBytes(5).toString("hex").toUpperCase();
        if (!db.prepare("SELECT 1 FROM referral_accounts WHERE code = ?").get(candidate)) {
          code = candidate;
          break;
        }
      }
      if (!code) {
        res.status(500).json({ error: "Could not create referral code." });
        return;
      }
      db.prepare("INSERT INTO referral_accounts (user_id, code, points, created_at) VALUES (?, ?, 0, ?)").run(userId, code, now);
      account = { code, points: 0 };
    }
    const referrals = db.prepare(
      `SELECT r.id, u.username, u.email_verified, r.points_awarded, r.created_at
       FROM referrals r JOIN users u ON u.id = r.referred_user_id
       WHERE r.referrer_user_id = ? ORDER BY r.created_at DESC`
    ).all(userId);
    const rewards = db.prepare("SELECT id, name, description, image_url, points_cost FROM rewards WHERE active = 1 ORDER BY points_cost ASC, created_at DESC").all();
    const claims = db.prepare(
      "SELECT id, order_id, reward_name, points_cost, status, created_at, updated_at FROM reward_claims WHERE user_id = ? ORDER BY created_at DESC"
    ).all(userId);
    res.json({
      referral: {
        code: account.code,
        points: account.points,
        invitedCount: referrals.length,
        invited: referrals.map((r) => ({ id: r.id, username: r.username, verified: Boolean(r.email_verified), pointsAwarded: r.points_awarded, createdAt: r.created_at }))
      },
      rewards,
      claims
    });
  });
  app.post("/api/rewards/claim", requireAuth, (req, res) => {
    if (!req.authUser.emailVerified) {
      res.status(403).json({ error: "Verify your email before claiming rewards." });
      return;
    }
    const rewardId = typeof req.body?.rewardId === "string" ? req.body.rewardId : "";
    const now = (/* @__PURE__ */ new Date()).toISOString();
    let claim = null;
    try {
      db.transaction(() => {
        const reward = db.prepare("SELECT id, name, points_cost FROM rewards WHERE id = ? AND active = 1").get(rewardId);
        if (!reward) throw new Error("Reward is unavailable.");
        const account = db.prepare("SELECT points FROM referral_accounts WHERE user_id = ?").get(req.authUser.id);
        if (!account || account.points < reward.points_cost) throw new Error("You do not have enough points.");
        let orderId = "";
        for (let attempt = 0; attempt < 12; attempt += 1) {
          const candidate = import_crypto4.default.randomBytes(4).toString("hex").slice(0, 5).toUpperCase();
          if (!db.prepare("SELECT 1 FROM reward_claims WHERE order_id = ?").get(candidate)) {
            orderId = candidate;
            break;
          }
        }
        if (!orderId) throw new Error("Could not generate an order ID. Please try again.");
        const update = db.prepare("UPDATE referral_accounts SET points = points - ? WHERE user_id = ? AND points >= ?").run(reward.points_cost, req.authUser.id, reward.points_cost);
        if (!update.changes) throw new Error("You do not have enough points.");
        db.prepare(
          "INSERT INTO reward_claims (id, order_id, user_id, reward_id, reward_name, points_cost, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?)"
        ).run(import_crypto4.default.randomUUID(), orderId, req.authUser.id, reward.id, reward.name, reward.points_cost, now, now);
        claim = { orderId, name: reward.name };
      })();
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unable to claim reward." });
      return;
    }
    res.json({
      success: true,
      claim,
      discordUrl: "https://discord.gg/vexrawtf",
      message: "Reward claimed successfully! Your reward request has been registered. Please join our official Discord server and create a ticket to receive your reward."
    });
  });
  app.get("/api/admin/rewards", requireOwner, (_req, res) => {
    const rewards = db.prepare("SELECT * FROM rewards ORDER BY created_at DESC").all();
    const claims = db.prepare(
      `SELECT c.*, u.username, u.email FROM reward_claims c
       JOIN users u ON u.id = c.user_id ORDER BY c.created_at DESC LIMIT 300`
    ).all();
    res.json({ rewards, claims });
  });
  app.post("/api/admin/rewards", requireOwner, (req, res) => {
    const { name, description, imageUrl, pointsCost } = req.body ?? {};
    if (typeof name !== "string" || !name.trim() || name.trim().length > 80 || typeof description !== "string" || description.length > 1e3 || typeof imageUrl !== "string" || imageUrl.length > 2048 || !Number.isInteger(pointsCost) || pointsCost < 1 || pointsCost > 1e6) {
      res.status(400).json({ error: "Enter a valid reward name, description, image URL and points cost." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const id = import_crypto4.default.randomUUID();
    db.prepare("INSERT INTO rewards (id, name, description, image_url, points_cost, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)").run(id, name.trim(), description.trim(), imageUrl.trim(), pointsCost, now, now);
    res.status(201).json({ success: true, id });
  });
  app.put("/api/admin/rewards/:rewardId", requireOwner, (req, res) => {
    const { name, description, imageUrl, pointsCost, active } = req.body ?? {};
    if (typeof name !== "string" || !name.trim() || name.trim().length > 80 || typeof description !== "string" || description.length > 1e3 || typeof imageUrl !== "string" || imageUrl.length > 2048 || !Number.isInteger(pointsCost) || pointsCost < 1 || pointsCost > 1e6 || typeof active !== "boolean") {
      res.status(400).json({ error: "Invalid reward details." });
      return;
    }
    const result = db.prepare("UPDATE rewards SET name = ?, description = ?, image_url = ?, points_cost = ?, active = ?, updated_at = ? WHERE id = ?").run(name.trim(), description.trim(), imageUrl.trim(), pointsCost, active ? 1 : 0, (/* @__PURE__ */ new Date()).toISOString(), req.params.rewardId);
    if (!result.changes) {
      res.status(404).json({ error: "Reward not found." });
      return;
    }
    res.json({ success: true });
  });
  app.delete("/api/admin/rewards/:rewardId", requireOwner, (req, res) => {
    const result = db.prepare("DELETE FROM rewards WHERE id = ?").run(req.params.rewardId);
    if (!result.changes) {
      res.status(404).json({ error: "Reward not found." });
      return;
    }
    res.json({ success: true });
  });
  app.patch("/api/admin/reward-claims/:claimId/status", requireOwner, (req, res) => {
    const status = req.body?.status;
    if (!["Pending", "Pending Delivery", "Completed"].includes(status)) {
      res.status(400).json({ error: "Invalid reward status." });
      return;
    }
    const result = db.prepare("UPDATE reward_claims SET status = ?, updated_at = ? WHERE id = ?").run(status, (/* @__PURE__ */ new Date()).toISOString(), req.params.claimId);
    if (!result.changes) {
      res.status(404).json({ error: "Reward claim not found." });
      return;
    }
    res.json({ success: true });
  });
  app.get("/api/dashboard/profile", requireAuth, (req, res) => {
    const userId = req.authUser.id;
    refreshExpiredPremiumIfNeeded(userId);
    const user = db.prepare("SELECT id, username, email, email_verified, is_admin, role, staff_role, account_status, created_at FROM users WHERE id = ?").get(userId);
    if (!user) {
      res.status(404).json({ error: "Account not found. Please sign in again." });
      return;
    }
    let profile = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId);
    if (!profile) {
      const now = (/* @__PURE__ */ new Date()).toISOString();
      db.prepare(
        "INSERT OR IGNORE INTO profiles (user_id, display_name, bio, updated_at) VALUES (?, ?, ?, ?)"
      ).run(userId, user.username, "Minimalist digital space on vexra.wtf", now);
      profile = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId);
    }
    if (!profile) {
      res.status(500).json({ error: "Your profile could not be initialized. Please contact support." });
      return;
    }
    const socialLinks = db.prepare("SELECT * FROM social_links WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC").all(userId);
    const customButtons = db.prepare("SELECT * FROM custom_buttons WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC").all(userId);
    const uploadedFiles = db.prepare(
      "SELECT id, category, original_name, mime_type, size_bytes, url, created_at FROM uploaded_files WHERE user_id = ? ORDER BY created_at DESC"
    ).all(userId);
    const badges = getAwardedBadgesForUser(userId);
    res.json({
      user: serializeAuthUser(user),
      profile: serializeProfile(user, profile),
      socialLinks: socialLinks.map(serializeSocialLink),
      customButtons: customButtons.map(serializeCustomButton),
      uploadedFiles,
      badges
    });
  });
  app.put("/api/dashboard/profile", requireAuth, (req, res) => {
    const userId = req.authUser.id;
    const body = req.body ?? {};
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const currentUser = db.prepare("SELECT id, username, email, email_verified, is_admin, role, staff_role, account_status, created_at FROM users WHERE id = ?").get(userId);
    const currentProfile = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId);
    let nextUsername = currentUser.username;
    if (typeof body.username === "string" && body.username.trim().toLowerCase() !== currentUser.username.toLowerCase()) {
      const check = validateUsername(body.username);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
      const conflict = db.prepare("SELECT id FROM users WHERE username = ? AND id != ?").get(check.normalized, userId);
      if (conflict) {
        res.status(409).json({ error: "Username is already taken." });
        return;
      }
      nextUsername = check.normalized;
    }
    const clamp = (val, min, max, fallback) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.round(n)));
    };
    const avatarUrl = body.avatarUrl !== void 0 ? sanitizeUrl(body.avatarUrl, true) : currentProfile.avatar_url;
    const backgroundUrl = body.backgroundUrl !== void 0 ? sanitizeUrl(body.backgroundUrl, true) : currentProfile.background_url;
    const musicUrl = body.musicUrl !== void 0 ? sanitizeUrl(body.musicUrl, true) : currentProfile.music_url;
    const musicCoverUrl = body.musicCoverUrl !== void 0 ? sanitizeUrl(body.musicCoverUrl, true) : currentProfile.music_cover_url;
    const cursorUrl = body.cursorUrl !== void 0 ? sanitizeUrl(body.cursorUrl, true) : currentProfile.cursor_url;
    if (avatarUrl === null || backgroundUrl === null || musicUrl === null || musicCoverUrl === null || cursorUrl === null) {
      res.status(400).json({ error: "One or more media URLs use an unsupported protocol." });
      return;
    }
    const displayName = typeof body.displayName === "string" ? body.displayName.trim().slice(0, 48) : currentProfile.display_name;
    const bio = typeof body.bio === "string" ? body.bio.trim().slice(0, 280) : currentProfile.bio;
    const backgroundType = body.backgroundType === "image" || body.backgroundType === "video" || body.backgroundType === "none" ? body.backgroundType : currentProfile.background_type;
    const backgroundBlur = clamp(body.backgroundBlur, 0, 24, currentProfile.background_blur);
    const backgroundOpacity = clamp(body.backgroundOpacity, 10, 100, currentProfile.background_opacity);
    const musicTitle = typeof body.musicTitle === "string" ? body.musicTitle.trim().slice(0, 80) : currentProfile.music_title;
    const musicArtist = typeof body.musicArtist === "string" ? body.musicArtist.trim().slice(0, 80) : currentProfile.music_artist;
    const musicAutoplay = typeof body.musicAutoplay === "boolean" ? body.musicAutoplay ? 1 : 0 : currentProfile.music_autoplay;
    const musicVisible = typeof body.musicVisible === "boolean" ? body.musicVisible ? 1 : 0 : currentProfile.music_visible;
    const cursorPreset = typeof body.cursorPreset === "string" && ALLOWED_CURSORS.has(body.cursorPreset) ? body.cursorPreset : currentProfile.cursor_preset;
    const cursorTrail = typeof body.cursorTrail === "boolean" ? body.cursorTrail ? 1 : 0 : currentProfile.cursor_trail;
    const fontFamily = typeof body.fontFamily === "string" && ALLOWED_FONTS.has(body.fontFamily) ? body.fontFamily : currentProfile.font_family;
    const accentColor = typeof body.accentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(body.accentColor.trim()) ? body.accentColor.trim().toUpperCase() : currentProfile.accent_color;
    const cardOpacity = clamp(body.cardOpacity, 20, 100, currentProfile.card_opacity);
    const cardBlur = clamp(body.cardBlur, 0, 32, currentProfile.card_blur);
    const cardRadius = clamp(body.cardRadius, 0, 28, currentProfile.card_radius);
    const cardBorderGlow = typeof body.cardBorderGlow === "boolean" ? body.cardBorderGlow ? 1 : 0 : currentProfile.card_border_glow;
    const layoutAlign = body.layoutAlign === "center" || body.layoutAlign === "left" ? body.layoutAlign : currentProfile.layout_align;
    const profileEffect = typeof body.profileEffect === "string" && ALLOWED_EFFECTS.has(body.profileEffect) ? body.profileEffect : currentProfile.profile_effect;
    const clickToEnter = typeof body.clickToEnter === "boolean" ? body.clickToEnter ? 1 : 0 : currentProfile.click_to_enter;
    const enterText = typeof body.enterText === "string" ? body.enterText.trim().slice(0, 40) || "Click to enter" : currentProfile.enter_text;
    const showViews = typeof body.showViews === "boolean" ? body.showViews ? 1 : 0 : currentProfile.show_views;
    const isPublished = typeof body.isPublished === "boolean" ? body.isPublished ? 1 : 0 : currentProfile.is_published;
    db.transaction(() => {
      if (nextUsername !== currentUser.username) {
        db.prepare("UPDATE users SET username = ?, updated_at = ? WHERE id = ?").run(nextUsername, now, userId);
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
    const updatedUser = db.prepare("SELECT id, username, email, email_verified, is_admin, role, staff_role, account_status, created_at FROM users WHERE id = ?").get(userId);
    const updatedProfile = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId);
    res.json({
      user: serializeAuthUser(updatedUser),
      profile: serializeProfile(updatedUser, updatedProfile)
    });
  });
  app.put("/api/dashboard/social-links", requireAuth, (req, res) => {
    const userId = req.authUser.id;
    const links = req.body?.links;
    if (!Array.isArray(links) || links.length > 30) {
      res.status(400).json({ error: "Invalid social links payload." });
      return;
    }
    const existingRows = db.prepare("SELECT id, clicks_count, created_at FROM social_links WHERE user_id = ?").all(userId);
    const existingMap = new Map(existingRows.map((r) => [r.id, r]));
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const sanitized = [];
    for (let i = 0; i < links.length; i++) {
      const item = links[i] ?? {};
      const platform = typeof item.platform === "string" && ALLOWED_PLATFORMS.has(item.platform) ? item.platform : "website";
      const cleanUrl = sanitizeUrl(item.url, false);
      if (!cleanUrl) {
        res.status(400).json({ error: `Invalid URL on social link #${i + 1}. Use https://, http://, or mailto:.` });
        return;
      }
      const existing = typeof item.id === "string" ? existingMap.get(item.id) : void 0;
      sanitized.push({
        id: existing ? existing.id : import_crypto4.default.randomUUID(),
        platform,
        url: cleanUrl,
        label: typeof item.label === "string" ? item.label.trim().slice(0, 48) : "",
        sortOrder: i,
        enabled: item.enabled === false ? 0 : 1,
        clicksCount: existing ? existing.clicks_count : 0,
        createdAt: existing ? existing.created_at : now
      });
    }
    db.transaction(() => {
      db.prepare("DELETE FROM social_links WHERE user_id = ?").run(userId);
      const insert = db.prepare(
        `INSERT INTO social_links (id, user_id, platform, url, label, sort_order, enabled, clicks_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of sanitized) {
        insert.run(s.id, userId, s.platform, s.url, s.label, s.sortOrder, s.enabled, s.clicksCount, s.createdAt);
      }
    })();
    const updated = db.prepare("SELECT * FROM social_links WHERE user_id = ? ORDER BY sort_order ASC").all(userId);
    res.json({ socialLinks: updated.map(serializeSocialLink) });
  });
  app.put("/api/dashboard/custom-buttons", requireAuth, (req, res) => {
    const userId = req.authUser.id;
    const buttons = req.body?.buttons;
    if (!Array.isArray(buttons) || buttons.length > 30) {
      res.status(400).json({ error: "Invalid custom buttons payload." });
      return;
    }
    const existingRows = db.prepare("SELECT id, clicks_count, created_at FROM custom_buttons WHERE user_id = ?").all(userId);
    const existingMap = new Map(existingRows.map((r) => [r.id, r]));
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const sanitized = [];
    for (let i = 0; i < buttons.length; i++) {
      const item = buttons[i] ?? {};
      const title = typeof item.title === "string" ? item.title.trim().slice(0, 60) : "";
      if (!title) {
        res.status(400).json({ error: `Button #${i + 1} requires a title.` });
        return;
      }
      const cleanUrl = sanitizeUrl(item.url, false);
      if (!cleanUrl) {
        res.status(400).json({ error: `Button "${title}" requires a valid http(s) URL.` });
        return;
      }
      const style = item.style === "solid" || item.style === "outline" ? item.style : "glass";
      const existing = typeof item.id === "string" ? existingMap.get(item.id) : void 0;
      sanitized.push({
        id: existing ? existing.id : import_crypto4.default.randomUUID(),
        title,
        subtitle: typeof item.subtitle === "string" ? item.subtitle.trim().slice(0, 80) : "",
        url: cleanUrl,
        icon: typeof item.icon === "string" ? item.icon.trim().slice(0, 24) : "link",
        style,
        sortOrder: i,
        enabled: item.enabled === false ? 0 : 1,
        clicksCount: existing ? existing.clicks_count : 0,
        createdAt: existing ? existing.created_at : now
      });
    }
    db.transaction(() => {
      db.prepare("DELETE FROM custom_buttons WHERE user_id = ?").run(userId);
      const insert = db.prepare(
        `INSERT INTO custom_buttons (id, user_id, title, subtitle, url, icon, style, sort_order, enabled, clicks_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const b of sanitized) {
        insert.run(b.id, userId, b.title, b.subtitle, b.url, b.icon, b.style, b.sortOrder, b.enabled, b.clicksCount, b.createdAt);
      }
    })();
    const updated = db.prepare("SELECT * FROM custom_buttons WHERE user_id = ? ORDER BY sort_order ASC").all(userId);
    res.json({ customButtons: updated.map(serializeCustomButton) });
  });
  app.post("/api/dashboard/upload/:category", uploadLimiter, requireAuth, (req, res) => {
    const category = req.params.category;
    if (!isValidCategory(category)) {
      res.status(400).json({ error: "Invalid upload category." });
      return;
    }
    const upload = createUploadMiddleware(category).single("file");
    upload(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || "Upload failed." });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: "No file uploaded." });
        return;
      }
      const userId = req.authUser.id;
      const url = `/uploads/${category}/${file.filename}`;
      const fileId = import_crypto4.default.randomUUID();
      const now = (/* @__PURE__ */ new Date()).toISOString();
      db.prepare(
        `INSERT INTO uploaded_files (id, user_id, category, filename, original_name, mime_type, size_bytes, url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(fileId, userId, category, file.filename, file.originalname.slice(0, 120), file.mimetype, file.size, url, now);
      const applyToProfile = req.query.apply !== "false";
      if (applyToProfile) {
        if (category === "avatar") {
          db.prepare("UPDATE profiles SET avatar_url = ?, updated_at = ? WHERE user_id = ?").run(url, now, userId);
        } else if (category === "background") {
          const bgType = file.mimetype.startsWith("video/") ? "video" : "image";
          db.prepare("UPDATE profiles SET background_url = ?, background_type = ?, updated_at = ? WHERE user_id = ?").run(
            url,
            bgType,
            now,
            userId
          );
        } else if (category === "music") {
          const cleanTitle = import_path4.default.basename(file.originalname, import_path4.default.extname(file.originalname)).slice(0, 80);
          db.prepare(
            `UPDATE profiles
             SET music_url = ?,
                 music_title = CASE WHEN music_title = '' THEN ? ELSE music_title END,
                 updated_at = ?
             WHERE user_id = ?`
          ).run(url, cleanTitle, now, userId);
        } else if (category === "music_cover") {
          db.prepare("UPDATE profiles SET music_cover_url = ?, updated_at = ? WHERE user_id = ?").run(url, now, userId);
        } else if (category === "cursor") {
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
          createdAt: now
        },
        url
      });
    });
  });
  app.delete("/api/dashboard/files/:id", requireAuth, (req, res) => {
    const userId = req.authUser.id;
    const row = db.prepare("SELECT id, url FROM uploaded_files WHERE id = ? AND user_id = ?").get(req.params.id, userId);
    if (!row) {
      res.status(404).json({ error: "File not found." });
      return;
    }
    deleteUploadedFileByUrl(row.url);
    db.prepare("DELETE FROM uploaded_files WHERE id = ?").run(row.id);
    res.json({ success: true });
  });
  app.get("/api/dashboard/analytics", requireAuth, (req, res) => {
    const userId = req.authUser.id;
    const rangeParam = String(req.query.range || "7d");
    const days = rangeParam === "30d" ? 30 : rangeParam === "all" ? 90 : 7;
    const sinceDate = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1e3);
    sinceDate.setUTCHours(0, 0, 0, 0);
    const sinceIso = sinceDate.toISOString();
    const profile = db.prepare("SELECT views_count FROM profiles WHERE user_id = ?").get(userId);
    const socialLinks = db.prepare("SELECT id, platform, label, url, clicks_count FROM social_links WHERE user_id = ? ORDER BY clicks_count DESC").all(userId);
    const customButtons = db.prepare("SELECT id, title, url, clicks_count FROM custom_buttons WHERE user_id = ? ORDER BY clicks_count DESC").all(userId);
    const totalClicksRow = db.prepare(
      `SELECT COUNT(*) AS count FROM analytics_events
         WHERE user_id = ? AND event_type IN ('social_click', 'button_click')`
    ).get(userId);
    const periodViewsRow = db.prepare(
      `SELECT COUNT(*) AS count FROM analytics_events
         WHERE user_id = ? AND event_type = 'view' AND created_at >= ?`
    ).get(userId, sinceIso);
    const periodClicksRow = db.prepare(
      `SELECT COUNT(*) AS count FROM analytics_events
         WHERE user_id = ? AND event_type IN ('social_click', 'button_click') AND created_at >= ?`
    ).get(userId, sinceIso);
    const dailyRows = db.prepare(
      `SELECT substr(created_at, 1, 10) AS day,
                SUM(CASE WHEN event_type = 'view' THEN 1 ELSE 0 END) AS views,
                SUM(CASE WHEN event_type IN ('social_click', 'button_click') THEN 1 ELSE 0 END) AS clicks
         FROM analytics_events
         WHERE user_id = ? AND created_at >= ?
         GROUP BY day
         ORDER BY day ASC`
    ).all(userId, sinceIso);
    const dailyMap = new Map(dailyRows.map((r) => [r.day, r]));
    const series = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(sinceDate.getTime() + i * 24 * 60 * 60 * 1e3);
      const key = d.toISOString().slice(0, 10);
      const found = dailyMap.get(key);
      series.push({
        date: key,
        views: found ? found.views : 0,
        clicks: found ? found.clicks : 0
      });
    }
    const deviceRows = db.prepare(
      `SELECT device_type AS device, COUNT(*) AS count
         FROM analytics_events
         WHERE user_id = ? AND event_type = 'view' AND created_at >= ?
         GROUP BY device_type`
    ).all(userId, sinceIso);
    const referrerRows = db.prepare(
      `SELECT referrer, COUNT(*) AS count
         FROM analytics_events
         WHERE user_id = ? AND event_type = 'view' AND created_at >= ?
         GROUP BY referrer
         ORDER BY count DESC
         LIMIT 8`
    ).all(userId, sinceIso);
    const recentEvents = db.prepare(
      `SELECT id, event_type AS eventType, target_label AS targetLabel, referrer, device_type AS deviceType, created_at AS createdAt
         FROM analytics_events
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 20`
    ).all(userId);
    const totalViews = profile.views_count;
    const totalClicks = totalClicksRow.count;
    const ctr = totalViews > 0 ? Number((totalClicks / totalViews * 100).toFixed(1)) : 0;
    const topTargets = [
      ...socialLinks.map((l) => ({
        id: l.id,
        type: "social",
        name: l.label || l.platform,
        url: l.url,
        clicks: l.clicks_count
      })),
      ...customButtons.map((b) => ({
        id: b.id,
        type: "button",
        name: b.title,
        url: b.url,
        clicks: b.clicks_count
      }))
    ].sort((a, b) => b.clicks - a.clicks);
    res.json({
      range: rangeParam,
      summary: {
        totalViews,
        totalClicks,
        ctr,
        periodViews: periodViewsRow.count,
        periodClicks: periodClicksRow.count
      },
      series,
      topTargets,
      devices: deviceRows,
      referrers: referrerRows,
      recentEvents
    });
  });
  app.get("/api/dashboard/export", requireAuth, (req, res) => {
    const userId = req.authUser.id;
    refreshExpiredPremiumIfNeeded(userId);
    const user = db.prepare("SELECT username, email_verified, created_at FROM users WHERE id = ?").get(userId);
    const profile = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId);
    const socialLinks = db.prepare("SELECT * FROM social_links WHERE user_id = ? ORDER BY sort_order ASC").all(userId);
    const customButtons = db.prepare("SELECT * FROM custom_buttons WHERE user_id = ? ORDER BY sort_order ASC").all(userId);
    const badges = getAwardedBadgesForUser(userId);
    res.json({
      exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
      profile: serializeProfile(user, profile),
      socialLinks: socialLinks.map(serializeSocialLink),
      customButtons: customButtons.map(serializeCustomButton),
      badges
    });
  });
  app.get("/api/badges", requireAuth, (req, res) => {
    const userId = req.authUser.id;
    refreshExpiredPremiumIfNeeded(userId);
    const userRow = db.prepare(
      `SELECT staff_role, helper_eligible, has_premium, premium_expires_at, creator_verified, donated_eur, gifted_count, has_image_host
         FROM users WHERE id = ?`
    ).get(userId);
    const allBadges = db.prepare("SELECT * FROM badges ORDER BY sort_order ASC, created_at ASC").all();
    const earnedRows = db.prepare("SELECT badge_id, awarded_at FROM user_badges WHERE user_id = ?").all(userId);
    const earnedMap = new Map(earnedRows.map((r) => [r.badge_id, r.awarded_at]));
    const reqRows = db.prepare(
      `SELECT badge_id, status, amount_eur, recipient_username, gift_product, updated_at
         FROM badge_requests
         WHERE user_id = ?
         ORDER BY created_at DESC`
    ).all(userId);
    const latestRequestByBadge = /* @__PURE__ */ new Map();
    for (const r of reqRows) {
      if (!latestRequestByBadge.has(r.badge_id)) {
        latestRequestByBadge.set(r.badge_id, {
          status: r.status,
          amountEur: Number(r.amount_eur || 0),
          recipientUsername: r.recipient_username,
          giftProduct: r.gift_product,
          updatedAt: r.updated_at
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
          requestStatus: awardedAt ? "confirmed" : latestReq?.status || "none",
          latestRequest: latestReq || null
        };
      })
    });
  });
  async function handleCreateStripeCheckout(req, res, forcedProduct) {
    const body = req.body ?? {};
    if (body.priceId !== void 0 || body.price !== void 0 || body.amount !== void 0 || body.unitAmount !== void 0 || body.userId !== void 0 || body.vexraUserId !== void 0 || body.metadata !== void 0 || body.successUrl !== void 0 || body.cancelUrl !== void 0) {
      res.status(400).json({ error: "Client-controlled prices, Price IDs, user IDs, or URLs are not permitted." });
      return;
    }
    const product = forcedProduct ?? normalizePaidStripeProduct(body.product);
    if (!product) {
      res.status(400).json({ error: "Unsupported product identifier. Supported products: premium, image-host." });
      return;
    }
    const missingVars = [];
    if (!config.stripeSecretKey) missingVars.push("STRIPE_SECRET_KEY");
    if (!config.frontendUrl) missingVars.push("FRONTEND_URL");
    const serverPriceId = product === "premium" ? config.stripePricePremium : config.stripePriceImageHost;
    if (!serverPriceId) {
      missingVars.push(product === "premium" ? "STRIPE_PRICE_PREMIUM" : "STRIPE_PRICE_IMAGE_HOST");
    }
    if (missingVars.length > 0) {
      res.status(503).json({
        error: `Missing required Stripe configuration: ${missingVars.join(", ")}`
      });
      return;
    }
    const userId = req.authUser.id;
    const badgeId = product;
    const alreadyEarned = db.prepare("SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?").get(userId, badgeId);
    if (alreadyEarned) {
      res.status(409).json({
        error: `You have already unlocked the ${product === "premium" ? "Premium" : "Image Host"} badge.`
      });
      return;
    }
    const stripe = getStripeClient();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const requestType = product === "premium" ? "premium_purchase" : "image_host_purchase";
    const existingPending = db.prepare("SELECT id FROM badge_requests WHERE user_id = ? AND badge_id = ? AND status = 'pending'").get(userId, badgeId);
    const requestId = existingPending?.id || import_crypto4.default.randomUUID();
    try {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        client_reference_id: userId,
        customer_email: req.authUser.email,
        line_items: [{ price: serverPriceId, quantity: 1 }],
        success_url: `${config.frontendUrl}/dashboard?tab=badges&checkout=success`,
        cancel_url: `${config.frontendUrl}/dashboard?tab=badges&checkout=cancelled`,
        metadata: {
          vexraUserId: userId,
          userId,
          product,
          badgeId,
          requestId
        }
      });
      if (!session.url) {
        res.status(502).json({ error: "Stripe Checkout session did not return a redirect URL." });
        return;
      }
      if (existingPending) {
        db.prepare("UPDATE badge_requests SET stripe_session_id = ?, updated_at = ? WHERE id = ?").run(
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
      res.status(502).json({ error: "Unable to create Stripe Checkout session." });
    }
  }
  app.post("/api/stripe/checkout", checkoutLimiter, requireAuth, async (req, res) => {
    await handleCreateStripeCheckout(req, res);
  });
  app.post("/api/stripe/checkout/premium", checkoutLimiter, requireAuth, async (req, res) => {
    await handleCreateStripeCheckout(req, res, "premium");
  });
  app.post("/api/stripe/checkout/image-host", checkoutLimiter, requireAuth, async (req, res) => {
    await handleCreateStripeCheckout(req, res, "image-host");
  });
  app.post("/api/badges/:id/action", authLimiter, requireAuth, async (req, res) => {
    const idCheck = validateBadgeId(req.params.id);
    if (!idCheck.valid) {
      res.status(400).json({ error: "Invalid badge identifier." });
      return;
    }
    const badge = db.prepare("SELECT * FROM badges WHERE id = ?").get(idCheck.normalized);
    if (!badge) {
      res.status(404).json({ error: "Badge not found." });
      return;
    }
    if (!badge.action_label) {
      res.status(400).json({
        error: `The ${badge.name} badge cannot be requested manually. ${badge.award_text || "Assigned automatically by role."}`
      });
      return;
    }
    if (badge.award_rule === "premium_purchase") {
      await handleCreateStripeCheckout(req, res, "premium");
      return;
    }
    if (badge.award_rule === "image_host_purchase") {
      await handleCreateStripeCheckout(req, res, "image-host");
      return;
    }
    const userId = req.authUser.id;
    const alreadyEarned = db.prepare("SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?").get(userId, badge.id);
    if (alreadyEarned && badge.award_rule !== "donor_threshold" && badge.award_rule !== "gift_confirmation") {
      res.status(409).json({ error: `You have already unlocked the ${badge.name} badge.` });
      return;
    }
    const existingPending = db.prepare("SELECT id, stripe_session_id FROM badge_requests WHERE user_id = ? AND badge_id = ? AND status = 'pending'").get(userId, badge.id);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const notes = typeof req.body?.notes === "string" ? req.body.notes.trim().slice(0, 300) : "";
    if (badge.award_rule === "helper_eligibility") {
      if (!config.discordUrl) {
        res.status(503).json({ error: "Missing required configuration: DISCORD_URL" });
        return;
      }
      if (!existingPending) {
        db.prepare(
          `INSERT INTO badge_requests (id, user_id, badge_id, request_type, notes, status, created_at, updated_at)
           VALUES (?, ?, ?, 'helper_eligibility', ?, 'pending', ?, ?)`
        ).run(import_crypto4.default.randomUUID(), userId, badge.id, notes, now, now);
      }
      res.json({
        status: "pending",
        actionUrl: config.discordUrl,
        message: "Your Helper eligibility check has been submitted. The Helper badge will be awarded automatically once verified."
      });
      return;
    }
    if (badge.award_rule === "verified_approval") {
      if (existingPending) {
        res.json({
          status: "pending",
          message: "Your verification request is already pending review. The Verified badge will be awarded automatically after approval."
        });
        return;
      }
      db.prepare(
        `INSERT INTO badge_requests (id, user_id, badge_id, request_type, notes, status, created_at, updated_at)
         VALUES (?, ?, ?, 'verified_approval', ?, 'pending', ?, ?)`
      ).run(import_crypto4.default.randomUUID(), userId, badge.id, notes, now, now);
      res.status(201).json({
        status: "pending",
        message: "Verification request submitted. The Verified badge will be awarded automatically after verification approval."
      });
      return;
    }
    if (badge.award_rule === "donor_threshold") {
      const rawAmount = req.body?.amountEur !== void 0 ? Number(req.body.amountEur) : 10;
      if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 1e4) {
        res.status(400).json({ error: "Please enter a valid donation amount between \u20AC1 and \u20AC10,000." });
        return;
      }
      const amountEur = Math.round(rawAmount * 100) / 100;
      db.prepare(
        `INSERT INTO badge_requests (id, user_id, badge_id, request_type, amount_eur, notes, status, created_at, updated_at)
         VALUES (?, ?, ?, 'donor_threshold', ?, ?, 'pending', ?, ?)`
      ).run(import_crypto4.default.randomUUID(), userId, badge.id, amountEur, notes, now, now);
      res.status(201).json({
        status: "pending",
        message: `Donation of \u20AC${amountEur.toFixed(2)} recorded and awaiting confirmation. The Donor badge is awarded automatically once confirmed donations total at least \u20AC10.`
      });
      return;
    }
    if (badge.award_rule === "gift_confirmation") {
      const recipientCheck = validateUsername(req.body?.recipientUsername);
      if (!recipientCheck.valid) {
        res.status(400).json({ error: "Please enter a valid recipient username." });
        return;
      }
      if (recipientCheck.normalized === req.authUser.username.toLowerCase()) {
        res.status(400).json({ error: "Please enter another user account to send a gift." });
        return;
      }
      const recipient = db.prepare("SELECT id, username FROM users WHERE username = ?").get(recipientCheck.normalized);
      if (!recipient) {
        res.status(404).json({ error: `User @${recipientCheck.normalized} was not found.` });
        return;
      }
      const rawProduct = typeof req.body?.giftProduct === "string" ? req.body.giftProduct.trim().toLowerCase() : "premium";
      const giftProduct = rawProduct === "image-host" ? "image-host" : "premium";
      db.prepare(
        `INSERT INTO badge_requests (id, user_id, badge_id, request_type, recipient_username, gift_product, notes, status, created_at, updated_at)
         VALUES (?, ?, ?, 'gift_confirmation', ?, ?, ?, 'pending', ?, ?)`
      ).run(import_crypto4.default.randomUUID(), userId, badge.id, recipient.username, giftProduct, notes, now, now);
      res.status(201).json({
        status: "pending",
        message: `Gift order for @${recipient.username} recorded and awaiting confirmation. The Gifter badge will be awarded automatically after gift confirmation.`
      });
      return;
    }
    if (existingPending) {
      res.json({
        status: "pending",
        message: `Your request for ${badge.name} is already pending review.`
      });
      return;
    }
    db.prepare(
      `INSERT INTO badge_requests (id, user_id, badge_id, request_type, notes, status, created_at, updated_at)
       VALUES (?, ?, ?, 'manual', ?, 'pending', ?, ?)`
    ).run(import_crypto4.default.randomUUID(), userId, badge.id, notes, now, now);
    res.status(201).json({
      status: "pending",
      message: `Request submitted for ${badge.name}.`
    });
  });
  app.post("/api/webhooks/payment", (req, res) => {
    const secret = config.paymentWebhookSecret;
    if (!secret) {
      res.status(503).json({ error: "Payment webhook secret is not configured." });
      return;
    }
    const provided = String(req.get("x-webhook-secret") || "");
    const expectedBuf = Buffer.from(secret);
    const providedBuf = Buffer.from(provided);
    if (expectedBuf.length !== providedBuf.length || !import_crypto4.default.timingSafeEqual(expectedBuf, providedBuf)) {
      res.status(401).json({ error: "Invalid webhook signature." });
      return;
    }
    const { requestId, userId, eventType, amountEur, recipientUsername, giftProduct } = req.body ?? {};
    const now = (/* @__PURE__ */ new Date()).toISOString();
    let targetUserId = typeof userId === "string" ? userId.trim() : "";
    let awarded = [];
    try {
      db.transaction(() => {
        if (typeof requestId === "string" && requestId.trim()) {
          const reqRow = db.prepare("SELECT * FROM badge_requests WHERE id = ?").get(requestId.trim());
          if (!reqRow) {
            throw new Error("Request not found.");
          }
          if (reqRow.status === "confirmed") {
            targetUserId = reqRow.user_id;
            return;
          }
          targetUserId = reqRow.user_id;
          db.prepare(
            "UPDATE badge_requests SET status = 'confirmed', reviewed_by = 'webhook', reviewed_at = ?, updated_at = ? WHERE id = ?"
          ).run(now, now, reqRow.id);
          if (reqRow.request_type === "premium_purchase") {
            db.prepare("UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?").run(now, reqRow.user_id);
          } else if (reqRow.request_type === "image_host_purchase") {
            db.prepare("UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?").run(now, reqRow.user_id);
          } else if (reqRow.request_type === "donor_threshold") {
            db.prepare("UPDATE users SET donated_eur = donated_eur + ?, updated_at = ? WHERE id = ?").run(
              Number(reqRow.amount_eur || 0),
              now,
              reqRow.user_id
            );
          } else if (reqRow.request_type === "gift_confirmation") {
            db.prepare("UPDATE users SET gifted_count = gifted_count + 1, updated_at = ? WHERE id = ?").run(
              now,
              reqRow.user_id
            );
            if (reqRow.recipient_username) {
              const rec = db.prepare("SELECT id FROM users WHERE username = ?").get(reqRow.recipient_username);
              if (rec) {
                if (reqRow.gift_product === "image-host") {
                  db.prepare("UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?").run(now, rec.id);
                } else {
                  db.prepare("UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?").run(now, rec.id);
                }
                syncAutomaticBadgesForUser(rec.id, "webhook");
              }
            }
          } else if (reqRow.request_type === "verified_approval") {
            db.prepare("UPDATE users SET creator_verified = 1, updated_at = ? WHERE id = ?").run(now, reqRow.user_id);
          } else if (reqRow.request_type === "helper_eligibility") {
            db.prepare("UPDATE users SET helper_eligible = 1, updated_at = ? WHERE id = ?").run(now, reqRow.user_id);
          }
          awarded = syncAutomaticBadgesForUser(reqRow.user_id, "webhook");
          return;
        }
        if (!targetUserId) {
          throw new Error("userId or requestId is required.");
        }
        const userExists = db.prepare("SELECT id FROM users WHERE id = ?").get(targetUserId);
        if (!userExists) {
          throw new Error("Target user not found.");
        }
        if (eventType === "premium") {
          db.prepare("UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?").run(now, targetUserId);
        } else if (eventType === "image_host") {
          db.prepare("UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?").run(now, targetUserId);
        } else if (eventType === "verified") {
          db.prepare("UPDATE users SET creator_verified = 1, updated_at = ? WHERE id = ?").run(now, targetUserId);
        } else if (eventType === "helper") {
          db.prepare("UPDATE users SET helper_eligible = 1, updated_at = ? WHERE id = ?").run(now, targetUserId);
        } else if (eventType === "donation") {
          const amt = Number(amountEur || 0);
          if (!Number.isFinite(amt) || amt <= 0) throw new Error("Valid positive amountEur is required.");
          db.prepare("UPDATE users SET donated_eur = donated_eur + ?, updated_at = ? WHERE id = ?").run(
            amt,
            now,
            targetUserId
          );
        } else if (eventType === "gift") {
          db.prepare("UPDATE users SET gifted_count = gifted_count + 1, updated_at = ? WHERE id = ?").run(
            now,
            targetUserId
          );
          if (typeof recipientUsername === "string" && recipientUsername.trim()) {
            const rec = db.prepare("SELECT id FROM users WHERE username = ?").get(recipientUsername.trim().toLowerCase());
            if (rec) {
              if (giftProduct === "image-host") {
                db.prepare("UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?").run(now, rec.id);
              } else {
                db.prepare("UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?").run(now, rec.id);
              }
              syncAutomaticBadgesForUser(rec.id, "webhook");
            }
          }
        } else {
          throw new Error("Unsupported eventType.");
        }
        awarded = syncAutomaticBadgesForUser(targetUserId, "webhook");
      })();
      res.json({ success: true, awardedBadges: awarded });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Unable to process payment webhook." });
    }
  });
  app.get("/api/admin/status", requireAuth, (req, res) => {
    const adminCountRow = db.prepare("SELECT COUNT(*) AS count FROM users WHERE is_admin = 1 OR role IN ('owner', 'admin')").get();
    const canClaimFirstAdmin = !req.authUser.isAdmin && adminCountRow.count === 0 && config.adminEmails.length === 0;
    res.json({
      isAdmin: req.authUser.isAdmin,
      role: req.authUser.role,
      canClaimFirstAdmin
    });
  });
  app.post("/api/admin/claim", authLimiter, requireAuth, (req, res) => {
    if (config.adminEmails.length > 0) {
      res.status(403).json({ error: "Administrator accounts are managed by server configuration." });
      return;
    }
    let claimed = false;
    db.transaction(() => {
      const adminCountRow = db.prepare("SELECT COUNT(*) AS count FROM users WHERE is_admin = 1 OR role IN ('owner', 'admin')").get();
      if (adminCountRow.count > 0) {
        return;
      }
      db.prepare("UPDATE users SET is_admin = 1, role = 'owner', updated_at = ? WHERE id = ?").run(
        (/* @__PURE__ */ new Date()).toISOString(),
        req.authUser.id
      );
      recordAuditLog({
        action: "owner_claimed",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: "owner"
        },
        targetUserId: req.authUser.id,
        targetUsername: req.authUser.username,
        reason: "Initial owner account claim"
      });
      claimed = true;
    })();
    if (!claimed && !req.authUser.isAdmin) {
      res.status(403).json({ error: "An administrator account already exists." });
      return;
    }
    const row = db.prepare("SELECT id, username, email, email_verified, is_admin, role, staff_role, account_status, created_at FROM users WHERE id = ?").get(req.authUser.id);
    res.json({
      user: serializeAuthUser(row)
    });
  });
  function sanitizeContentLinkUrl(raw) {
    if (raw === void 0 || raw === null || raw === "") return "";
    if (typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("..") && !/[\s<>"'`]/.test(trimmed)) {
      return trimmed.slice(0, 240);
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.toString().slice(0, 240);
      }
      return null;
    } catch {
      return null;
    }
  }
  function findTargetUserByIdOrIdentifier(userId, identifier) {
    const cleanId = typeof userId === "string" ? userId.trim() : "";
    if (cleanId) {
      return db.prepare("SELECT * FROM users WHERE id = ?").get(cleanId);
    }
    const cleanIdent = typeof identifier === "string" ? identifier.trim().toLowerCase().replace(/^@/, "") : "";
    if (!cleanIdent) return void 0;
    const byUsername = db.prepare("SELECT * FROM users WHERE username = ?").get(cleanIdent);
    if (byUsername) {
      return byUsername;
    }
    const byEmail = db.prepare("SELECT * FROM users WHERE email = ?").get(cleanIdent);
    if (byEmail && isProtectedAdminIdentity(byEmail)) {
      return void 0;
    }
    return byEmail;
  }
  function computePremiumExpiry(duration) {
    const raw = typeof duration === "number" ? String(duration) : typeof duration === "string" ? duration.trim().toLowerCase() : "";
    if (raw === "7" || raw === "30" || raw === "90") {
      const days = Number(raw);
      return {
        valid: true,
        label: `${days} days`,
        durationDays: days,
        expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1e3).toISOString()
      };
    }
    if (raw === "permanent" || raw === "lifetime") {
      return {
        valid: true,
        label: "permanent",
        durationDays: null,
        expiresAt: null
      };
    }
    return { valid: false, label: "", durationDays: null, expiresAt: null };
  }
  const aiChatLimiter = (0, import_express_rate_limit.default)({
    windowMs: 10 * 60 * 1e3,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "AI chat limit reached. Please try again shortly." }
  });
  app.post("/api/admin/ai-chat", requireOwner, aiChatLimiter, async (req, res) => {
    const apiKey = config.geminiApiKey;
    if (!apiKey) {
      res.status(503).json({ error: "Gemini is not configured. Add GEMINI_API_KEY to the backend environment." });
      return;
    }
    const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
    const contents = messages.filter((item) => item && (item.role === "user" || item.role === "model") && typeof item.text === "string").map((item) => ({ role: item.role, parts: [{ text: item.text.slice(0, 4e3) }] }));
    if (!contents.length || contents[contents.length - 1].role !== "user") {
      res.status(400).json({ error: "Send a message to start the conversation." });
      return;
    }
    try {
      const ai = new import_genai.GoogleGenAI({ apiKey });
      const result = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents,
        config: {
          systemInstruction: "You are VEXRA AI, an assistant for the owner of the VEXRA website and admin panel. Help plan features, explain implementation options, review requirements, and provide practical code guidance. Be concise, accurate, and security-conscious. Never claim you changed or deployed website code: this chat currently provides guidance only. Do not request or reveal API keys, passwords, session tokens, or private user data. Prefer minimal changes that preserve existing VEXRA functionality. When a request is ambiguous, ask one focused question.",
          maxOutputTokens: 1400
        }
      });
      res.json({ text: result.text || "I could not generate a response. Please try again." });
    } catch (error) {
      console.error("[vexra-ai-chat] Gemini request failed:", error);
      res.status(502).json({ error: "Gemini could not answer right now. Please try again." });
    }
  });
  app.get("/api/admin/overview", requireAdmin, (_req, res) => {
    refreshExpiredPremiumIfNeeded();
    const metricsRow = db.prepare(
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
    ).get();
    const viewsRow = db.prepare("SELECT COALESCE(SUM(views_count), 0) AS total_views FROM profiles").get();
    const giveawayRow = db.prepare("SELECT COUNT(*) AS count FROM giveaway_winners").get();
    const contentRow = db.prepare("SELECT COUNT(*) AS count FROM site_contents WHERE is_active = 1").get();
    const auditRow = db.prepare("SELECT COUNT(*) AS count FROM audit_logs").get();
    const recentActivity = db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 12").all();
    const recentUsers = db.prepare(
      `SELECT u.id, u.username, u.email, u.role, u.is_admin, u.staff_role, u.account_status,
                u.has_premium, u.premium_expires_at, u.created_at,
                COALESCE(p.display_name, u.username) AS display_name,
                COALESCE(p.avatar_url, '') AS avatar_url
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         ORDER BY u.created_at DESC
         LIMIT 8`
    ).all();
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
        auditLogCount: Number(auditRow.count || 0)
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
        createdAt: log.created_at
      })),
      recentUsers: recentUsers.map((u) => ({
        id: u.id,
        username: u.username,
        ...isProtectedAdminIdentity(u) ? {} : { email: u.email },
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        role: resolveUserRole(u),
        accountStatus: u.account_status === "suspended" ? "suspended" : "active",
        hasPremium: Boolean(u.has_premium),
        premiumExpiresAt: u.premium_expires_at || null,
        createdAt: u.created_at
      }))
    });
  });
  app.patch("/api/admin/users/:userId/role", requireAdmin, (req, res) => {
    const userId = String(req.params.userId || "").trim();
    const nextRole = typeof req.body?.role === "string" ? req.body.role.trim().toLowerCase() : "";
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 300) : "";
    if (nextRole !== "owner" && nextRole !== "admin" && nextRole !== "staff" && nextRole !== "user") {
      res.status(400).json({ error: "Valid role required: owner, admin, staff, or user." });
      return;
    }
    const target = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (!target) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    const currentTargetRole = resolveUserRole(target);
    const actorRole = req.authUser.role;
    if (actorRole !== "owner") {
      if (currentTargetRole === "owner" || currentTargetRole === "admin") {
        res.status(403).json({ error: "Only an Owner can modify Owner or Admin roles." });
        return;
      }
      if (nextRole === "owner" || nextRole === "admin") {
        res.status(403).json({ error: "Only an Owner can assign Owner or Admin roles." });
        return;
      }
    }
    if (currentTargetRole === "owner" && nextRole !== "owner") {
      if (config.adminEmails.indexOf((target.email || "").toLowerCase()) === 0) {
        res.status(403).json({ error: "The primary Owner configured by server policy cannot be demoted." });
        return;
      }
      const remainingActiveOwners = getActiveOwnerUsers().filter((o) => o.id !== target.id).length;
      if (remainingActiveOwners === 0) {
        res.status(400).json({
          error: target.id === req.authUser.id ? "You cannot demote the sole Owner account." : "At least one Owner account must remain."
        });
        return;
      }
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const isAdminFlag = nextRole === "owner" || nextRole === "admin" ? 1 : 0;
    const isStaffFlag = nextRole === "staff" ? 1 : 0;
    db.transaction(() => {
      db.prepare("UPDATE users SET role = ?, is_admin = ?, staff_role = ?, updated_at = ? WHERE id = ?").run(
        nextRole,
        isAdminFlag,
        isStaffFlag,
        now,
        target.id
      );
      if (nextRole === "staff") {
        syncAutomaticBadgesForUser(target.id, req.authUser.id);
      } else {
        db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = 'staff'").run(target.id);
      }
      recordAuditLog({
        action: "user_role_updated",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: actorRole
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: reason || `Role changed from ${currentTargetRole} to ${nextRole}`,
        metadata: { previousRole: currentTargetRole, nextRole }
      });
    })();
    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(target.id);
    const serializedUpdated = serializeAuthUser(updated);
    const { email: updatedEmail, ...safeUpdatedUser } = serializedUpdated;
    res.json({
      success: true,
      user: {
        ...safeUpdatedUser,
        ...isProtectedAdminIdentity(updated) ? {} : { email: updatedEmail },
        entitlements: serializeEntitlements(updated),
        badges: getAwardedBadgesForUser(target.id)
      }
    });
  });
  app.patch("/api/admin/users/:userId/status", requireAdmin, (req, res) => {
    const userId = String(req.params.userId || "").trim();
    const nextStatus = typeof req.body?.status === "string" ? req.body.status.trim().toLowerCase() : "";
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 300) : "";
    if (nextStatus !== "active" && nextStatus !== "suspended") {
      res.status(400).json({ error: "Valid account status required: active or suspended." });
      return;
    }
    const target = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (!target) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    if (target.id === req.authUser.id) {
      res.status(400).json({ error: "You cannot suspend your own account." });
      return;
    }
    const targetRole = resolveUserRole(target);
    if (req.authUser.role !== "owner" && (targetRole === "owner" || targetRole === "admin")) {
      res.status(403).json({ error: "Only an Owner can change the status of Owner or Admin accounts." });
      return;
    }
    if (nextStatus === "suspended" && targetRole === "owner") {
      if (config.adminEmails.indexOf((target.email || "").toLowerCase()) === 0) {
        res.status(403).json({ error: "The primary Owner configured by server policy cannot be suspended." });
        return;
      }
      const remainingActiveOwners = getActiveOwnerUsers().filter((o) => o.id !== target.id).length;
      if (remainingActiveOwners === 0) {
        res.status(400).json({ error: "Cannot suspend the sole active Owner account." });
        return;
      }
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const storedReason = nextStatus === "suspended" ? reason || "Suspended by administrator" : "";
    db.transaction(() => {
      db.prepare("UPDATE users SET account_status = ?, status_reason = ?, updated_at = ? WHERE id = ?").run(
        nextStatus,
        storedReason,
        now,
        target.id
      );
      if (nextStatus === "suspended") {
        db.prepare("DELETE FROM sessions WHERE user_id = ?").run(target.id);
      }
      recordAuditLog({
        action: nextStatus === "suspended" ? "user_suspended" : "user_activated",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: storedReason || "Account restored to active status"
      });
    })();
    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(target.id);
    res.json({
      success: true,
      userId: updated.id,
      accountStatus: updated.account_status,
      statusReason: updated.status_reason
    });
  });
  app.get("/api/admin/staff", requireAdmin, (_req, res) => {
    const staffRows = db.prepare(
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
    ).all();
    res.json({
      members: staffRows.map((u) => ({
        id: u.id,
        username: u.username,
        ...isProtectedAdminIdentity(u) ? {} : { email: u.email },
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        role: resolveUserRole(u),
        accountStatus: u.account_status === "suspended" ? "suspended" : "active",
        staffBadgeAwarded: getAwardedBadgesForUser(u.id).some((b) => b.id === "staff"),
        createdAt: u.created_at,
        updatedAt: u.updated_at
      }))
    });
  });
  app.post("/api/admin/staff", requireAdmin, (req, res) => {
    const target = findTargetUserByIdOrIdentifier(req.body?.userId, req.body?.identifier);
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 300) : "";
    if (!target) {
      res.status(404).json({ error: "User not found. Enter an exact username or email address." });
      return;
    }
    const currentRole = resolveUserRole(target);
    if (currentRole === "owner" || currentRole === "admin") {
      res.status(400).json({ error: `@${target.username} already holds ${currentRole} privileges and cannot be downgraded via Staff management.` });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.transaction(() => {
      db.prepare("UPDATE users SET role = 'staff', staff_role = 1, updated_at = ? WHERE id = ?").run(now, target.id);
      syncAutomaticBadgesForUser(target.id, req.authUser.id);
      recordAuditLog({
        action: "staff_added",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: reason || "Assigned Staff role"
      });
    })();
    res.status(201).json({
      success: true,
      message: `@${target.username} is now a Staff member.`
    });
  });
  app.delete("/api/admin/staff/:userId", requireAdmin, (req, res) => {
    const userId = String(req.params.userId || "").trim();
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 300) : "";
    const target = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (!target) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    const currentRole = resolveUserRole(target);
    if (currentRole === "owner" || currentRole === "admin") {
      res.status(403).json({ error: "Owner and Admin accounts cannot be removed via Staff management." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.transaction(() => {
      db.prepare("UPDATE users SET role = 'user', staff_role = 0, updated_at = ? WHERE id = ?").run(now, target.id);
      db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = 'staff'").run(target.id);
      recordAuditLog({
        action: "staff_removed",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: reason || "Removed Staff role"
      });
    })();
    res.json({
      success: true,
      message: `Removed Staff role from @${target.username}.`
    });
  });
  app.get("/api/admin/premium", requireAdmin, (_req, res) => {
    refreshExpiredPremiumIfNeeded();
    const rows = db.prepare(
      `SELECT u.id, u.username, u.email, u.role, u.is_admin, u.staff_role, u.account_status,
                u.has_premium, u.premium_expires_at, u.updated_at, u.created_at,
                COALESCE(p.display_name, u.username) AS display_name,
                COALESCE(p.avatar_url, '') AS avatar_url
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.has_premium = 1
         ORDER BY CASE WHEN u.premium_expires_at IS NULL OR u.premium_expires_at = '' THEN 0 ELSE 1 END ASC,
                  u.premium_expires_at ASC, u.updated_at DESC`
    ).all();
    res.json({
      members: rows.map((u) => ({
        id: u.id,
        username: u.username,
        ...isProtectedAdminIdentity(u) ? {} : { email: u.email },
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        role: resolveUserRole(u),
        accountStatus: u.account_status === "suspended" ? "suspended" : "active",
        hasPremium: Boolean(u.has_premium),
        premiumExpiresAt: u.premium_expires_at || null,
        isPermanent: !u.premium_expires_at,
        updatedAt: u.updated_at,
        createdAt: u.created_at
      }))
    });
  });
  app.post("/api/admin/premium/grant", requireAdmin, (req, res) => {
    const target = findTargetUserByIdOrIdentifier(req.body?.userId, req.body?.identifier);
    if (!target) {
      res.status(404).json({ error: "Target user not found. Enter an exact username or email." });
      return;
    }
    const duration = computePremiumExpiry(req.body?.duration);
    if (!duration.valid) {
      res.status(400).json({ error: "Invalid Premium duration. Allowed values: 7, 30, 90, permanent." });
      return;
    }
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 300) : "";
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.transaction(() => {
      db.prepare("UPDATE users SET has_premium = 1, premium_expires_at = ?, updated_at = ? WHERE id = ?").run(
        duration.expiresAt,
        now,
        target.id
      );
      syncAutomaticBadgesForUser(target.id, req.authUser.id);
      recordAuditLog({
        action: "premium_granted",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: reason || `Granted Premium (${duration.label})`,
        metadata: { duration: duration.label, expiresAt: duration.expiresAt }
      });
    })();
    res.json({
      success: true,
      userId: target.id,
      username: target.username,
      premiumExpiresAt: duration.expiresAt,
      message: `Granted ${duration.label} Premium to @${target.username}.`
    });
  });
  app.post("/api/admin/premium/revoke", requireAdmin, (req, res) => {
    const target = findTargetUserByIdOrIdentifier(req.body?.userId, req.body?.identifier);
    if (!target) {
      res.status(404).json({ error: "Target user not found." });
      return;
    }
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 300) : "";
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.transaction(() => {
      db.prepare("UPDATE users SET has_premium = 0, premium_expires_at = NULL, updated_at = ? WHERE id = ?").run(
        now,
        target.id
      );
      db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = 'premium'").run(target.id);
      recordAuditLog({
        action: "premium_revoked",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: reason || "Premium access revoked"
      });
    })();
    res.json({
      success: true,
      userId: target.id,
      message: `Revoked Premium from @${target.username}.`
    });
  });
  app.get("/api/admin/premium-investigation", requireOwner, (req, res) => {
    const rawUsername = typeof req.query.username === "string" ? req.query.username.trim().replace(/^@/, "").toLowerCase() : "";
    if (!rawUsername || rawUsername.length > 64) {
      res.status(400).json({ error: "Enter a valid username to investigate." });
      return;
    }
    const checkedAt = (/* @__PURE__ */ new Date()).toISOString();
    const target = db.prepare(
      `SELECT u.id, u.username, u.email, u.role, u.is_admin, u.staff_role, u.account_status,
                u.has_premium, u.premium_expires_at, u.created_at, u.updated_at,
                COALESCE(p.display_name, u.username) AS display_name
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE LOWER(u.username) = LOWER(?)
         LIMIT 1`
    ).get(rawUsername);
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
        stripeWebhookEvents: []
      });
      return;
    }
    const resolveActorSummary = (rawSource) => {
      const source = (rawSource || "").trim();
      if (!source) return { username: "unknown", role: null };
      const actor = db.prepare("SELECT username, email, role, is_admin, staff_role FROM users WHERE id = ? LIMIT 1").get(source);
      if (actor) {
        return { username: `@${actor.username}`, role: resolveUserRole(actor) };
      }
      return { username: source, role: null };
    };
    const sanitizeAuditMetadata = (rawJson) => {
      if (!rawJson) return "{}";
      try {
        const parsed = JSON.parse(rawJson);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const clone = { ...parsed };
          delete clone.email;
          delete clone.password;
          delete clone.token;
          return JSON.stringify(clone);
        }
      } catch {
        return "{}";
      }
      return "{}";
    };
    const expiresAt = target.premium_expires_at ? String(target.premium_expires_at) : null;
    const isExpired = Boolean(expiresAt && expiresAt <= checkedAt);
    const hasPremiumFlag = Boolean(target.has_premium);
    const hasActivePremium = hasPremiumFlag && !isExpired;
    const badgeRow = db.prepare(
      `SELECT badge_id, awarded_by, awarded_at
         FROM user_badges
         WHERE user_id = ? AND badge_id = 'premium'
         LIMIT 1`
    ).get(target.id);
    const badgeActor = badgeRow ? resolveActorSummary(badgeRow.awarded_by) : null;
    const auditRows = db.prepare(
      `SELECT id, action, actor_user_id, actor_username, actor_role,
                target_user_id, target_username, reason, metadata_json, created_at
         FROM audit_logs
         WHERE target_user_id = ? OR LOWER(target_username) = LOWER(?)
         ORDER BY created_at DESC
         LIMIT 100`
    ).all(target.id, target.username);
    const requestRows = db.prepare(
      `SELECT br.id, br.user_id, br.badge_id, br.request_type, br.amount_eur,
                br.recipient_username, br.gift_product, br.notes, br.stripe_session_id,
                br.status, br.reviewed_by, br.reviewed_at, br.created_at,
                COALESCE(req_user.username, br.user_id) AS requester_username
         FROM badge_requests br
         LEFT JOIN users req_user ON req_user.id = br.user_id
         WHERE br.user_id = ? OR LOWER(br.recipient_username) = LOWER(?)
         ORDER BY br.created_at DESC
         LIMIT 50`
    ).all(target.id, target.username);
    const giveawayRows = db.prepare(
      `SELECT id, title, user_id, username, duration_days, notes, awarded_by, awarded_by_username, created_at
         FROM giveaway_winners
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`
    ).all(target.id);
    const linkedSessionIds = Array.from(
      new Set(
        requestRows.map((r) => (r.stripe_session_id || "").trim()).filter(Boolean)
      )
    );
    const fulfillmentRows = db.prepare(
      `SELECT checkout_session_id, payment_intent_id, user_id, product, amount_total, currency, status, awarded_badges_json, created_at
         FROM stripe_fulfillments
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`
    ).all(target.id);
    const seenSessionIds = new Set(fulfillmentRows.map((f) => f.checkout_session_id));
    for (const sid of linkedSessionIds) {
      if (seenSessionIds.has(sid)) continue;
      const extra = db.prepare(
        `SELECT checkout_session_id, payment_intent_id, user_id, product, amount_total, currency, status, awarded_badges_json, created_at
           FROM stripe_fulfillments
           WHERE checkout_session_id = ?`
      ).all(sid);
      for (const row of extra) {
        seenSessionIds.add(row.checkout_session_id);
        fulfillmentRows.push(row);
      }
    }
    const webhookRows = db.prepare(
      `SELECT event_id, event_type, checkout_session_id, payment_intent_id, user_id, product,
                payment_status, fulfillment_status, amount_total, currency, created_at
         FROM stripe_webhook_events
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`
    ).all(target.id);
    const seenEventIds = new Set(webhookRows.map((w) => w.event_id));
    for (const sid of linkedSessionIds) {
      const extraEvents = db.prepare(
        `SELECT event_id, event_type, checkout_session_id, payment_intent_id, user_id, product,
                  payment_status, fulfillment_status, amount_total, currency, created_at
           FROM stripe_webhook_events
           WHERE checkout_session_id = ?`
      ).all(sid);
      for (const ev of extraEvents) {
        if (!seenEventIds.has(ev.event_id)) {
          seenEventIds.add(ev.event_id);
          webhookRows.push(ev);
        }
      }
    }
    const confirmedStripeFulfillment = fulfillmentRows.find(
      (f) => f.product === "premium" && f.status === "fulfilled"
    );
    const confirmedStripeWebhook = webhookRows.find(
      (w) => w.product === "premium" && w.payment_status === "paid" && w.fulfillment_status === "fulfilled"
    );
    const confirmedStripeRequest = requestRows.find(
      (r) => r.status === "confirmed" && Boolean(r.stripe_session_id) && (r.request_type === "premium_purchase" || r.request_type === "gift_confirmation" && r.recipient_username.toLowerCase() === target.username.toLowerCase() && r.gift_product !== "image-host")
    );
    const confirmedPaymentOccurred = Boolean(
      confirmedStripeFulfillment || confirmedStripeWebhook || confirmedStripeRequest
    );
    const latestPremiumGrantAudit = auditRows.find((a) => a.action === "premium_granted");
    const latestEntitlementAudit = auditRows.find((a) => {
      if (a.action !== "user_entitlements_updated") return false;
      try {
        const meta = JSON.parse(a.metadata_json || "{}");
        return meta.hasPremium === true;
      } catch {
        return false;
      }
    });
    const latestGiveaway = giveawayRows[0];
    const confirmedNonStripeGiftOrRequest = requestRows.find(
      (r) => r.status === "confirmed" && !r.stripe_session_id && (r.request_type === "premium_purchase" || r.request_type === "gift_confirmation" && r.recipient_username.toLowerCase() === target.username.toLowerCase() && r.gift_product !== "image-host")
    );
    let primarySourceType = "none";
    let primarySourceLabel = "No Active Premium";
    let explanation = `@${target.username} does not currently have active Premium.`;
    let grantedAt = badgeRow?.awarded_at || null;
    let grantedByUsername = badgeActor?.username || null;
    let grantedByRole = badgeActor?.role || null;
    if (confirmedPaymentOccurred) {
      primarySourceType = "stripe_payment";
      primarySourceLabel = "Confirmed Stripe Checkout Payment";
      grantedAt = confirmedStripeFulfillment?.created_at || confirmedStripeWebhook?.created_at || confirmedStripeRequest?.reviewed_at || badgeRow?.awarded_at || null;
      grantedByUsername = "stripe_webhook";
      grantedByRole = null;
      explanation = `A confirmed Stripe payment record exists for @${target.username}'s Premium access.`;
    } else if (latestPremiumGrantAudit) {
      primarySourceType = "admin_premium_grant";
      primarySourceLabel = "Admin Panel Premium Grant (No Payment)";
      grantedAt = latestPremiumGrantAudit.created_at;
      grantedByUsername = `@${latestPremiumGrantAudit.actor_username}`;
      grantedByRole = latestPremiumGrantAudit.actor_role;
      explanation = `No Stripe payment was found. Premium was granted manually by @${latestPremiumGrantAudit.actor_username} (${latestPremiumGrantAudit.actor_role}) via Admin Premium Management.`;
    } else if (latestGiveaway) {
      primarySourceType = "giveaway_winner";
      primarySourceLabel = "Giveaway Winner Prize (No Payment)";
      grantedAt = latestGiveaway.created_at;
      grantedByUsername = `@${latestGiveaway.awarded_by_username}`;
      grantedByRole = resolveActorSummary(latestGiveaway.awarded_by).role;
      explanation = `No Stripe payment was found. Premium was awarded by @${latestGiveaway.awarded_by_username} via Giveaway "${latestGiveaway.title}".`;
    } else if (latestEntitlementAudit) {
      primarySourceType = "admin_entitlements_toggle";
      primarySourceLabel = "Admin Entitlements Toggle (No Payment)";
      grantedAt = latestEntitlementAudit.created_at;
      grantedByUsername = `@${latestEntitlementAudit.actor_username}`;
      grantedByRole = latestEntitlementAudit.actor_role;
      explanation = `No Stripe payment was found. Premium was toggled on by @${latestEntitlementAudit.actor_username} (${latestEntitlementAudit.actor_role}) via the Badges Admin Management entitlements endpoint, which defaults expiration to Permanent (null).`;
    } else if (confirmedNonStripeGiftOrRequest) {
      const reviewer = resolveActorSummary(confirmedNonStripeGiftOrRequest.reviewed_by);
      primarySourceType = "gift_or_request";
      primarySourceLabel = confirmedNonStripeGiftOrRequest.request_type === "gift_confirmation" ? "Confirmed Gift Request (No Stripe Checkout)" : "Manually Confirmed Premium Request (No Stripe Checkout)";
      grantedAt = confirmedNonStripeGiftOrRequest.reviewed_at || confirmedNonStripeGiftOrRequest.created_at;
      grantedByUsername = reviewer.username;
      grantedByRole = reviewer.role;
      explanation = `No Stripe payment was found. Premium came from a confirmed ${confirmedNonStripeGiftOrRequest.request_type} record reviewed by ${reviewer.username}.`;
    } else if (badgeRow) {
      primarySourceType = badgeActor?.role ? "admin_entitlements_toggle" : "manual_or_unknown";
      primarySourceLabel = badgeActor?.role ? "Admin Entitlements / Pre-Audit Grant (No Payment)" : "Legacy / Unaudited Grant (No Payment)";
      grantedAt = badgeRow.awarded_at;
      grantedByUsername = badgeActor?.username || badgeRow.awarded_by;
      grantedByRole = badgeActor?.role || null;
      explanation = badgeActor?.role ? `No Stripe payment and no audit log entry exist. The Premium badge record shows it was awarded by ${badgeActor.username} (${badgeActor.role}) on ${badgeRow.awarded_at} \u2014 matching an entitlement toggle before audit_logs was active.` : `No Stripe payment and no audit log entry exist. The Premium badge was awarded by source "${badgeRow.awarded_by}" at ${badgeRow.awarded_at}.`;
    } else if (hasPremiumFlag) {
      primarySourceType = "manual_or_unknown";
      primarySourceLabel = "Direct Database Flag (No Payment or Badge Record)";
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
        accountStatus: target.account_status === "suspended" ? "suspended" : "active",
        hasPremiumFlag,
        hasActivePremium,
        premiumExpiresAt: expiresAt,
        isPermanent: hasPremiumFlag && !expiresAt,
        isExpired,
        createdAt: target.created_at,
        updatedAt: target.updated_at
      },
      summary: {
        confirmedPaymentOccurred,
        primarySourceLabel,
        primarySourceType,
        explanation,
        grantedAt,
        grantedByUsername,
        grantedByRole
      },
      premiumBadge: badgeRow ? {
        awarded: true,
        badgeId: badgeRow.badge_id,
        awardedByRaw: badgeRow.awarded_by,
        awardedByUsername: badgeActor?.username || badgeRow.awarded_by || "unknown",
        awardedByRole: badgeActor?.role || null,
        awardedAt: badgeRow.awarded_at
      } : null,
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
        createdAt: log.created_at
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
          createdAt: r.created_at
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
          awardedByUsername: w.awarded_by_username || awarder.username.replace(/^@/, ""),
          createdAt: w.created_at
        };
      }),
      stripeFulfillments: fulfillmentRows.map((f) => {
        let parsedBadges = [];
        try {
          const arr = JSON.parse(f.awarded_badges_json || "[]");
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
          createdAt: f.created_at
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
        createdAt: w.created_at
      }))
    });
  });
  app.get("/api/admin/giveaways", requireAdmin, (_req, res) => {
    const settings = getAdminSettings();
    const winners = db.prepare("SELECT * FROM giveaway_winners ORDER BY created_at DESC LIMIT 80").all();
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
        createdAt: w.created_at
      }))
    });
  });
  app.post("/api/admin/giveaways", requireAdmin, (req, res) => {
    const settings = getAdminSettings();
    if (!settings.giveaways_enabled) {
      res.status(403).json({ error: "Giveaways are currently disabled in Admin Settings." });
      return;
    }
    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 80) : "";
    if (!title || title.length < 2) {
      res.status(400).json({ error: "Giveaway title is required (at least 2 characters)." });
      return;
    }
    const mode = req.body?.mode === "random" ? "random" : "specific";
    const duration = computePremiumExpiry(req.body?.duration || "30");
    if (!duration.valid) {
      res.status(400).json({ error: "Invalid Premium duration. Allowed values: 7, 30, 90, permanent." });
      return;
    }
    const notes = typeof req.body?.notes === "string" ? req.body.notes.trim().slice(0, 240) : "";
    let selectedUsers = [];
    if (mode === "random") {
      const requestedCount = Math.min(25, Math.max(1, Math.floor(Number(req.body?.count || 1))));
      const excludeNonEligible = req.body?.onlyWithoutPremium === true;
      const candidates = db.prepare(
        excludeNonEligible ? "SELECT * FROM users WHERE account_status = 'active' AND has_premium = 0" : "SELECT * FROM users WHERE account_status = 'active'"
      ).all();
      if (candidates.length === 0) {
        res.status(400).json({ error: "No eligible active accounts matched the giveaway criteria." });
        return;
      }
      const pool = [...candidates];
      const pickCount = Math.min(requestedCount, pool.length);
      for (let i = 0; i < pickCount; i++) {
        const idx = import_crypto4.default.randomInt(0, pool.length);
        selectedUsers.push(pool.splice(idx, 1)[0]);
      }
    } else {
      const rawUserIds = Array.isArray(req.body?.userIds) ? req.body.userIds.filter((v) => typeof v === "string" && v.trim().length > 0) : [];
      const rawIdentifiers = Array.isArray(req.body?.identifiers) ? req.body.identifiers.filter((v) => typeof v === "string" && v.trim().length > 0) : [];
      const uniqueUsers = /* @__PURE__ */ new Map();
      for (const id of rawUserIds) {
        const found = findTargetUserByIdOrIdentifier(id, void 0);
        if (found) uniqueUsers.set(found.id, found);
      }
      for (const ident of rawIdentifiers) {
        const found = findTargetUserByIdOrIdentifier(void 0, ident);
        if (found) uniqueUsers.set(found.id, found);
      }
      selectedUsers = Array.from(uniqueUsers.values()).slice(0, 25);
      if (selectedUsers.length === 0) {
        res.status(400).json({ error: "Select at least one valid user to award." });
        return;
      }
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const createdWinners = [];
    db.transaction(() => {
      for (const winner of selectedUsers) {
        const winnerId = import_crypto4.default.randomUUID();
        db.prepare("UPDATE users SET has_premium = 1, premium_expires_at = ?, updated_at = ? WHERE id = ?").run(
          duration.expiresAt,
          now,
          winner.id
        );
        syncAutomaticBadgesForUser(winner.id, req.authUser.id);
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
          req.authUser.id,
          req.authUser.username,
          now
        );
        createdWinners.push({
          id: winnerId,
          title,
          user_id: winner.id,
          username: winner.username,
          duration_days: duration.durationDays,
          notes,
          awarded_by: req.authUser.id,
          awarded_by_username: req.authUser.username,
          created_at: now
        });
        recordAuditLog({
          action: "giveaway_winner_awarded",
          actor: {
            id: req.authUser.id,
            username: req.authUser.username,
            role: req.authUser.role
          },
          targetUserId: winner.id,
          targetUsername: winner.username,
          reason: notes || `Giveaway "${title}" (${duration.label})`,
          metadata: { title, duration: duration.label, mode }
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
        createdAt: w.created_at
      })),
      message: `Awarded Premium (${duration.label}) to ${createdWinners.length} giveaway winner(s).`
    });
  });
  app.get("/api/admin/content", requireAdmin, (_req, res) => {
    const rows = db.prepare("SELECT * FROM site_contents ORDER BY created_at DESC LIMIT 100").all();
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
        updatedAt: row.updated_at
      }))
    });
  });
  app.post("/api/admin/content", requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const kind = body.kind === "announcement" || body.kind === "banner" || body.kind === "notification" ? body.kind : "announcement";
    const tone = body.tone === "info" || body.tone === "accent" || body.tone === "warning" || body.tone === "success" ? body.tone : "accent";
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "";
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 500) : "";
    const linkLabel = typeof body.linkLabel === "string" ? body.linkLabel.trim().slice(0, 40) : "";
    const linkUrl = sanitizeContentLinkUrl(body.linkUrl);
    const isActive = body.isActive === false ? 0 : 1;
    if (!title || title.length < 2) {
      res.status(400).json({ error: "Title must be at least 2 characters." });
      return;
    }
    if (linkUrl === null) {
      res.status(400).json({ error: "Link URL must use https://, http://, or start with /." });
      return;
    }
    const id = import_crypto4.default.randomUUID();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.transaction(() => {
      db.prepare(
        `INSERT INTO site_contents (id, kind, title, message, link_label, link_url, tone, is_active, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, kind, title, message, linkLabel, linkUrl, tone, isActive, req.authUser.id, now, now);
      recordAuditLog({
        action: "site_content_created",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        reason: `Created ${kind}: ${title}`,
        metadata: { id, kind, tone, isActive: Boolean(isActive) }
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
        createdBy: req.authUser.id,
        createdAt: now,
        updatedAt: now
      }
    });
  });
  app.put("/api/admin/content/:id", requireAdmin, (req, res) => {
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM site_contents WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Content item not found." });
      return;
    }
    const body = req.body ?? {};
    const kind = body.kind === "announcement" || body.kind === "banner" || body.kind === "notification" ? body.kind : existing.kind;
    const tone = body.tone === "info" || body.tone === "accent" || body.tone === "warning" || body.tone === "success" ? body.tone : existing.tone;
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : existing.title;
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 500) : existing.message;
    const linkLabel = typeof body.linkLabel === "string" ? body.linkLabel.trim().slice(0, 40) : existing.link_label;
    const linkUrl = body.linkUrl !== void 0 ? sanitizeContentLinkUrl(body.linkUrl) : existing.link_url;
    const isActive = typeof body.isActive === "boolean" ? body.isActive ? 1 : 0 : existing.is_active;
    if (!title || title.length < 2) {
      res.status(400).json({ error: "Title must be at least 2 characters." });
      return;
    }
    if (linkUrl === null) {
      res.status(400).json({ error: "Link URL must use https://, http://, or start with /." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.transaction(() => {
      db.prepare(
        `UPDATE site_contents
         SET kind = ?, title = ?, message = ?, link_label = ?, link_url = ?, tone = ?, is_active = ?, updated_at = ?
         WHERE id = ?`
      ).run(kind, title, message, linkLabel, linkUrl, tone, isActive, now, id);
      recordAuditLog({
        action: "site_content_updated",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        reason: `Updated ${kind}: ${title}`,
        metadata: { id, kind, tone, isActive: Boolean(isActive) }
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
        updatedAt: now
      }
    });
  });
  app.delete("/api/admin/content/:id", requireAdmin, (req, res) => {
    const id = String(req.params.id || "").trim();
    const existing = db.prepare("SELECT * FROM site_contents WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Content item not found." });
      return;
    }
    db.transaction(() => {
      db.prepare("DELETE FROM site_contents WHERE id = ?").run(id);
      recordAuditLog({
        action: "site_content_deleted",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        reason: `Deleted ${existing.kind}: ${existing.title}`,
        metadata: { id, kind: existing.kind }
      });
    })();
    res.json({ success: true });
  });
  app.get("/api/admin/audit-logs", requireAdmin, (req, res) => {
    const rawQ = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const rawAction = typeof req.query.action === "string" ? req.query.action.trim() : "";
    const conditions = [];
    const params = [];
    if (rawAction && rawAction !== "all") {
      conditions.push("action = ?");
      params.push(rawAction);
    }
    if (rawQ) {
      const like = `%${rawQ.replace(/[%_\\]/g, "\\$&")}%`;
      conditions.push(
        "(LOWER(actor_username) LIKE LOWER(?) ESCAPE '\\' OR LOWER(target_username) LIKE LOWER(?) ESCAPE '\\' OR LOWER(reason) LIKE LOWER(?) ESCAPE '\\' OR LOWER(action) LIKE LOWER(?) ESCAPE '\\')"
      );
      params.push(like, like, like, like);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = db.prepare(`SELECT * FROM audit_logs ${whereClause} ORDER BY created_at DESC LIMIT 150`).all(...params);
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
        createdAt: log.created_at
      }))
    });
  });
  app.get("/api/admin/settings", requireAdmin, (_req, res) => {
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
        updatedAt: s.updated_at
      },
      integrations: {
        stripeConfigured: Boolean(config.stripeSecretKey && config.stripePricePremium),
        smtpConfigured: getSmtpStatus().configured,
        discordConfigured: Boolean(config.discordUrl)
      }
    });
  });
  app.put("/api/admin/settings", requireOwner, (req, res) => {
    const current = getAdminSettings();
    const body = req.body ?? {};
    const registrationsEnabled = typeof body.registrationsEnabled === "boolean" ? body.registrationsEnabled ? 1 : 0 : current.registrations_enabled;
    const giveawaysEnabled = typeof body.giveawaysEnabled === "boolean" ? body.giveawaysEnabled ? 1 : 0 : current.giveaways_enabled;
    const siteBannersEnabled = typeof body.siteBannersEnabled === "boolean" ? body.siteBannersEnabled ? 1 : 0 : current.site_banners_enabled;
    const staffModerationEnabled = typeof body.staffModerationEnabled === "boolean" ? body.staffModerationEnabled ? 1 : 0 : current.staff_moderation_enabled;
    const maintenanceMode = typeof body.maintenanceMode === "boolean" ? body.maintenanceMode ? 1 : 0 : current.maintenance_mode;
    const maintenanceMessage = typeof body.maintenanceMessage === "string" ? body.maintenanceMessage.trim().slice(0, 240) || "Vexra is currently undergoing scheduled maintenance." : current.maintenance_message;
    const now = (/* @__PURE__ */ new Date()).toISOString();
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
        req.authUser.username,
        now
      );
      recordAuditLog({
        action: "admin_settings_updated",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        reason: "Updated administrative configuration",
        metadata: {
          registrationsEnabled: Boolean(registrationsEnabled),
          giveawaysEnabled: Boolean(giveawaysEnabled),
          siteBannersEnabled: Boolean(siteBannersEnabled),
          staffModerationEnabled: Boolean(staffModerationEnabled),
          maintenanceMode: Boolean(maintenanceMode)
        }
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
        updatedBy: req.authUser.username,
        updatedAt: now
      }
    });
  });
  app.get("/api/staff/moderation/users", requireStaffModeration, (req, res) => {
    const rawQ = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const likePattern = `%${rawQ.replace(/[%_\\]/g, "\\$&")}%`;
    const rows = db.prepare(
      `SELECT u.id, u.username, u.role, u.account_status, u.status_reason, u.created_at,
                COALESCE(p.display_name, u.username) AS display_name
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.role = 'user'
           AND (LOWER(u.username) LIKE LOWER(?) ESCAPE '\\' OR LOWER(COALESCE(p.display_name, '')) LIKE LOWER(?) ESCAPE '\\')
         ORDER BY u.created_at DESC
         LIMIT 40`
    ).all(likePattern, likePattern);
    res.json({
      users: rows.map((r) => ({
        id: r.id,
        username: r.username,
        displayName: r.display_name,
        role: "user",
        accountStatus: r.account_status === "suspended" ? "suspended" : "active",
        statusReason: r.status_reason || "",
        createdAt: r.created_at
      }))
    });
  });
  app.post("/api/staff/moderation/users/:userId/status", requireStaffModeration, (req, res) => {
    const userId = String(req.params.userId || "").trim();
    const nextStatus = typeof req.body?.status === "string" ? req.body.status.trim().toLowerCase() : "";
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 300) : "";
    if (nextStatus !== "active" && nextStatus !== "suspended") {
      res.status(400).json({ error: "Valid status required: active or suspended." });
      return;
    }
    const target = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (!target) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    if (resolveUserRole(target) !== "user") {
      res.status(403).json({ error: "Staff moderation only applies to standard user accounts." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const storedReason = nextStatus === "suspended" ? reason || "Moderated by Staff" : "";
    db.transaction(() => {
      db.prepare("UPDATE users SET account_status = ?, status_reason = ?, updated_at = ? WHERE id = ?").run(
        nextStatus,
        storedReason,
        now,
        target.id
      );
      if (nextStatus === "suspended") {
        db.prepare("DELETE FROM sessions WHERE user_id = ?").run(target.id);
      }
      recordAuditLog({
        action: nextStatus === "suspended" ? "staff_user_suspended" : "staff_user_activated",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        targetUserId: target.id,
        targetUsername: target.username,
        reason: storedReason || "Account restored by Staff"
      });
    })();
    res.json({
      success: true,
      userId: target.id,
      accountStatus: nextStatus
    });
  });
  app.post("/api/admin/badges/upload-svg", uploadLimiter, requireAdmin, (req, res) => {
    svgUploadMiddleware(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || "SVG upload failed." });
        return;
      }
      if (!req.file || !req.file.buffer) {
        res.status(400).json({ error: "No SVG file uploaded." });
        return;
      }
      const rawSvg = req.file.buffer.toString("utf8");
      const check = validateAndSanitizeSvg(rawSvg);
      if (!check.valid || !check.svg) {
        res.status(400).json({ error: check.error || "Invalid SVG file." });
        return;
      }
      res.json({ svgIcon: check.svg });
    });
  });
  app.get("/api/admin/badges", requireAdmin, (_req, res) => {
    const rows = db.prepare(
      `SELECT b.*, COUNT(ub.id) AS awarded_count
         FROM badges b
         LEFT JOIN user_badges ub ON ub.badge_id = b.id
         GROUP BY b.id
         ORDER BY b.sort_order ASC, b.created_at ASC, b.name ASC`
    ).all();
    res.json({
      badges: rows.map(serializeBadge)
    });
  });
  app.post("/api/admin/badges", requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 48) : "";
    if (!name || name.length < 2) {
      res.status(400).json({ error: "Badge name must be at least 2 characters." });
      return;
    }
    const rawId = typeof body.id === "string" && body.id.trim() ? body.id : name;
    const idCheck = validateBadgeId(rawId);
    if (!idCheck.valid) {
      res.status(400).json({ error: idCheck.error });
      return;
    }
    const existing = db.prepare("SELECT id FROM badges WHERE id = ?").get(idCheck.normalized);
    if (existing) {
      res.status(409).json({ error: `A badge with ID "${idCheck.normalized}" already exists.` });
      return;
    }
    const svgCheck = validateAndSanitizeSvg(body.svgIcon);
    if (!svgCheck.valid || !svgCheck.svg) {
      res.status(400).json({ error: svgCheck.error || "A valid SVG icon is required." });
      return;
    }
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 240) : "";
    const requirement = typeof body.requirement === "string" ? body.requirement.trim().slice(0, 240) : "";
    const actionLabel = typeof body.actionLabel === "string" ? body.actionLabel.trim().slice(0, 32) : "";
    const rawActionUrl = body.actionUrl !== void 0 ? sanitizeUrl(body.actionUrl, true) : "";
    if (rawActionUrl === null) {
      res.status(400).json({ error: "Action URL must use https:// or http://." });
      return;
    }
    const rawRule = typeof body.awardRule === "string" ? body.awardRule.trim() : "manual";
    const awardRule = ALLOWED_AWARD_RULES.has(rawRule) ? rawRule : "manual";
    const awardText = typeof body.awardText === "string" ? body.awardText.trim().slice(0, 160) : "";
    const rawCat = typeof body.category === "string" ? body.category.trim().toLowerCase() : "general";
    const category = ALLOWED_BADGE_CATEGORIES.has(rawCat) ? rawCat : "general";
    const color = typeof body.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color.trim()) ? body.color.trim().toUpperCase() : "#168BFF";
    const now = (/* @__PURE__ */ new Date()).toISOString();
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
    const created = db.prepare("SELECT * FROM badges WHERE id = ?").get(idCheck.normalized);
    recordAuditLog({
      action: "badge_created",
      actor: {
        id: req.authUser.id,
        username: req.authUser.username,
        role: req.authUser.role
      },
      reason: `Created badge "${created.name}" (${created.id})`
    });
    res.status(201).json({
      badge: serializeBadge({ ...created, awarded_count: 0 })
    });
  });
  app.put("/api/admin/badges/:id", requireAdmin, (req, res) => {
    const idCheck = validateBadgeId(req.params.id);
    if (!idCheck.valid) {
      res.status(400).json({ error: idCheck.error });
      return;
    }
    const existing = db.prepare("SELECT * FROM badges WHERE id = ?").get(idCheck.normalized);
    if (!existing) {
      res.status(404).json({ error: "Badge not found." });
      return;
    }
    const body = req.body ?? {};
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 48) : existing.name;
    if (!name || name.length < 2) {
      res.status(400).json({ error: "Badge name must be at least 2 characters." });
      return;
    }
    let svgIcon = existing.svg_icon;
    if (body.svgIcon !== void 0) {
      const svgCheck = validateAndSanitizeSvg(body.svgIcon);
      if (!svgCheck.valid || !svgCheck.svg) {
        res.status(400).json({ error: svgCheck.error || "Invalid SVG icon." });
        return;
      }
      svgIcon = svgCheck.svg;
    }
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 240) : existing.description;
    const requirement = typeof body.requirement === "string" ? body.requirement.trim().slice(0, 240) : existing.requirement;
    const actionLabel = typeof body.actionLabel === "string" ? body.actionLabel.trim().slice(0, 32) : existing.action_label;
    const actionUrl = body.actionUrl !== void 0 ? sanitizeUrl(body.actionUrl, true) : existing.action_url;
    if (actionUrl === null) {
      res.status(400).json({ error: "Action URL must use https:// or http://." });
      return;
    }
    const awardRule = typeof body.awardRule === "string" && ALLOWED_AWARD_RULES.has(body.awardRule.trim()) ? body.awardRule.trim() : existing.award_rule;
    const awardText = typeof body.awardText === "string" ? body.awardText.trim().slice(0, 160) : existing.award_text;
    const rawCat = typeof body.category === "string" ? body.category.trim().toLowerCase() : existing.category;
    const category = ALLOWED_BADGE_CATEGORIES.has(rawCat) ? rawCat : existing.category;
    const color = typeof body.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color.trim()) ? body.color.trim().toUpperCase() : existing.color;
    const now = (/* @__PURE__ */ new Date()).toISOString();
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
    const updated = db.prepare(
      `SELECT b.*, COUNT(ub.id) AS awarded_count
         FROM badges b
         LEFT JOIN user_badges ub ON ub.badge_id = b.id
         WHERE b.id = ?
         GROUP BY b.id`
    ).get(existing.id);
    recordAuditLog({
      action: "badge_updated",
      actor: {
        id: req.authUser.id,
        username: req.authUser.username,
        role: req.authUser.role
      },
      reason: `Updated badge "${updated.name}" (${updated.id})`
    });
    res.json({ badge: serializeBadge(updated) });
  });
  app.delete("/api/admin/badges/:id", requireAdmin, (req, res) => {
    const idCheck = validateBadgeId(req.params.id);
    if (!idCheck.valid) {
      res.status(400).json({ error: idCheck.error });
      return;
    }
    const result = db.prepare("DELETE FROM badges WHERE id = ?").run(idCheck.normalized);
    if (result.changes === 0) {
      res.status(404).json({ error: "Badge not found." });
      return;
    }
    recordAuditLog({
      action: "badge_deleted",
      actor: {
        id: req.authUser.id,
        username: req.authUser.username,
        role: req.authUser.role
      },
      reason: `Deleted badge "${idCheck.normalized}"`
    });
    res.json({ success: true });
  });
  app.get("/api/admin/users", requireAdmin, (req, res) => {
    refreshExpiredPremiumIfNeeded();
    const rawQ = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const roleFilter = typeof req.query.role === "string" ? req.query.role.trim().toLowerCase() : "all";
    const statusFilter = typeof req.query.status === "string" ? req.query.status.trim().toLowerCase() : "all";
    const conditions = [];
    const params = [];
    if (rawQ) {
      const likePattern = `%${rawQ.replace(/[%_\\]/g, "\\$&")}%`;
      conditions.push(
        "(LOWER(u.username) LIKE LOWER(?) ESCAPE '\\' OR LOWER(COALESCE(p.display_name, '')) LIKE LOWER(?) ESCAPE '\\' OR (u.role != 'owner' AND LOWER(u.email) LIKE LOWER(?) ESCAPE '\\'))"
      );
      params.push(likePattern, likePattern, likePattern);
    }
    if (roleFilter === "owner" || roleFilter === "admin" || roleFilter === "staff" || roleFilter === "user") {
      if (roleFilter === "staff") {
        conditions.push("(u.role = 'staff' OR (u.staff_role = 1 AND u.role = 'user'))");
      } else {
        conditions.push("u.role = ?");
        params.push(roleFilter);
      }
    }
    if (statusFilter === "active" || statusFilter === "suspended") {
      conditions.push("u.account_status = ?");
      params.push(statusFilter);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const users = db.prepare(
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
    ).all(...params);
    const rawQLower = rawQ.toLowerCase();
    const visibleUsers = rawQLower ? users.filter((u) => {
      if (!isProtectedAdminIdentity(u)) return true;
      return u.username.toLowerCase().includes(rawQLower) || (u.display_name || "").toLowerCase().includes(rawQLower);
    }) : users;
    res.json({
      users: visibleUsers.map((u) => ({
        id: u.id,
        username: u.username,
        ...isProtectedAdminIdentity(u) ? {} : { email: u.email },
        displayName: u.display_name,
        avatarUrl: u.avatar_url,
        emailVerified: Boolean(u.email_verified),
        isAdmin: isUserAdmin(u),
        role: resolveUserRole(u),
        accountStatus: u.account_status === "suspended" ? "suspended" : "active",
        statusReason: u.status_reason || "",
        viewsCount: Number(u.views_count || 0),
        entitlements: serializeEntitlements(u),
        createdAt: u.created_at,
        badges: getAwardedBadgesForUser(u.id)
      }))
    });
  });
  app.patch("/api/admin/users/:userId/entitlements", requireAdmin, (req, res) => {
    const userId = String(req.params.userId || "").trim();
    const existing = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (!existing) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    const body = req.body ?? {};
    const staffRole = typeof body.staffRole === "boolean" ? body.staffRole ? 1 : 0 : Number(existing.staff_role || 0);
    const helperEligible = typeof body.helperEligible === "boolean" ? body.helperEligible ? 1 : 0 : Number(existing.helper_eligible || 0);
    const hasPremium = typeof body.hasPremium === "boolean" ? body.hasPremium ? 1 : 0 : Number(existing.has_premium || 0);
    const creatorVerified = typeof body.creatorVerified === "boolean" ? body.creatorVerified ? 1 : 0 : Number(existing.creator_verified || 0);
    const hasImageHost = typeof body.hasImageHost === "boolean" ? body.hasImageHost ? 1 : 0 : Number(existing.has_image_host || 0);
    let donatedEur = Number(existing.donated_eur || 0);
    if (body.donatedEur !== void 0) {
      const n = Number(body.donatedEur);
      if (!Number.isFinite(n) || n < 0 || n > 1e6) {
        res.status(400).json({ error: "Invalid donation total." });
        return;
      }
      donatedEur = Math.round(n * 100) / 100;
    }
    let giftedCount = Number(existing.gifted_count || 0);
    if (body.giftedCount !== void 0) {
      const n = Number(body.giftedCount);
      if (!Number.isFinite(n) || n < 0 || n > 1e4) {
        res.status(400).json({ error: "Invalid gift count." });
        return;
      }
      giftedCount = Math.floor(n);
    }
    const resolvedExistingRole = resolveUserRole(existing);
    const nextRole = resolvedExistingRole === "owner" || resolvedExistingRole === "admin" ? resolvedExistingRole : staffRole === 1 ? "staff" : "user";
    const nextPremiumExpiresAt = hasPremium === 0 ? null : existing.has_premium ? existing.premium_expires_at : null;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    let newlyAwarded = [];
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
      if (staffRole === 0 && nextRole === "user") {
        db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = 'staff'").run(userId);
      }
      newlyAwarded = syncAutomaticBadgesForUser(userId, req.authUser.id);
      recordAuditLog({
        action: "user_entitlements_updated",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        targetUserId: existing.id,
        targetUsername: existing.username,
        reason: typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : "Updated user entitlements",
        metadata: { staffRole: Boolean(staffRole), hasPremium: Boolean(hasPremium), creatorVerified: Boolean(creatorVerified) }
      });
    })();
    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    res.json({
      userId,
      entitlements: serializeEntitlements(updated),
      newlyAwarded,
      badges: getAwardedBadgesForUser(userId),
      message: newlyAwarded.length > 0 ? `Updated roles and automatically awarded ${newlyAwarded.length} qualifying badge(s).` : "User roles and entitlements updated."
    });
  });
  app.get("/api/admin/badge-requests", requireAdmin, (_req, res) => {
    const rows = db.prepare(
      `SELECT br.*, u.username, u.email, u.role, u.is_admin, u.staff_role,
                b.name AS badge_name, b.color AS badge_color, b.award_rule
         FROM badge_requests br
         JOIN users u ON u.id = br.user_id
         JOIN badges b ON b.id = br.badge_id
         ORDER BY CASE WHEN br.status = 'pending' THEN 0 ELSE 1 END ASC, br.created_at DESC
         LIMIT 60`
    ).all();
    res.json({
      requests: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        username: r.username,
        ...isProtectedAdminIdentity(r) ? {} : { email: r.email },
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
        createdAt: r.created_at
      }))
    });
  });
  app.post("/api/admin/badge-requests/:id/confirm", requireAdmin, (req, res) => {
    const reqId = String(req.params.id || "").trim();
    const row = db.prepare("SELECT * FROM badge_requests WHERE id = ?").get(reqId);
    if (!row) {
      res.status(404).json({ error: "Request not found." });
      return;
    }
    if (row.status === "confirmed") {
      res.status(409).json({ error: "This request has already been confirmed." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    let awarded = [];
    db.transaction(() => {
      db.prepare(
        "UPDATE badge_requests SET status = 'confirmed', reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?"
      ).run(req.authUser.id, now, now, row.id);
      if (row.request_type === "helper_eligibility") {
        db.prepare("UPDATE users SET helper_eligible = 1, updated_at = ? WHERE id = ?").run(now, row.user_id);
      } else if (row.request_type === "premium_purchase") {
        db.prepare("UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?").run(now, row.user_id);
      } else if (row.request_type === "verified_approval") {
        db.prepare("UPDATE users SET creator_verified = 1, updated_at = ? WHERE id = ?").run(now, row.user_id);
      } else if (row.request_type === "donor_threshold") {
        db.prepare("UPDATE users SET donated_eur = donated_eur + ?, updated_at = ? WHERE id = ?").run(
          Number(row.amount_eur || 0),
          now,
          row.user_id
        );
      } else if (row.request_type === "gift_confirmation") {
        db.prepare("UPDATE users SET gifted_count = gifted_count + 1, updated_at = ? WHERE id = ?").run(
          now,
          row.user_id
        );
        if (row.recipient_username) {
          const rec = db.prepare("SELECT id FROM users WHERE username = ?").get(row.recipient_username);
          if (rec) {
            if (row.gift_product === "image-host") {
              db.prepare("UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?").run(now, rec.id);
            } else {
              db.prepare("UPDATE users SET has_premium = 1, updated_at = ? WHERE id = ?").run(now, rec.id);
            }
            syncAutomaticBadgesForUser(rec.id, req.authUser.id);
          }
        }
      } else if (row.request_type === "image_host_purchase") {
        db.prepare("UPDATE users SET has_image_host = 1, updated_at = ? WHERE id = ?").run(now, row.user_id);
      } else {
        db.prepare(
          `INSERT OR IGNORE INTO user_badges (id, user_id, badge_id, awarded_by, awarded_at)
           VALUES (?, ?, ?, ?, ?)`
        ).run(import_crypto4.default.randomUUID(), row.user_id, row.badge_id, req.authUser.id, now);
      }
      awarded = syncAutomaticBadgesForUser(row.user_id, req.authUser.id);
      const targetUser = db.prepare("SELECT username FROM users WHERE id = ?").get(row.user_id);
      recordAuditLog({
        action: "badge_request_confirmed",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        targetUserId: row.user_id,
        targetUsername: targetUser?.username || "",
        reason: `Confirmed ${row.request_type} request`
      });
    })();
    res.json({
      success: true,
      awardedBadges: awarded,
      message: "Request confirmed and qualifying badges awarded automatically."
    });
  });
  app.post("/api/admin/badge-requests/:id/reject", requireAdmin, (req, res) => {
    const reqId = String(req.params.id || "").trim();
    const row = db.prepare("SELECT id, user_id, badge_id, status FROM badge_requests WHERE id = ?").get(reqId);
    if (!row) {
      res.status(404).json({ error: "Request not found." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const targetUser = db.prepare("SELECT username FROM users WHERE id = ?").get(row.user_id);
    db.transaction(() => {
      db.prepare(
        "UPDATE badge_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?"
      ).run(req.authUser.id, now, now, row.id);
      recordAuditLog({
        action: "badge_request_rejected",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        targetUserId: row.user_id,
        targetUsername: targetUser?.username || "",
        reason: `Rejected ${row.badge_id} request`
      });
    })();
    res.json({ success: true, message: "Request rejected." });
  });
  app.post("/api/admin/users/:userId/badges", requireOwner, (req, res) => {
    const userId = String(req.params.userId || "").trim();
    const idCheck = validateBadgeId(req.body?.badgeId);
    if (!userId || !idCheck.valid) {
      res.status(400).json({ error: idCheck.error || "Valid userId and badgeId are required." });
      return;
    }
    const targetUser = db.prepare("SELECT id, username FROM users WHERE id = ?").get(userId);
    if (!targetUser) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    const badge = db.prepare("SELECT * FROM badges WHERE id = ?").get(idCheck.normalized);
    if (!badge) {
      res.status(404).json({ error: "Badge not found." });
      return;
    }
    const existing = db.prepare("SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?").get(targetUser.id, badge.id);
    if (existing) {
      res.status(409).json({ error: `@${targetUser.username} already has the "${badge.name}" badge.` });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.transaction(() => {
      db.prepare(
        `INSERT INTO user_badges (id, user_id, badge_id, awarded_by, awarded_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(import_crypto4.default.randomUUID(), targetUser.id, badge.id, req.authUser.id, now);
      recordAuditLog({
        action: "badge_awarded",
        actor: {
          id: req.authUser.id,
          username: req.authUser.username,
          role: req.authUser.role
        },
        targetUserId: targetUser.id,
        targetUsername: targetUser.username,
        reason: typeof req.body?.reason === "string" && req.body.reason.trim() ? req.body.reason.trim().slice(0, 300) : `Awarded badge "${badge.name}"`
      });
    })();
    res.status(201).json({
      userId: targetUser.id,
      badge: {
        ...serializeBadge(badge),
        awardedAt: now
      },
      badges: getAwardedBadgesForUser(targetUser.id)
    });
  });
  app.delete("/api/admin/users/:userId/badges/:badgeId", requireOwner, (req, res) => {
    const userId = String(req.params.userId || "").trim();
    const idCheck = validateBadgeId(req.params.badgeId);
    if (!userId || !idCheck.valid) {
      res.status(400).json({ error: "Valid userId and badgeId are required." });
      return;
    }
    const targetUser = db.prepare("SELECT username FROM users WHERE id = ?").get(userId);
    const result = db.prepare("DELETE FROM user_badges WHERE user_id = ? AND badge_id = ?").run(userId, idCheck.normalized);
    if (result.changes === 0) {
      res.status(404).json({ error: "Badge assignment not found." });
      return;
    }
    recordAuditLog({
      action: "badge_revoked",
      actor: {
        id: req.authUser.id,
        username: req.authUser.username,
        role: req.authUser.role
      },
      targetUserId: userId,
      targetUsername: targetUser?.username || "",
      reason: typeof req.body?.reason === "string" && req.body.reason.trim() ? req.body.reason.trim().slice(0, 300) : `Revoked badge "${idCheck.normalized}"`
    });
    res.json({
      success: true,
      userId,
      badges: getAwardedBadgesForUser(userId)
    });
  });
  app.get("/api/profiles/featured", (_req, res) => {
    const rows = db.prepare(
      `SELECT u.username, u.email_verified, p.display_name, p.bio, p.avatar_url, p.accent_color, p.views_count
         FROM users u
         JOIN profiles p ON p.user_id = u.id
         WHERE p.is_published = 1 AND u.account_status = 'active'
         ORDER BY p.views_count DESC, u.created_at DESC
         LIMIT 12`
    ).all();
    res.json({
      profiles: rows.map((r) => ({
        username: r.username,
        emailVerified: Boolean(r.email_verified),
        displayName: r.display_name,
        bio: r.bio,
        avatarUrl: r.avatar_url,
        accentColor: r.accent_color,
        viewsCount: r.views_count
      }))
    });
  });
  app.get("/api/profiles/:username", (req, res) => {
    const check = validateUsername(req.params.username);
    if (!check.valid) {
      res.status(404).json({ error: "Profile not found." });
      return;
    }
    const user = db.prepare("SELECT id, username, email_verified, account_status, created_at FROM users WHERE username = ?").get(check.normalized);
    if (!user) {
      res.status(404).json({ error: "Profile not found." });
      return;
    }
    const viewer = resolveOptionalUser(req);
    const isAdminViewer = viewer?.role === "owner" || viewer?.role === "admin";
    if (user.account_status === "suspended" && !isAdminViewer) {
      res.status(404).json({ error: "Profile not found." });
      return;
    }
    refreshExpiredPremiumIfNeeded(user.id);
    const profile = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(user.id);
    if (!profile) {
      res.status(404).json({ error: "Profile not found." });
      return;
    }
    const isOwner = viewer?.id === user.id;
    if (!profile.is_published && !isOwner) {
      res.status(404).json({ error: "Profile is currently private." });
      return;
    }
    const socialLinks = db.prepare("SELECT * FROM social_links WHERE user_id = ? AND enabled = 1 ORDER BY sort_order ASC").all(user.id);
    const customButtons = db.prepare("SELECT * FROM custom_buttons WHERE user_id = ? AND enabled = 1 ORDER BY sort_order ASC").all(user.id);
    const badges = getAwardedBadgesForUser(user.id);
    res.json({
      isOwnerPreview: isOwner && !profile.is_published,
      profile: serializeProfile(user, profile),
      socialLinks: socialLinks.map(serializeSocialLink),
      customButtons: customButtons.map(serializeCustomButton),
      badges
    });
  });
  app.post("/api/profiles/:username/view", publicEventLimiter, (req, res) => {
    const check = validateUsername(req.params.username);
    if (!check.valid) {
      res.status(404).json({ error: "Profile not found." });
      return;
    }
    const row = db.prepare(
      `SELECT u.id, p.is_published, p.views_count
         FROM users u JOIN profiles p ON p.user_id = u.id
         WHERE u.username = ?`
    ).get(check.normalized);
    if (!row || !row.is_published) {
      res.status(404).json({ error: "Profile not found." });
      return;
    }
    const viewer = resolveOptionalUser(req);
    if (viewer?.id === row.id) {
      res.json({ viewsCount: row.views_count, counted: false });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const referrer = normalizeReferrer(req.body?.referrer || req.get("referer"));
    const deviceType = detectDeviceType(req.get("user-agent"));
    db.transaction(() => {
      db.prepare("UPDATE profiles SET views_count = views_count + 1 WHERE user_id = ?").run(row.id);
      db.prepare(
        `INSERT INTO analytics_events (user_id, event_type, target_id, target_label, referrer, device_type, created_at)
         VALUES (?, 'view', '', '', ?, ?, ?)`
      ).run(row.id, referrer, deviceType, now);
    })();
    res.json({ viewsCount: row.views_count + 1, counted: true });
  });
  app.post("/api/profiles/:username/click", publicEventLimiter, (req, res) => {
    const check = validateUsername(req.params.username);
    if (!check.valid) {
      res.status(404).json({ error: "Profile not found." });
      return;
    }
    const { type, id } = req.body ?? {};
    if (type !== "social" && type !== "button" || typeof id !== "string" || !id) {
      res.status(400).json({ error: "Invalid click target." });
      return;
    }
    const user = db.prepare("SELECT id FROM users WHERE username = ?").get(check.normalized);
    if (!user) {
      res.status(404).json({ error: "Profile not found." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const referrer = normalizeReferrer(req.body?.referrer || req.get("referer"));
    const deviceType = detectDeviceType(req.get("user-agent"));
    if (type === "social") {
      const link = db.prepare("SELECT id, platform, label FROM social_links WHERE id = ? AND user_id = ?").get(id, user.id);
      if (!link) {
        res.status(404).json({ error: "Link not found." });
        return;
      }
      db.transaction(() => {
        db.prepare("UPDATE social_links SET clicks_count = clicks_count + 1 WHERE id = ?").run(link.id);
        db.prepare(
          `INSERT INTO analytics_events (user_id, event_type, target_id, target_label, referrer, device_type, created_at)
           VALUES (?, 'social_click', ?, ?, ?, ?, ?)`
        ).run(user.id, link.id, link.label || link.platform, referrer, deviceType, now);
      })();
      res.json({ recorded: true });
      return;
    }
    const btn = db.prepare("SELECT id, title FROM custom_buttons WHERE id = ? AND user_id = ?").get(id, user.id);
    if (!btn) {
      res.status(404).json({ error: "Button not found." });
      return;
    }
    db.transaction(() => {
      db.prepare("UPDATE custom_buttons SET clicks_count = clicks_count + 1 WHERE id = ?").run(btn.id);
      db.prepare(
        `INSERT INTO analytics_events (user_id, event_type, target_id, target_label, referrer, device_type, created_at)
         VALUES (?, 'button_click', ?, ?, ?, ?, ?)`
      ).run(user.id, btn.id, btn.title, referrer, deviceType, now);
    })();
    res.json({ recorded: true });
  });
  if (options?.serveFrontend !== false) {
    const staticOptions = {
      index: false,
      fallthrough: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(`${import_path4.default.sep}index.html`)) {
          res.setHeader("Cache-Control", "no-cache");
        } else if (filePath.includes(`${import_path4.default.sep}assets${import_path4.default.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
      }
    };
    const staticHandlers = /* @__PURE__ */ new Map();
    app.use((req, res, next) => {
      if (req.path === "/api" || req.path.startsWith("/api/") || req.path.startsWith("/uploads/")) {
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
        handler = import_express.default.static(frontendDistDir, staticOptions);
        staticHandlers.set(frontendDistDir, handler);
      }
      handler(req, res, next);
    });
    app.get("*", (req, res, next) => {
      if (req.path === "/api" || req.path.startsWith("/api/") || req.path.startsWith("/uploads/")) {
        next();
        return;
      }
      if (req.path.startsWith("/assets/") || req.path.startsWith("/src/assets/") || import_path4.default.posix.extname(req.path) !== "") {
        res.status(404).type("text/plain").send("Not Found");
        return;
      }
      const frontendDistDir = resolveFrontendDistDir();
      const indexFile = frontendDistDir ? import_path4.default.join(frontendDistDir, "index.html") : null;
      if (!indexFile || !import_fs3.default.existsSync(indexFile)) {
        res.status(404).type("text/plain").send("Frontend build not found.");
        return;
      }
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(indexFile);
    });
  }
  return app;
}

// backend/server.ts
async function startBackend() {
  const envCheck = validateEnvironment();
  if (!envCheck.valid) {
    console.warn(`[vexra-backend] Missing environment variables: ${envCheck.missing.join(", ")}`);
    if (process.env.STRICT_ENV_VALIDATION === "true") {
      throw new Error(`Missing required environment variables: ${envCheck.missing.join(", ")}`);
    }
  }
  await initDatabase();
  const app = createBackendApp();
  const port = Number(process.env.PORT || 8080);
  const server = app.listen(port, "0.0.0.0", () => {
    const smtp = getSmtpStatus();
    console.log(`[vexra-backend] Listening on port ${port}`);
    console.log(
      `[vexra-backend] SMTP configured=${smtp.configured} host=${smtp.host} port=${smtp.port} secure=${smtp.secure} from=${smtp.from}${smtp.missingVars.length ? ` missing=${smtp.missingVars.join(",")}` : ""}`
    );
  });
  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}
startBackend().catch((err) => {
  console.error("[vexra-backend] Fatal startup error:", err);
  process.exit(1);
});
