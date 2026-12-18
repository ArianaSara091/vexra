import {
  AccountStatus,
  AdminIntegrationsStatus,
  AdminOverviewResponse,
  AdminPremiumInvestigationReport,
  AdminPremiumMember,
  AdminSettingsData,
  AdminStaffMember,
  AdminUserBadgeEntry,
  AnalyticsResponse,
  AuditLogEntry,
  AuthUser,
  AwardedBadge,
  BadgeCatalogItem,
  BadgeDefinition,
  BadgeRequestEntry,
  CustomButton,
  DashboardBundle,
  FeaturedProfile,
  GiveawayWinnerEntry,
  PremiumDurationOption,
  ProfileData,
  PublicSiteContentResponse,
  SiteContentItem,
  SiteContentKind,
  SiteContentTone,
  SocialLink,
  UploadedFileItem,
  UserEntitlements,
  UserRole,
} from '../types';

declare const __VEXRA_API_URL__: string;

const API_BASE = __VEXRA_API_URL__.replace(/\/+$/, '');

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
  searchTokenTransferUsers(query: string) {
    return request<{ users: Array<{ userId: string; username: string }> }>(`/api/shop/tokens/users/search?q=${encodeURIComponent(query)}`);
  },
  transferTokens(userId: string, amount: number) {
    return request<{ success: boolean; balance: number; recipient: { username: string }; amount: number }>('/api/shop/tokens/transfer', { method: 'POST', body: JSON.stringify({ userId, amount }) });
  },
  getTokenShop() {
    return request<{ balance: number; packs: Array<{ id: string; tokens: number; priceEur: number; label: string }>; transactions: Array<{ id: string; amount: number; balance_after: number; type: string; description: string; created_at: string }> }>('/api/shop/tokens');
  },
  buyTokenPack(packId: string) {
    return request<{ url: string }>('/api/shop/tokens/checkout', { method: 'POST', body: JSON.stringify({ packId }) });
  },
  getChristmasTree() {
    return request<{ ornaments: Array<{ id: string; username: string; color: string; createdAt: string }>; decoratedToday: boolean; balance: number; totalOrnaments: number; roleEarned: boolean }>('/api/christmas-tree');
  },
  addChristmasOrnament(color: string) {
    return request<{ success: boolean; ornament: { id: string; username: string; color: string; createdAt: string }; balance: number; awardedTokens: number; roleEarned: boolean; firstTime: boolean }>('/api/christmas-tree/ornaments', {
      method: 'POST',
      body: JSON.stringify({ color }),
    });
  },
  getFriends() {
    return request<{ friends: Array<{ userId: string; username: string; friendsSince: string; online: boolean | number }>; incoming: Array<{ id: string; userId: string; username: string; createdAt: string }>; outgoing: Array<{ id: string; userId: string; username: string; createdAt: string }>; blocked: Array<{ userId: string; username: string; blockedAt: string }> }>('/api/friends');
  },
  searchFriendsUsers(query: string) {
    return request<{ users: Array<{ userId: string; username: string; online: boolean | number; isFriend: boolean | number; requestSent: boolean | number; requestReceived: boolean | number }> }>(`/api/friends/search?q=${encodeURIComponent(query)}`);
  },
  sendFriendRequest(userId: string) {
    return request<{ success: boolean; username: string }>('/api/friends/requests', { method: 'POST', body: JSON.stringify({ userId }) });
  },
  respondFriendRequest(requestId: string, decision: 'accepted' | 'rejected') {
    return request<{ success: boolean; status: string }>(`/api/friends/requests/${encodeURIComponent(requestId)}`, { method: 'PATCH', body: JSON.stringify({ decision }) });
  },
  removeFriend(userId: string) {
    return request<{ success: boolean }>(`/api/friends/${encodeURIComponent(userId)}`, { method: 'DELETE' });
  },
  blockFriendUser(userId: string) {
    return request<{ success: boolean }>(`/api/friends/blocks/${encodeURIComponent(userId)}`, { method: 'POST', body: JSON.stringify({}) });
  },
  unblockFriendUser(userId: string) {
    return request<{ success: boolean }>(`/api/friends/blocks/${encodeURIComponent(userId)}`, { method: 'DELETE' });
  },
  getClans() {
    return request<{ clans: Array<{ id: string; name: string; tag: string; description: string; iconUrl: string; bannerUrl: string; color: string; guildTagIcon: string; ownerUserId: string; createdAt: string; memberCount: number }>; membership: { clanId: string; role: string } | null; balance: number; createCost: number }>('/api/clans');
  },
  createClan(payload: { name: string; tag: string; description: string }) {
    return request<{ success: boolean; clanId: string; message: string }>('/api/clans', { method: 'POST', body: JSON.stringify(payload) });
  },
  getClanDetails(clanId: string) {
    return request<{ clan: { id: string; name: string; tag: string; description: string; iconUrl: string; bannerUrl: string; color: string; guildTagIcon: string; ownerUserId: string; createdAt: string; memberCount: number }; members: Array<{ userId: string; username: string; joinedAt: string; rank: number; rankName: string }>; myRank: number; canManage: boolean; ownApplication: { id: string; message: string; status: 'pending' | 'accepted' | 'rejected'; createdAt: string; reviewedAt: string | null } | null; clanPermissions: Record<5 | 3, { manageApplications: boolean; manageMembers: boolean; manageRoles: boolean; manageClanSettings: boolean }> }>(`/api/clans/${encodeURIComponent(clanId)}`);
  },
  updateClanPermissions(clanId: string, permissions: Record<5 | 3, { manageApplications: boolean; manageMembers: boolean; manageRoles: boolean; manageClanSettings: boolean }>) {
    return request<{ success: boolean }>(`/api/clans/${encodeURIComponent(clanId)}/permissions`, { method: 'PUT', body: JSON.stringify({ permissions }) });
  },
  updateClanSettings(clanId: string, payload: { name: string; tag: string; description: string; iconUrl: string; bannerUrl: string; guildTagIcon: string }) {
    return request<{ success: boolean }>(`/api/clans/${encodeURIComponent(clanId)}/settings`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  applyToClan(clanId: string, message: string) {
    return request<{ success: boolean; applicationId: string; status: 'pending'; message: string }>(`/api/clans/${encodeURIComponent(clanId)}/applications`, { method: 'POST', body: JSON.stringify({ message }) });
  },
  getClanApplications(clanId: string) {
    return request<{ applications: Array<{ id: string; userId: string; username: string; message: string; status: 'pending'; createdAt: string; reviewedAt: string | null }> }>(`/api/clans/${encodeURIComponent(clanId)}/applications`);
  },
  reviewClanApplication(clanId: string, applicationId: string, decision: 'accepted' | 'rejected') {
    return request<{ success: boolean; status: string }>(`/api/clans/${encodeURIComponent(clanId)}/applications/${encodeURIComponent(applicationId)}`, { method: 'PATCH', body: JSON.stringify({ decision }) });
  },
  addClanMember(clanId: string, username: string) {
    return request<{ success: boolean; username: string }>(`/api/clans/${encodeURIComponent(clanId)}/members`, { method: 'POST', body: JSON.stringify({ username }) });
  },
  setClanMemberRank(clanId: string, userId: string, rank: number) {
    return request<{ success: boolean }>(`/api/clans/${encodeURIComponent(clanId)}/members/${encodeURIComponent(userId)}`, { method: 'PATCH', body: JSON.stringify({ rank }) });
  },
  leaveClan(clanId: string) {
    return request<{ success: boolean }>(`/api/clans/${encodeURIComponent(clanId)}/leave`, { method: 'POST', body: JSON.stringify({}) });
  },
  removeClanMember(clanId: string, userId: string) {
    return request<{ success: boolean }>(`/api/clans/${encodeURIComponent(clanId)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' });
  },
  getRewards() {
    return request<{ referral: { code: string; points: number; invitedCount: number; invited: Array<{ id: string; username: string; verified: boolean; pointsAwarded: number; createdAt: string }> }; rewards: Array<{ id: string; name: string; description: string; image_url: string; points_cost: number }>; claims: Array<{ id: string; order_id: string; reward_name: string; points_cost: number; status: 'Pending' | 'Pending Delivery' | 'Completed'; created_at: string; updated_at: string }> }>('/api/rewards');
  },
  claimReward(rewardId: string) {
    return request<{ success: boolean; claim: { orderId: string; name: string }; discordUrl: string; message: string }>('/api/rewards/claim', { method: 'POST', body: JSON.stringify({ rewardId }) });
  },
  getAdminRewards() {
    return request<{ rewards: Array<{ id: string; name: string; description: string; image_url: string; points_cost: number; active: number }>; claims: Array<{ id: string; order_id: string; username: string; email: string; reward_name: string; points_cost: number; status: string; created_at: string }> }>('/api/admin/rewards');
  },
  createAdminReward(payload: { name: string; description: string; imageUrl: string; pointsCost: number }) {
    return request<{ success: boolean; id: string }>('/api/admin/rewards', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateAdminReward(id: string, payload: { name: string; description: string; imageUrl: string; pointsCost: number; active: boolean }) {
    return request<{ success: boolean }>(`/api/admin/rewards/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
  },
  deleteAdminReward(id: string) {
    return request<{ success: boolean }>(`/api/admin/rewards/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  updateRewardClaimStatus(id: string, status: 'Pending' | 'Pending Delivery' | 'Completed') {
    return request<{ success: boolean }>(`/api/admin/reward-claims/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
  },

  getAvatarDecorations() {
    return request<{ balance: number; equippedUrl: string; items: Array<{ id: string; name: string; description: string; imageUrl: string; category: string; collectionName: string; collectionDescription: string; collectionBadge: string; collectionBackground: string; priceTokens: number; sortOrder: number; owned: number; equipped: number }> }>('/api/avatar-decorations');
  },
  buyAvatarDecoration(id: string) {
    return request<{ success: boolean; balance: number; name: string }>(`/api/avatar-decorations/${encodeURIComponent(id)}/purchase`, { method: 'POST' });
  },
  equipAvatarDecoration(id: string) {
    return request<{ success: boolean; avatarDecorationUrl: string }>(`/api/avatar-decorations/${encodeURIComponent(id)}/equip`, { method: 'POST' });
  },
  unequipAvatarDecoration() {
    return request<{ success: boolean; avatarDecorationUrl: string }>('/api/avatar-decorations/equip', { method: 'DELETE' });
  },
  syncAvatarDecorationSource() {
    return request<{ success: boolean; imported: number; defaultPriceTokens: number }>('/api/admin/avatar-decorations/sync-source', { method: 'POST', body: JSON.stringify({ confirmRights: true }) });
  },
  importAvatarDecorations(items: Array<{ id: string; name: string; description?: string; imageUrl: string; category?: string; priceTokens: number; sortOrder?: number; active?: boolean; sourceUrl?: string }>) {
    return request<{ success: boolean; imported: number }>('/api/admin/avatar-decorations/import', { method: 'POST', body: JSON.stringify({ items }) });
  },
  getShopProducts() {
    return request<{ products: Array<{ id: string; name: string; description: string; imageUrl: string; category: string; rewardType: string; stripeEnabled: number; stripePriceCents: number; tokenEnabled: number; tokenPrice: number }> }>('/api/shop/products');
  },
  checkoutShopProduct(productId: string) {
    return request<{ url: string }>(`/api/shop/products/${encodeURIComponent(productId)}/checkout`, { method: 'POST' });
  },
  purchaseShopProduct(productId: string) {
    return request<{ success: boolean; orderId: string; balance: number; status: string }>(`/api/shop/products/${encodeURIComponent(productId)}/purchase`, { method: 'POST' });
  },
  getAdminTokenUser(identifier: string) {
    return request<{ user: { id: string; username: string; email: string; balance: number }; transactions: Array<{ id: string; amount: number; balanceAfter: number; type: string; description: string; createdAt: string }> }>(`/api/admin/tokens/user?q=${encodeURIComponent(identifier)}`);
  },
  adjustAdminUserTokens(userId: string, amount: number, reason: string) {
    return request<{ success: boolean; balance: number; message: string }>(`/api/admin/tokens/users/${encodeURIComponent(userId)}`, { method: 'POST', body: JSON.stringify({ amount, reason }) });
  },
  addAdminTokensToAllUsers(amount: number, reason: string) {
    return request<{ success: boolean; updatedUsers: number; totalTokensAdded: number; message: string }>('/api/admin/tokens/all', { method: 'POST', body: JSON.stringify({ amount, reason }) });
  },
  getAdminShopProducts() {
    return request<{ products: Array<{ id: string; name: string; description: string; imageUrl: string; category: string; rewardType: string; rewardConfigJson: string; stripeEnabled: number; stripePriceCents: number; tokenEnabled: number; tokenPrice: number; active: number; createdAt: string; updatedAt: string }> }>('/api/admin/shop/products');
  },
  getAdminShopOrders() {
    return request<{ orders: Array<{ id: string; userId: string; username: string; email: string; productName: string; rewardType: string; paymentMethod: string; amountPaid: number; currency: string; status: string; createdAt: string; updatedAt: string }> }>('/api/admin/shop/orders');
  },
  updateAdminShopOrderStatus(id: string, status: 'pending_delivery' | 'completed' | 'failed') {
    return request<{ success: boolean }>(`/api/admin/shop/orders/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
  },
  createAdminShopProduct(payload: { name: string; description: string; imageUrl: string; category: string; rewardType: string; rewardConfig: Record<string, unknown>; stripeEnabled: boolean; stripePriceCents: number; tokenEnabled: boolean; tokenPrice: number; active: boolean }) {
    return request<{ success: boolean; id: string }>('/api/admin/shop/products', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateAdminShopProduct(id: string, payload: { name: string; description: string; imageUrl: string; category: string; rewardType: string; rewardConfig: Record<string, unknown>; stripeEnabled: boolean; stripePriceCents: number; tokenEnabled: boolean; tokenPrice: number; active: boolean }) {
    return request<{ success: boolean }>(`/api/admin/shop/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
  },
  deleteAdminShopProduct(id: string) {
    return request<{ success: boolean }>(`/api/admin/shop/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  sendAdminAiChat(messages: Array<{ role: 'user' | 'model'; text: string }>) {
    return request<{ text: string }>('/api/admin/ai-chat', {
      method: 'POST',
      body: JSON.stringify({ messages }),
    });
  },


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
  getDiscordConnection() {
    return request<{ connected: boolean; username: string }>('/api/auth/discord/status');
  },
  startDiscordConnection() {
    return request<{ url: string }>('/api/auth/discord/start');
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

  verifyEmail(code: string) {
    return request<{ success: boolean; message: string }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  changeVerificationEmail(email: string) {
    return request<{ success: boolean; email: string; message: string }>('/api/auth/change-verification-email', {
      method: 'POST',
      body: JSON.stringify({ email }),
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

  getCustomDomainStatus() {
    return request<{ request: { id: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string; updatedAt: string } | null; canCreate: boolean }>('/api/dashboard/custom-domain');
  },
  requestCustomDomain() {
    return request<{ success: boolean; request: { id: string; status: string }; discordUrl: string }>('/api/dashboard/custom-domain/request', { method: 'POST' });
  },
  getAdminCustomDomainRequests() {
    return request<{ requests: Array<{ id: string; userId: string; username: string; assignedUrl: string | null; status: string; createdAt: string; reviewedAt: string | null }> }>('/api/admin/custom-domain-requests');
  },
  reviewCustomDomainRequest(id: string, decision: 'approve' | 'reject') {
    return request<{ success: boolean; status: string }>(`/api/admin/custom-domain-requests/${encodeURIComponent(id)}/${decision}`, { method: 'POST' });
  },
  assignCustomDomain(username: string, customUrl: string) {
    return request<{ success: boolean; username: string; assignedUrl: string }>('/api/admin/custom-domains/assign', {
      method: 'POST', body: JSON.stringify({ username, customUrl }),
    });
  },
  removeCustomDomain(username: string) {
    return request<{ success: boolean }>(`/api/admin/custom-domains/assign/${encodeURIComponent(username)}`, { method: 'DELETE' });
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

  getAnalytics(range: '7d' | '14d' | '30d' = '7d') {
    return request<AnalyticsResponse>(`/api/dashboard/analytics?range=${range}`);
  },

  exportProfile() {
    return request<Record<string, unknown>>('/api/dashboard/export');
  },

  getFeaturedProfiles() {
    return request<{ profiles: FeaturedProfile[] }>('/api/profiles/featured');
  },

  getProfileCommunity(username: string) {
    return request<{comments:Array<{id:string;body:string;createdAt:string;username:string}>;likeCount:number;liked:boolean;dislikeCount:number;disliked:boolean;blocked:boolean;blockedByProfile:boolean;canInteract:boolean;showcase:Array<{id:string;title:string;description:string;createdAt:string;snapshot:Record<string,unknown>}>}>(`/api/profiles/${encodeURIComponent(username)}/community`);
  },
  addProfileComment(username: string, body: string) {
    return request<{comment:{id:string;body:string;createdAt:string;username:string}}>(`/api/profiles/${encodeURIComponent(username)}/comments`,{method:'POST',body:JSON.stringify({body})});
  },
  deleteProfileComment(username: string, commentId: string) {
    return request<{success:boolean}>(`/api/profiles/${encodeURIComponent(username)}/comments/${encodeURIComponent(commentId)}`,{method:'DELETE'});
  },
  toggleProfileLike(username: string) {
    return request<{liked:boolean;disliked:boolean;likeCount:number;dislikeCount:number}>(`/api/profiles/${encodeURIComponent(username)}/like`,{method:'POST'});
  },
  toggleProfileDislike(username: string) {
    return request<{disliked:boolean;dislikeCount:number;likeCount:number;liked:boolean}>(`/api/profiles/${encodeURIComponent(username)}/dislike`,{method:'POST'});
  },
  blockUser(username: string) {
    return request<{success:boolean;blocked:boolean}>(`/api/users/${encodeURIComponent(username)}/block`,{method:'POST'});
  },
  unblockUser(username: string) {
    return request<{success:boolean;blocked:boolean}>(`/api/users/${encodeURIComponent(username)}/block`,{method:'DELETE'});
  },
  getShowcaseTemplates() {
    return request<{templates:Array<{id:string;title:string;description:string;createdAt:string;customCss:string}>}>('/api/dashboard/showcase');
  },
  publishShowcaseTemplate(title: string, description: string, customCss: string) {
    return request<{success:boolean;id:string}>('/api/dashboard/showcase',{method:'POST',body:JSON.stringify({title,description,customCss})});
  },
  useShowcaseTemplate(id: string) {
    return request<{success:boolean;message:string}>(`/api/dashboard/showcase/${encodeURIComponent(id)}/use`,{method:'POST'});
  },
  deleteShowcaseTemplate(id: string) {
    return request<{success:boolean}>(`/api/dashboard/showcase/${encodeURIComponent(id)}`,{method:'DELETE'});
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

  getPublicSiteContent() {
    return request<PublicSiteContentResponse>('/api/site/content');
  },

  getAdminStatus() {
    return request<{ isAdmin: boolean; role: UserRole; canClaimFirstAdmin: boolean }>('/api/admin/status');
  },

  claimFirstAdmin() {
    return request<{ user: AuthUser }>('/api/admin/claim', {
      method: 'POST',
    });
  },

  getAdminOverview() {
    return request<AdminOverviewResponse>('/api/admin/overview');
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

  searchAdminUsers(query: string, filters?: { role?: string; status?: string }) {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (filters?.role && filters.role !== 'all') params.set('role', filters.role);
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return request<{ users: AdminUserBadgeEntry[] }>(`/api/admin/users${qs}`);
  },

  updateAdminUserRole(userId: string, role: UserRole, reason?: string) {
    return request<{ success: boolean; user: AdminUserBadgeEntry }>(
      `/api/admin/users/${encodeURIComponent(userId)}/role`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role, reason }),
      }
    );
  },

  updateAdminUserStatus(userId: string, status: AccountStatus, reason?: string) {
    return request<{ success: boolean; userId: string; accountStatus: AccountStatus; statusReason: string }>(
      `/api/admin/users/${encodeURIComponent(userId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, reason }),
      }
    );
  },

  getAdminStaff() {
    return request<{ members: AdminStaffMember[] }>('/api/admin/staff');
  },

  addStaffMember(payload: { userId?: string; identifier?: string; reason?: string }) {
    return request<{ success: boolean; message: string }>('/api/admin/staff', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  removeStaffMember(userId: string, reason?: string) {
    return request<{ success: boolean; message: string }>(
      `/api/admin/staff/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ reason }),
      }
    );
  },

  getAdminPremium() {
    return request<{ members: AdminPremiumMember[] }>('/api/admin/premium');
  },

  grantAdminPremium(payload: {
    userId?: string;
    identifier?: string;
    duration: PremiumDurationOption;
    reason?: string;
  }) {
    return request<{
      success: boolean;
      userId: string;
      username: string;
      premiumExpiresAt: string | null;
      message: string;
    }>('/api/admin/premium/grant', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  revokeAdminPremium(payload: { userId?: string; identifier?: string; reason?: string }) {
    return request<{ success: boolean; userId: string; message: string }>('/api/admin/premium/revoke', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // TEMPORARY DIAGNOSTIC ENDPOINT - SAFE TO REMOVE AFTER INVESTIGATION
  investigateAdminPremium(username: string) {
    const clean = username.trim().replace(/^@/, '');
    const params = new URLSearchParams({ username: clean });
    return request<AdminPremiumInvestigationReport>(
      `/api/admin/premium-investigation?${params.toString()}`
    );
  },

  getAdminGiveaways() {
    return request<{ giveawaysEnabled: boolean; winners: GiveawayWinnerEntry[] }>('/api/admin/giveaways');
  },

  awardGiveawayWinners(payload: {
    title: string;
    mode: 'specific' | 'random';
    userIds?: string[];
    identifiers?: string[];
    count?: number;
    onlyWithoutPremium?: boolean;
    duration: PremiumDurationOption;
    notes?: string;
  }) {
    return request<{ winners: GiveawayWinnerEntry[]; message: string }>('/api/admin/giveaways', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAdminContent() {
    return request<{ items: SiteContentItem[] }>('/api/admin/content');
  },

  createAdminContent(payload: {
    kind: SiteContentKind;
    title: string;
    message: string;
    linkLabel?: string;
    linkUrl?: string;
    tone: SiteContentTone;
    isActive: boolean;
  }) {
    return request<{ item: SiteContentItem }>('/api/admin/content', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAdminContent(
    id: string,
    payload: Partial<{
      kind: SiteContentKind;
      title: string;
      message: string;
      linkLabel: string;
      linkUrl: string;
      tone: SiteContentTone;
      isActive: boolean;
    }>
  ) {
    return request<{ item: SiteContentItem }>(`/api/admin/content/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteAdminContent(id: string) {
    return request<{ success: boolean }>(`/api/admin/content/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getAdminAuditLogs(filters?: { action?: string; q?: string }) {
    const params = new URLSearchParams();
    if (filters?.action && filters.action !== 'all') params.set('action', filters.action);
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    const qs = params.toString() ? `?${params.toString()}` : '';
    return request<{ logs: AuditLogEntry[] }>(`/api/admin/audit-logs${qs}`);
  },

  getNavigationConfig() {
    return request<{ groups: Array<{ id: string; label: string; dropdownLabel?: string; items: Array<{ id: string; label: string; icon: string; visible: boolean }> }>|null }>('/api/dashboard/navigation');
  },

  updateNavigationConfig(groups: Array<{ id: string; label: string; dropdownLabel?: string; items: Array<{ id: string; label: string; icon: string; visible: boolean }> }>) {
    return request<{ success: boolean }>('/api/admin/navigation', { method: 'PUT', body: JSON.stringify({ groups }) });
  },

  getAdminSettings() {
    return request<{ settings: AdminSettingsData; integrations: AdminIntegrationsStatus }>('/api/admin/settings');
  },

  updateAdminSettings(payload: Partial<AdminSettingsData>) {
    return request<{ settings: AdminSettingsData }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  updateAdminUserEntitlements(userId: string, payload: Partial<UserEntitlements> & { reason?: string }) {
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

  awardBadge(userId: string, badgeId: string, reason?: string) {
    return request<{ userId: string; badge: AwardedBadge; badges: AwardedBadge[] }>(
      `/api/admin/users/${encodeURIComponent(userId)}/badges`,
      {
        method: 'POST',
        body: JSON.stringify({ badgeId, reason }),
      }
    );
  },

  revokeBadge(userId: string, badgeId: string, reason?: string) {
    return request<{ success: boolean; userId: string; badges: AwardedBadge[] }>(
      `/api/admin/users/${encodeURIComponent(userId)}/badges/${encodeURIComponent(badgeId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ reason }),
      }
    );
  },
};
