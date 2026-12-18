import type { AccountStatus, UserRole } from '../types';

export interface AuthUser {
  id: string;
  accountNumber?: number | null;
  username: string;
  email: string;
  emailVerified: boolean;
  isAdmin?: boolean;
  hasOwnerBadge?: boolean;
  role?: UserRole;
  accountStatus?: AccountStatus;
  createdAt: string;
}

export type {
  AccountStatus,
  AdminIntegrationsStatus,
  AdminOverviewResponse,
  AdminPremiumMember,
  AdminSettingsData,
  AdminStaffMember,
  AdminUserBadgeEntry,
  AuditLogEntry,
  AwardRule,
  AwardedBadge,
  BadgeCatalogItem,
  BadgeCategory,
  BadgeDefinition,
  BadgeRequestEntry,
  GiveawayWinnerEntry,
  PremiumDurationOption,
  PublicSiteContentResponse,
  SiteContentItem,
  SiteContentKind,
  SiteContentTone,
  UserEntitlements,
  UserRole,
} from '../types';

export type ProfileEffect = 'none' | 'snow' | 'rain' | 'starfield' | 'embers' | 'scanlines';
export type CursorPreset = 'default' | 'ring' | 'dot' | 'crosshair' | 'spark' | 'custom';
export type BackgroundType = 'image' | 'video' | 'none';
export type LayoutAlign = 'center' | 'left';
export type ButtonStyle = 'glass' | 'solid' | 'outline';

export interface ProfileConfig {
  username: string;
  emailVerified: boolean;
  createdAt?: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  avatarDecorationUrl?: string;
  backgroundUrl: string;
  backgroundType: BackgroundType;
  backgroundBlur: number;
  backgroundOpacity: number;
  musicUrl: string;
  musicTitle: string;
  musicArtist: string;
  musicCoverUrl: string;
  musicAutoplay: boolean;
  musicVisible: boolean;
  cursorPreset: CursorPreset;
  cursorUrl: string;
  cursorTrail: boolean;
  fontFamily: string;
  accentColor: string;
  cardOpacity: number;
  cardBlur: number;
  cardRadius: number;
  cardBorderGlow: boolean;
  layoutAlign: LayoutAlign;
  profileEffect: ProfileEffect;
  customCss?: string;
  clickToEnter: boolean;
  enterText: string;
  showViews: boolean;
  isPublished: boolean;
  viewsCount: number;
  updatedAt: string;
}

export interface SocialLink {
  id: string;
  platform: string;
  url: string;
  label: string;
  sortOrder: number;
  enabled: boolean;
  clicksCount: number;
}

export interface CustomButton {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  icon: string;
  style: ButtonStyle;
  sortOrder: number;
  enabled: boolean;
  clicksCount: number;
}

export interface FeaturedProfile {
  username: string;
  emailVerified: boolean;
  displayName: string;
  bio: string;
  avatarUrl: string;
  accentColor: string;
  viewsCount: number;
}

export interface AnalyticsResponse {
  range: '7d' | '30d' | 'all';
  summary: {
    totalViews: number;
    totalClicks: number;
    ctr: number;
    rangeViews: number;
    rangeClicks: number;
  };
  series: Array<{
    date: string;
    views: number;
    clicks: number;
  }>;
  topTargets: Array<{
    id: string;
    kind: 'social' | 'button';
    name: string;
    url: string;
    clicks: number;
  }>;
  devices: Record<string, number>;
  referrers: Array<{ source: string; count: number }>;
}

export const HERO_BACKDROP_URL = '/src/assets/images/vexra_hero_backdrop_1795957891128.jpg';

export const PRESET_BACKGROUNDS = [
  {
    id: 'abyss',
    name: 'Cobalt Abyss',
    url: '/src/assets/images/preset_bg_abyss_1795957890963.jpg',
    type: 'image' as BackgroundType,
  },
  {
    id: 'monolith',
    name: 'Basalt Monolith',
    url: '/src/assets/images/preset_bg_monolith_1795957892447.jpg',
    type: 'image' as BackgroundType,
  },
  {
    id: 'chrome',
    name: 'Liquid Chrome',
    url: '/src/assets/images/preset_bg_chrome_1795957891689.jpg',
    type: 'image' as BackgroundType,
  },
  {
    id: 'obsidian',
    name: 'Pure Obsidian',
    url: '',
    type: 'none' as BackgroundType,
  },
];

export const PRESET_AVATARS = [
  {
    id: 'orb',
    name: 'Obsidian Orb',
    url: '/src/assets/images/preset_avatar_orb_1795957892439.jpg',
  },
];

export const PROFILE_FONTS = [
  { name: 'Outfit', label: 'Outfit', style: 'Geometric Display' },
  { name: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', style: 'Clean Editorial' },
  { name: 'Syne', label: 'Syne', style: 'Bold Avant-Garde' },
  { name: 'JetBrains Mono', label: 'JetBrains Mono', style: 'Precision Monospace' },
  { name: 'Cormorant Garamond', label: 'Cormorant Garamond', style: 'Luxury Serif' },
  { name: 'Oswald', label: 'Oswald', style: 'Tall Condensed' },
  { name: 'Space Mono', label: 'Space Mono', style: 'Technical Mono' },
];

export const PROFILE_EFFECTS: Array<{ id: ProfileEffect; name: string; description: string }> = [
  { id: 'none', name: 'None', description: 'Clean obsidian canvas without particle overlays.' },
  { id: 'starfield', name: 'Starfield', description: 'Slow drifting deep-space silver light motes.' },
  { id: 'snow', name: 'Snowfall', description: 'Soft ambient snow particles across the viewport.' },
  { id: 'rain', name: 'Midnight Rain', description: 'Slanted fine rain streaks with subtle mist.' },
  { id: 'embers', name: 'Blue Embers', description: 'Rising micro-sparks tinted to your accent color.' },
  { id: 'scanlines', name: 'CRT Scanlines', description: 'Subtle horizontal monitor line texture.' },
];

export const CURSOR_PRESETS: Array<{ id: CursorPreset; name: string; description: string }> = [
  { id: 'default', name: 'System Default', description: 'Standard operating system pointer.' },
  { id: 'ring', name: 'Electric Ring', description: 'Minimal circular halo tracking pointer motion.' },
  { id: 'dot', name: 'Precision Dot', description: 'Tight glowing dot centered on pointer coordinates.' },
  { id: 'crosshair', name: 'Reticle Crosshair', description: 'Fine architectural crosshair lines.' },
  { id: 'spark', name: 'Velocity Halo', description: 'Dynamic ring with responsive click compression.' },
  { id: 'custom', name: 'Custom Image', description: 'Your uploaded PNG, WebP, or CUR cursor.' },
];

export const SOCIAL_PLATFORMS = [
  { id: 'discord', name: 'Discord', placeholder: 'https://discord.com/users/...' },
  { id: 'x', name: 'X / Twitter', placeholder: 'https://x.com/username' },
  { id: 'github', name: 'GitHub', placeholder: 'https://github.com/username' },
  { id: 'instagram', name: 'Instagram', placeholder: 'https://instagram.com/username' },
  { id: 'youtube', name: 'YouTube', placeholder: 'https://youtube.com/@handle' },
  { id: 'tiktok', name: 'TikTok', placeholder: 'https://tiktok.com/@username' },
  { id: 'twitch', name: 'Twitch', placeholder: 'https://twitch.tv/username' },
  { id: 'spotify', name: 'Spotify', placeholder: 'https://open.spotify.com/user/...' },
  { id: 'steam', name: 'Steam', placeholder: 'https://steamcommunity.com/id/...' },
  { id: 'telegram', name: 'Telegram', placeholder: 'https://t.me/username' },
  { id: 'email', name: 'Email', placeholder: 'mailto:you@domain.com' },
  { id: 'website', name: 'Website', placeholder: 'https://yourdomain.com' },
];

export const ACCENT_SWATCHES = [
  '#168BFF',
  '#38BDF8',
  '#E2E8F0',
  '#818CF8',
  '#34D399',
  '#F59E0B',
  '#FB7185',
];
