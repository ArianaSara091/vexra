export type ProfileEffect = 'none' | 'snow' | 'rain' | 'starfield' | 'embers' | 'scanlines';
export type CursorPreset = 'default' | 'ring' | 'dot' | 'crosshair' | 'spark' | 'custom';
export type BackgroundType = 'image' | 'video' | 'none';
export type LayoutAlign = 'center' | 'left';
export type ButtonStyle = 'glass' | 'solid' | 'outline';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
}

export interface ProfileData {
  username: string;
  emailVerified: boolean;
  createdAt?: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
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

export interface UploadedFileItem {
  id: string;
  category: 'avatar' | 'background' | 'music' | 'music_cover' | 'cursor';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  createdAt: string;
}

export interface DashboardBundle {
  user: AuthUser;
  profile: ProfileData;
  socialLinks: SocialLink[];
  customButtons: CustomButton[];
  uploadedFiles: UploadedFileItem[];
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
  range: string;
  summary: {
    totalViews: number;
    totalClicks: number;
    ctr: number;
    periodViews: number;
    periodClicks: number;
  };
  series: Array<{ date: string; views: number; clicks: number }>;
  topTargets: Array<{
    id: string;
    type: 'social' | 'button';
    name: string;
    url: string;
    clicks: number;
  }>;
  devices: Array<{ device: string; count: number }>;
  referrers: Array<{ referrer: string; count: number }>;
  recentEvents: Array<{
    id: number;
    eventType: 'view' | 'social_click' | 'button_click';
    targetLabel: string;
    referrer: string;
    deviceType: string;
    createdAt: string;
  }>;
}
