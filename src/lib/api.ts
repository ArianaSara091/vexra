import {
  AdminUserBadgeEntry,
  AnalyticsResponse,
  AuthUser,
  AwardedBadge,
  BadgeCatalogItem,
  BadgeDefinition,
  BadgeRequestEntry,
  CustomButton,
  DashboardBundle,
  FeaturedProfile,
  ProfileData,
  SocialLink,
  UploadedFileItem,
  UserEntitlements,
} from '../types';

const API_BASE = ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL || '').replace(
  /\/+$/,
  ''
);

// Session token held strictly in JS memory (never localStorage/sessionStorage)
let memoryBearerToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryBearerToken = token;
}

export const setAccessToken = setAuthToken;

export function getAuthToken(): string | null {
  return memoryBearerToken;
}

export function resolveMediaUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('/uploads/') && API_BASE) {
    return `${API_BASE}${url}`;
  }
  return url;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'vexra-client');
  if (memoryBearerToken) {
    headers.set('Authorization', `Bearer ${memoryBearerToken}`);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data as T;
}

const request = apiRequest;

export const api = {
  checkUsername(username: string) {
    return request<{ available: boolean; normalized: string; error?: string }>(
      `/api/auth/check-username/${encodeURIComponent(username)}`
    );
  },

  register(payload: { username: string; email: string; password: string; displayName?: string }) {
    return request<{
      token: string;
      user: AuthUser;
      emailSent: boolean;
      smtpConfigured: boolean;
      emailError?: string;
      code?: string;
      responseCode?: number;
      message?: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { identifier: string; password: string }) {
    return request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  me() {
    return request<{ user: AuthUser }>('/api/auth/me');
  },

  logout() {
    return request<{ success: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  resendVerification() {
    return request<{
      success: boolean;
      alreadyVerified?: boolean;
      emailSent: boolean;
      smtpConfigured: boolean;
      message: string;
      error?: string;
      code?: string;
      responseCode?: number;
    }>('/api/auth/resend-verification', { method: 'POST' });
  },

  getSmtpStatus() {
    return request<{
      configured: boolean;
      host: string;
      port: number;
      secure: boolean;
      requireTls: boolean;
      from: string;
      hasUser: boolean;
      hasPass: boolean;
      missingVars: string[];
    }>('/api/auth/smtp-status');
  },

  getSmtpDiagnostic() {
    return request<{
      ok: boolean;
      configured: boolean;
      host: string;
      port: number;
      secure: boolean;
      requireTls: boolean;
      from: string;
      hasUser: boolean;
      hasPass: boolean;
      missingVars: string[];
      error?: string;
      code?: string;
      responseCode?: number;
      command?: string;
      checkedAt: string;
    }>('/api/dashboard/smtp-diagnostic');
  },

  verifyEmail(token: string) {
    return request<{ success: boolean; message: string }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  forgotPassword(email: string) {
    return request<{
      success: boolean;
      emailSent?: boolean;
      smtpConfigured: boolean;
      message: string;
      error?: string;
    }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  resetPassword(token: string, newPassword: string) {
    return request<{ success: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    });
  },

  changePassword(currentPassword: string, newPassword: string) {
    return request<{ success: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  deleteAccount(password: string) {
    return request<{ success: boolean }>('/api/auth/account', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    });
  },

  getDashboard() {
    return request<DashboardBundle>('/api/dashboard/profile');
  },

  updateProfile(payload: Partial<ProfileData> & { username?: string }) {
    return request<{ user: AuthUser; profile: ProfileData }>('/api/dashboard/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  saveSocialLinks(links: Array<Partial<SocialLink>>) {
    return request<{ socialLinks: SocialLink[] }>('/api/dashboard/social-links', {
      method: 'PUT',
      body: JSON.stringify({ links }),
    });
  },

  saveCustomButtons(buttons: Array<Partial<CustomButton>>) {
    return request<{ customButtons: CustomButton[] }>('/api/dashboard/custom-buttons', {
      method: 'PUT',
      body: JSON.stringify({ buttons }),
    });
  },

  uploadMedia(category: UploadedFileItem['category'], file: File, apply = true) {
    const form = new FormData();
    form.append('file', file);
    return request<{ file: UploadedFileItem; url: string }>(
      `/api/dashboard/upload/${category}?apply=${apply ? 'true' : 'false'}`,
      {
        method: 'POST',
        body: form,
      }
    );
  },

  deleteFile(fileId: string) {
    return request<{ success: boolean }>(`/api/dashboard/files/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
    });
  },

  getAnalytics(range: '7d' | '30d' | 'all' = '7d') {
    return request<AnalyticsResponse>(`/api/dashboard/analytics?range=${range}`);
  },

  exportProfile() {
    return request<Record<string, unknown>>('/api/dashboard/export');
  },

  getFeaturedProfiles() {
    return request<{ profiles: FeaturedProfile[] }>('/api/profiles/featured');
  },

  getPublicProfile(username: string) {
    return request<{
      isOwnerPreview: boolean;
      profile: ProfileData;
      socialLinks: SocialLink[];
      customButtons: CustomButton[];
      badges: AwardedBadge[];
    }>(`/api/profiles/${encodeURIComponent(username)}`);
  },

  recordView(username: string, referrer: string) {
    return request<{ viewsCount: number; counted: boolean }>(
      `/api/profiles/${encodeURIComponent(username)}/view`,
      {
        method: 'POST',
        body: JSON.stringify({ referrer }),
      }
    );
  },

  recordClick(username: string, type: 'social' | 'button', id: string) {
    return request<{ recorded: boolean }>(`/api/profiles/${encodeURIComponent(username)}/click`, {
      method: 'POST',
      body: JSON.stringify({ type, id }),
    });
  },

  getAdminStatus() {
    return request<{ isAdmin: boolean; canClaimFirstAdmin: boolean }>('/api/admin/status');
  },

  claimFirstAdmin() {
    return request<{ user: AuthUser }>('/api/admin/claim', {
      method: 'POST',
    });
  },

  getAdminBadges() {
    return request<{ badges: BadgeDefinition[] }>('/api/admin/badges');
  },

  getBadgeCatalog() {
    return request<{ entitlements: UserEntitlements; badges: BadgeCatalogItem[] }>('/api/badges');
  },

  createStripeCheckout(product: 'premium' | 'image-host') {
    const endpoint =
      product === 'premium' ? '/api/stripe/checkout/premium' : '/api/stripe/checkout/image-host';
    return request<{ url: string }>(endpoint, {
      method: 'POST',
    });
  },

  triggerBadgeAction(
    badgeId: string,
    payload?: {
      amountEur?: number;
      recipientUsername?: string;
      giftProduct?: 'premium' | 'image-host';
      notes?: string;
    }
  ) {
    return request<{
      status?: string;
      url?: string;
      actionUrl?: string;
      message?: string;
    }>(`/api/badges/${encodeURIComponent(badgeId)}/action`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  createBadge(payload: {
    id?: string;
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
  }) {
    return request<{ badge: BadgeDefinition }>('/api/admin/badges', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateBadge(
    id: string,
    payload: {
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
    }
  ) {
    return request<{ badge: BadgeDefinition }>(`/api/admin/badges/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteBadge(id: string) {
    return request<{ success: boolean }>(`/api/admin/badges/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  uploadBadgeSvg(file: File) {
    const form = new FormData();
    form.append('file', file);
    return request<{ svgIcon: string }>('/api/admin/badges/upload-svg', {
      method: 'POST',
      body: form,
    });
  },

  searchAdminUsers(query: string) {
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    return request<{ users: AdminUserBadgeEntry[] }>(`/api/admin/users${qs}`);
  },

  updateAdminUserEntitlements(userId: string, payload: Partial<UserEntitlements>) {
    return request<{
      userId: string;
      entitlements: UserEntitlements;
      newlyAwarded: string[];
      badges: AwardedBadge[];
      message: string;
    }>(`/api/admin/users/${encodeURIComponent(userId)}/entitlements`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getAdminBadgeRequests() {
    return request<{ requests: BadgeRequestEntry[] }>('/api/admin/badge-requests');
  },

  confirmBadgeRequest(requestId: string) {
    return request<{ success: boolean; awardedBadges: string[]; message: string }>(
      `/api/admin/badge-requests/${encodeURIComponent(requestId)}/confirm`,
      { method: 'POST' }
    );
  },

  rejectBadgeRequest(requestId: string) {
    return request<{ success: boolean; message: string }>(
      `/api/admin/badge-requests/${encodeURIComponent(requestId)}/reject`,
      { method: 'POST' }
    );
  },

  awardBadge(userId: string, badgeId: string) {
    return request<{ userId: string; badge: AwardedBadge; badges: AwardedBadge[] }>(
      `/api/admin/users/${encodeURIComponent(userId)}/badges`,
      {
        method: 'POST',
        body: JSON.stringify({ badgeId }),
      }
    );
  },

  revokeBadge(userId: string, badgeId: string) {
    return request<{ success: boolean; userId: string; badges: AwardedBadge[] }>(
      `/api/admin/users/${encodeURIComponent(userId)}/badges/${encodeURIComponent(badgeId)}`,
      {
        method: 'DELETE',
      }
    );
  },
};
