import { CursorPreset, ProfileEffect } from '../types';

export const HERO_BACKDROP_IMAGE = '/src/assets/images/vexra_hero_backdrop_1795957891128.jpg';
export const DEFAULT_AVATAR_IMAGE = '/src/assets/images/preset_avatar_orb_1795957892439.jpg';

export const BACKGROUND_PRESETS = [
  {
    id: 'abyss',
    name: 'Abyssal Beam',
    url: '/src/assets/images/preset_bg_abyss_1795957890963.jpg',
    type: 'image' as const,
  },
  {
    id: 'monolith',
    name: 'Basalt Monolith',
    url: '/src/assets/images/preset_bg_monolith_1795957892447.jpg',
    type: 'image' as const,
  },
  {
    id: 'chrome',
    name: 'Liquid Titanium',
    url: '/src/assets/images/preset_bg_chrome_1795957891689.jpg',
    type: 'image' as const,
  },
  {
    id: 'studio',
    name: 'Obsidian Studio',
    url: '/src/assets/images/vexra_hero_backdrop_1795957891128.jpg',
    type: 'image' as const,
  },
];

export const FONT_OPTIONS = [
  { id: 'Outfit', label: 'Outfit', sample: 'Modern geometric display' },
  { id: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', sample: 'Clean contemporary sans' },
  { id: 'Syne', label: 'Syne', sample: 'Bold avant-garde wide' },
  { id: 'JetBrains Mono', label: 'JetBrains Mono', sample: 'Precision technical monospace' },
  { id: 'Cormorant Garamond', label: 'Cormorant Garamond', sample: 'High-contrast editorial serif' },
  { id: 'Oswald', label: 'Oswald', sample: 'Tall condensed display' },
  { id: 'Space Mono', label: 'Space Mono', sample: 'Minimalist grotesk mono' },
];

export const EFFECT_OPTIONS: Array<{ id: ProfileEffect; label: string; description: string }> = [
  { id: 'none', label: 'None', description: 'Clean static backdrop' },
  { id: 'starfield', label: 'Starfield', description: 'Slow drifting deep-space particles' },
  { id: 'snow', label: 'Snowfall', description: 'Soft ambient winter flakes' },
  { id: 'rain', label: 'Rain', description: 'Diagonal obsidian rain streaks' },
  { id: 'embers', label: 'Embers', description: 'Rising glowing sparks' },
  { id: 'scanlines', label: 'Scanlines', description: 'Subtle horizontal CRT texture' },
];

export const CURSOR_OPTIONS: Array<{ id: CursorPreset; label: string; description: string }> = [
  { id: 'default', label: 'System Default', description: 'Standard operating system cursor' },
  { id: 'ring', label: 'Electric Ring', description: 'Precision ring with center pinpoint' },
  { id: 'dot', label: 'Obsidian Dot', description: 'Minimalist accent dot reticle' },
  { id: 'crosshair', label: 'Crosshair', description: 'Clean technical X/Y reticle' },
  { id: 'spark', label: 'Halo Pulse', description: 'Soft luminous cursor aura' },
  { id: 'custom', label: 'Custom Image', description: 'Use your uploaded PNG/CUR cursor' },
];

export const SOCIAL_PLATFORMS = [
  { id: 'discord', label: 'Discord', placeholder: 'https://discord.com/users/...' },
  { id: 'x', label: 'X / Twitter', placeholder: 'https://x.com/username' },
  { id: 'github', label: 'GitHub', placeholder: 'https://github.com/username' },
  { id: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/username' },
  { id: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@channel' },
  { id: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@username' },
  { id: 'twitch', label: 'Twitch', placeholder: 'https://twitch.tv/username' },
  { id: 'spotify', label: 'Spotify', placeholder: 'https://open.spotify.com/user/...' },
  { id: 'soundcloud', label: 'SoundCloud', placeholder: 'https://soundcloud.com/username' },
  { id: 'steam', label: 'Steam', placeholder: 'https://steamcommunity.com/id/...' },
  { id: 'telegram', label: 'Telegram', placeholder: 'https://t.me/username' },
  { id: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/in/username' },
  { id: 'email', label: 'Email', placeholder: 'mailto:you@domain.com' },
  { id: 'website', label: 'Website', placeholder: 'https://your-site.com' },
];

export const ACCENT_SWATCHES = [
  '#168BFF',
  '#E2E8F0',
  '#38BDF8',
  '#6366F1',
  '#10B981',
  '#F59E0B',
  '#F43F5E',
];

export function isSafeDisplayUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}
