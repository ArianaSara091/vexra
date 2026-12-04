export type ProfileEffect = 'none' | 'snow' | 'rain' | 'starfield' | 'embers' | 'scanlines';
export type CursorPreset = 'default' | 'ring' | 'dot' | 'crosshair' | 'spark' | 'custom';
export type BackgroundType = 'image' | 'video' | 'none';
export type LayoutAlign = 'center' | 'left';
export type ButtonStyle = 'glass' | 'solid' | 'outline';

export type UserRole = 'owner' | 'admin' | 'staff' | 'user';
export type AccountStatus = 'active' | 'suspended';
export type PremiumDurationOption = '7' | '30' | '90' | 'permanent';
export type SiteContentKind = 'announcement' | 'banner' | 'notification';
export type SiteContentTone = 'info' | 'accent' | 'warning' | 'success';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  emailVerified: boolean;
  isAdmin?: boolean;
  role?: UserRole;
  accountStatus?: AccountStatus;
  createdAt: string;
}

export type BadgeCategory =
  | 'general'
  | 'staff'
  | 'community'
  | 'verified'
  | 'event'
  | 'supporter'
  | 'creator'
  | 'achievement';

export type AwardRule =
  | 'manual'
  | 'staff_role'
  | 'helper_eligibility'
  | 'premium_purchase'
  | 'verified_approval'
  | 'donor_threshold'
  | 'gift_confirmation'
  | 'image_host_purchase';

export interface UserEntitlements {
  staffRole: boolean;
  helperEligible: boolean;
  hasPremium: boolean;
  premiumExpiresAt?: string | null;
  creatorVerified: boolean;
  donatedEur: number;
  giftedCount: number;
  hasImageHost: boolean;
}

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  requirement: string;
  actionLabel: string;
  actionUrl: string;
  awardRule: AwardRule | string;
  awardText: string;
  svgIcon: string;
  category: string;
  color: string;
  sortOrder?: number;
  createdAt: string;
  updatedAt?: string;
  awardedCount?: number;
}

export interface AwardedBadge {
  id: string;
  name: string;
  description: string;
  requirement?: string;
  actionLabel?: string;
  actionUrl?: string;
  awardRule?: string;
  awardText?: string;
  svgIcon: string;
  category: string;
  color: string;
  createdAt: string;
  awardedAt: string;
}

export interface BadgeCatalogItem extends BadgeDefinition {
  earned: boolean;
  awardedAt: string | null;
  requestStatus: 'none' | 'pending' | 'confirmed' | 'rejected';
  latestRequest: {
    status: 'pending' | 'confirmed' | 'rejected';
    amountEur: number;
    recipientUsername: string;
    giftProduct: string;
    updatedAt: string;
  } | null;
}

export interface BadgeRequestEntry {
  id: string;
  userId: string;
  username: string;
  email?: string;
  badgeId: string;
  badgeName: string;
  badgeColor: string;
  awardRule: string;
  requestType: string;
  amountEur: number;
  recipientUsername: string;
  giftProduct: string;
  notes: string;
  status: 'pending' | 'confirmed' | 'rejected';
  reviewedBy: string;
  reviewedAt: string | null;
  createdAt: string;
}

export interface AdminDirectoryUser {
  id: string;
  username: string;
  email: string;
  emailVerified: boolean;
  registrationIpMasked: string;
  countryCode: string;
  createdAt: string;
}

export interface AdminUserBadgeEntry {
  id: string;
  username: string;
  email?: string;
  displayName: string;
  avatarUrl: string;
  emailVerified: boolean;
  isAdmin: boolean;
  role: UserRole;
  accountStatus: AccountStatus;
  statusReason: string;
  viewsCount: number;
  entitlements: UserEntitlements;
  createdAt: string;
  badges: AwardedBadge[];
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actorUserId: string;
  actorUsername: string;
  actorRole: string;
  targetUserId: string;
  targetUsername: string;
  reason: string;
  metadataJson: string;
  createdAt: string;
}

export interface AdminOverviewResponse {
  metrics: {
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    activePremiumUsers: number;
    permanentPremiumUsers: number;
    timedPremiumUsers: number;
    staffCount: number;
    adminCount: number;
    ownerCount: number;
    totalProfileViews: number;
    giveawayCount: number;
    activeContentCount: number;
    auditLogCount: number;
  };
  recentActivity: AuditLogEntry[];
  recentUsers: Array<{
    id: string;
    username: string;
    email?: string;
    displayName: string;
    avatarUrl: string;
    role: UserRole;
    accountStatus: AccountStatus;
    hasPremium: boolean;
    premiumExpiresAt: string | null;
    createdAt: string;
  }>;
}

export interface AdminStaffMember {
  id: string;
  username: string;
  email?: string;
  displayName: string;
  avatarUrl: string;
  role: UserRole;
  accountStatus: AccountStatus;
  staffBadgeAwarded: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPremiumMember {
  id: string;
  username: string;
  email?: string;
  displayName: string;
  avatarUrl: string;
  role: UserRole;
  accountStatus: AccountStatus;
  hasPremium: boolean;
  premiumExpiresAt: string | null;
  isPermanent: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface GiveawayWinnerEntry {
  id: string;
  title: string;
  userId: string;
  username: string;
  durationDays: number | null;
  notes: string;
  awardedBy: string;
  awardedByUsername: string;
  createdAt: string;
}

export interface SiteContentItem {
  id: string;
  kind: SiteContentKind;
  title: string;
  message: string;
  linkLabel: string;
  linkUrl: string;
  tone: SiteContentTone;
  isActive: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicSiteContentResponse {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  registrationsEnabled: boolean;
  items: SiteContentItem[];
}

export interface AdminSettingsData {
  registrationsEnabled: boolean;
  giveawaysEnabled: boolean;
  siteBannersEnabled: boolean;
  staffModerationEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedBy: string;
  updatedAt: string;
}

export interface AdminIntegrationsStatus {
  stripeConfigured: boolean;
  smtpConfigured: boolean;
  discordConfigured: boolean;
}

// TEMPORARY DIAGNOSTIC TYPE - SAFE TO REMOVE AFTER INVESTIGATION
export interface AdminPremiumInvestigationReport {
  searchedUsername: string;
  found: boolean;
  checkedAt: string;
  user: {
    id: string;
    username: string;
    displayName: string;
    role: UserRole;
    accountStatus: AccountStatus;
    hasPremiumFlag: boolean;
    hasActivePremium: boolean;
    premiumExpiresAt: string | null;
    isPermanent: boolean;
    isExpired: boolean;
    createdAt: string;
    updatedAt: string;
  } | null;
  summary: {
    confirmedPaymentOccurred: boolean;
    primarySourceLabel: string;
    primarySourceType:
      | 'stripe_payment'
      | 'admin_premium_grant'
      | 'admin_entitlements_toggle'
      | 'giveaway_winner'
      | 'gift_or_request'
      | 'manual_or_unknown'
      | 'none';
    explanation: string;
    grantedAt: string | null;
    grantedByUsername: string | null;
    grantedByRole: string | null;
  } | null;
  premiumBadge: {
    awarded: boolean;
    badgeId: string;
    awardedByRaw: string;
    awardedByUsername: string;
    awardedByRole: string | null;
    awardedAt: string;
  } | null;
  auditLogs: AuditLogEntry[];
  badgeRequests: Array<{
    id: string;
    badgeId: string;
    requestType: string;
    status: string;
    amountEur: number;
    giftProduct: string;
    requesterUsername: string;
    recipientUsername: string;
    reviewedByUsername: string;
    reviewedAt: string | null;
    notes: string;
    stripeSessionId: string;
    createdAt: string;
  }>;
  giveawayWinners: GiveawayWinnerEntry[];
  stripeFulfillments: Array<{
    checkoutSessionId: string;
    paymentIntentId: string;
    product: string;
    amountTotal: number;
    currency: string;
    status: string;
    awardedBadges: string[];
    createdAt: string;
  }>;
  stripeWebhookEvents: Array<{
    eventId: string;
    eventType: string;
    checkoutSessionId: string;
    paymentIntentId: string;
    product: string;
    paymentStatus: string;
    fulfillmentStatus: string;
    amountTotal: number;
    currency: string;
    createdAt: string;
  }>;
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
  badges: AwardedBadge[];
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
