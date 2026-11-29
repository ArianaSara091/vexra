import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { config } from './config';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new Database(config.dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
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

  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_email_tokens_user_id ON email_tokens(user_id);
  CREATE INDEX IF NOT EXISTS idx_social_links_user_id ON social_links(user_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_custom_buttons_user_id ON custom_buttons(user_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_analytics_user_created ON analytics_events(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_uploaded_files_user ON uploaded_files(user_id, category);
`);

export interface UserRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  email_verified: number;
  created_at: string;
  updated_at: string;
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
