import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Send,
  Crown,
  Gift,
  Globe,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { PremiumInvestigationSection } from '../components/admin/PremiumInvestigationSection';
import { OwnerBadgeManagementSection } from '../components/admin/OwnerBadgeManagementSection';
import { OwnerRewardsManagementSection } from '../components/admin/OwnerRewardsManagementSection';
import { OwnerShopManagementSection } from '../components/admin/OwnerShopManagementSection';
import { OwnerTokenManagementSection } from '../components/admin/OwnerTokenManagementSection';
import { OwnerNavigationManagerSection } from '../components/admin/OwnerNavigationManagerSection';
import { api } from '../lib/api';
import { useAuth } from '../lib/authContext';
import {
  AccountStatus,
  AdminIntegrationsStatus,
  AdminOverviewResponse,
  AdminPremiumMember,
  AdminSettingsData,
  AdminStaffMember,
  AdminUserBadgeEntry,
  AuditLogEntry,
  GiveawayWinnerEntry,
  PremiumDurationOption,
  SiteContentItem,
  SiteContentKind,
  SiteContentTone,
  UserRole,
} from '../types';

interface Props {
  onNavigate: (path: string) => void;
}

const ADMIN_TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'staff', label: 'Staff Management', icon: ShieldCheck },
  { id: 'premium', label: 'Premium Management', icon: Crown },
  { id: 'giveaways', label: 'Giveaway Winners', icon: Gift },
  { id: 'content', label: 'Website Management', icon: Megaphone },
  { id: 'custom-domains', label: 'Custom Domains', icon: Globe },
  { id: 'audit', label: 'Audit Logs', icon: ScrollText },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const;

// Owner-only badge management tools.
const OWNER_BADGE_TAB = {
  id: 'badge-management',
  label: 'Badge Management',
  icon: ShieldCheck,
} as const;

const OWNER_AI_TAB = { id: 'ai-studio', label: 'AI Studio', icon: Sparkles } as const;
const OWNER_REWARDS_TAB = { id: 'reward-management', label: 'Rewards Management', icon: Gift } as const;
const OWNER_SHOP_TAB = { id: 'shop-management', label: 'Shop Management', icon: Gift } as const;
const OWNER_TOKENS_TAB = { id: 'token-management', label: 'Token Management', icon: Sparkles } as const;
const OWNER_NAVIGATION_TAB = { id: 'navigation-manager', label: 'Navigation Manager', icon: Settings } as const;

const OWNER_DIAGNOSTIC_TAB = {
  id: 'investigation',
  label: 'Premium Investigation',
  icon: ShieldAlert,
} as const;

type AdminTabId = (typeof ADMIN_TABS)[number]['id'] | typeof OWNER_DIAGNOSTIC_TAB.id | typeof OWNER_BADGE_TAB.id | typeof OWNER_AI_TAB.id | typeof OWNER_REWARDS_TAB.id | typeof OWNER_SHOP_TAB.id | typeof OWNER_TOKENS_TAB.id | typeof OWNER_NAVIGATION_TAB.id;

interface ConfirmModalState {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'danger' | 'accent';
  showReasonInput?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  initialReason?: string;
  onConfirm: (reason: string) => Promise<void>;
}

const ACTION_LABELS: Record<string, string> = {
  owner_claimed: 'Owner Claimed',
  user_role_updated: 'Role Updated',
  user_suspended: 'Account Suspended',
  user_activated: 'Account Restored',
  staff_added: 'Staff Added',
  staff_removed: 'Staff Removed',
  premium_granted: 'Premium Granted',
  premium_revoked: 'Premium Revoked',
  giveaway_winner_awarded: 'Giveaway Awarded',
  site_content_created: 'Content Published',
  site_content_updated: 'Content Updated',
  site_content_deleted: 'Content Deleted',
  admin_settings_updated: 'Settings Updated',
  user_entitlements_updated: 'Entitlements Updated',
  tokens_bulk_adjusted: 'Tokens Added to All Users',
  badge_created: 'Badge Created',
  badge_updated: 'Badge Updated',
  badge_deleted: 'Badge Deleted',
  badge_awarded: 'Badge Awarded',
  badge_revoked: 'Badge Revoked',
  badge_request_confirmed: 'Request Confirmed',
  badge_request_rejected: 'Request Rejected',
  staff_user_suspended: 'Staff Suspended User',
  staff_user_activated: 'Staff Restored User',
};

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDurationBadge(expiresAt: string | null | undefined): string {
  if (!expiresAt) return 'Permanent';
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(diffMs) || diffMs <= 0) return 'Expired';
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return `${days}d remaining`;
}

function formatRoleLabel(role: UserRole | string): string {
  if (role === 'owner') return 'Owner';
  if (role === 'admin') return 'Admin';
  if (role === 'staff') return 'Staff';
  return 'User';
}

export function AdminPage({ onNavigate }: Props) {
  const { user, loading: authLoading, logout } = useAuth();
  const actorRole: UserRole = user?.role || (user?.isAdmin ? 'admin' : 'user');
  const hasAdminAccess = Boolean(user?.hasOwnerBadge);
  const isOwner = hasAdminAccess;

  const [activeTab, setActiveTab] = useState<AdminTabId>(() => {
    const param = new URLSearchParams(window.location.search).get('section');
    if (param === OWNER_DIAGNOSTIC_TAB.id) {
      return OWNER_DIAGNOSTIC_TAB.id;
    }
    if (param && ADMIN_TABS.some((t) => t.id === param)) {
      return param as AdminTabId;
    }
    return 'overview';
  });

  const [domainRequests, setDomainRequests] = useState<Array<{ id: string; userId: string; username: string; assignedUrl: string | null; status: string; createdAt: string; reviewedAt: string | null }>>([]);
  const [domainRequestsLoading, setDomainRequestsLoading] = useState(false);
  const [domainActionBusy, setDomainActionBusy] = useState<string | null>(null);
  const [domainUsername, setDomainUsername] = useState('');
  const [domainUrl, setDomainUrl] = useState('');
  const [domainAssignBusy, setDomainAssignBusy] = useState(false);
  const [bannerFeedback, setBannerFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState | null>(null);
  const [confirmReason, setConfirmReason] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Overview state
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  // Users state
  const [usersList, setUsersList] = useState<AdminUserBadgeEntry[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<string>('all');

  // Staff state
  const [staffMembers, setStaffMembers] = useState<AdminStaffMember[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffIdentifier, setStaffIdentifier] = useState('');
  const [staffReason, setStaffReason] = useState('');
  const [staffBusy, setStaffBusy] = useState(false);

  // Premium state
  const [premiumMembers, setPremiumMembers] = useState<AdminPremiumMember[]>([]);
  const [premiumLoading, setPremiumLoading] = useState(false);
  const [premiumIdentifier, setPremiumIdentifier] = useState('');
  const [premiumDuration, setPremiumDuration] = useState<PremiumDurationOption>('30');
  const [premiumReason, setPremiumReason] = useState('');
  const [premiumBusy, setPremiumBusy] = useState(false);

  // Giveaways state
  const [giveawayEnabled, setGiveawayEnabled] = useState(true);
  const [giveawayWinners, setGiveawayWinners] = useState<GiveawayWinnerEntry[]>([]);
  const [giveawayLoading, setGiveawayLoading] = useState(false);
  const [giveawayTitle, setGiveawayTitle] = useState('');
  const [giveawayMode, setGiveawayMode] = useState<'random' | 'specific'>('random');
  const [giveawayCount, setGiveawayCount] = useState(1);
  const [giveawayOnlyFree, setGiveawayOnlyFree] = useState(true);
  const [giveawayUsernames, setGiveawayUsernames] = useState('');
  const [giveawayDuration, setGiveawayDuration] = useState<PremiumDurationOption>('30');
  const [giveawayNotes, setGiveawayNotes] = useState('');
  const [giveawayBusy, setGiveawayBusy] = useState(false);

  // Website content state
  const [contentItems, setContentItems] = useState<SiteContentItem[]>([]);
  const [contentLoading, setContentLoading] = useState(false);
  const [editingContentId, setEditingContentId] = useState<string | null>(null);
  const [contentKind, setContentKind] = useState<SiteContentKind>('announcement');
  const [contentTone, setContentTone] = useState<SiteContentTone>('accent');
  const [contentTitle, setContentTitle] = useState('');
  const [contentMessage, setContentMessage] = useState('');
  const [contentLinkLabel, setContentLinkLabel] = useState('');
  const [contentLinkUrl, setContentLinkUrl] = useState('');
  const [contentActive, setContentActive] = useState(true);
  const [contentBusy, setContentBusy] = useState(false);

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('all');

  // Settings state
  const [settingsData, setSettingsData] = useState<AdminSettingsData | null>(null);
  const [integrationsStatus, setIntegrationsStatus] = useState<AdminIntegrationsStatus | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [aiMessages, setAiMessages] = useState<Array<{ role: 'user' | 'model'; text: string }>>([]);
  const [aiDraft, setAiDraft] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    if (!authLoading && (!user || !hasAdminAccess)) {
      onNavigate('/dashboard');
    }
  }, [authLoading, hasAdminAccess, onNavigate, user]);

  useEffect(() => {
    if (!authLoading && user && !isOwner && (activeTab === 'investigation' || activeTab === 'badge-management' || activeTab === 'ai-studio' || activeTab === 'reward-management' || activeTab === 'shop-management' || activeTab === 'token-management' || activeTab === 'navigation-manager')) {
      setActiveTab('overview');
    }
  }, [activeTab, authLoading, isOwner, user]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && confirmModal && !confirmBusy) {
        setConfirmModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmBusy, confirmModal]);

  const showSuccess = (text: string) => setBannerFeedback({ type: 'ok', text });
  const showError = (err: unknown, fallback: string) =>
    setBannerFeedback({ type: 'err', text: err instanceof Error ? err.message : fallback });

  const openConfirm = (state: ConfirmModalState) => {
    setConfirmReason(state.initialReason || '');
    setConfirmModal(state);
  };

  const executeConfirm = async () => {
    if (!confirmModal) return;
    setConfirmBusy(true);
    try {
      await confirmModal.onConfirm(confirmReason.trim());
      setConfirmModal(null);
    } catch (err) {
      showError(err, 'Action failed.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const loadCustomDomainRequests = useCallback(async () => {
    setDomainRequestsLoading(true);
    try { const res = await api.getAdminCustomDomainRequests(); setDomainRequests(res.requests); }
    catch (err) { showError(err, 'Failed to load custom domain requests.'); }
    finally { setDomainRequestsLoading(false); }
  }, []);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const data = await api.getAdminOverview();
      setOverview(data);
    } catch (err) {
      showError(err, 'Failed to load admin overview.');
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const res = await api.searchAdminUsers(userSearch, {
        role: userRoleFilter,
        status: userStatusFilter,
      });
      setUsersList(res.users);
    } catch (err) {
      showError(err, 'Failed to load users.');
    } finally {
      setUsersLoading(false);
    }
  }, [userRoleFilter, userSearch, userStatusFilter]);

  const loadStaff = useCallback(async () => {
    setStaffLoading(true);
    try {
      const res = await api.getAdminStaff();
      setStaffMembers(res.members);
    } catch (err) {
      showError(err, 'Failed to load staff roster.');
    } finally {
      setStaffLoading(false);
    }
  }, []);

  const loadPremium = useCallback(async () => {
    setPremiumLoading(true);
    try {
      const res = await api.getAdminPremium();
      setPremiumMembers(res.members);
    } catch (err) {
      showError(err, 'Failed to load Premium members.');
    } finally {
      setPremiumLoading(false);
    }
  }, []);

  const loadGiveaways = useCallback(async () => {
    setGiveawayLoading(true);
    try {
      const res = await api.getAdminGiveaways();
      setGiveawayEnabled(res.giveawaysEnabled);
      setGiveawayWinners(res.winners);
    } catch (err) {
      showError(err, 'Failed to load giveaway history.');
    } finally {
      setGiveawayLoading(false);
    }
  }, []);

  const loadContent = useCallback(async () => {
    setContentLoading(true);
    try {
      const res = await api.getAdminContent();
      setContentItems(res.items);
    } catch (err) {
      showError(err, 'Failed to load website content.');
    } finally {
      setContentLoading(false);
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await api.getAdminAuditLogs({
        action: auditActionFilter,
        q: auditSearch,
      });
      setAuditLogs(res.logs);
    } catch (err) {
      showError(err, 'Failed to load audit logs.');
    } finally {
      setAuditLoading(false);
    }
  }, [auditActionFilter, auditSearch]);

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const res = await api.getAdminSettings();
      setSettingsData(res.settings);
      setIntegrationsStatus(res.integrations);
    } catch (err) {
      showError(err, 'Failed to load admin settings.');
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hasAdminAccess) return;
    if (activeTab === 'overview') void loadOverview();
    if (activeTab === 'users') void loadUsers();
    if (activeTab === 'staff') void loadStaff();
    if (activeTab === 'premium') void loadPremium();
    if (activeTab === 'giveaways') void loadGiveaways();
    if (activeTab === 'content') void loadContent();
    if (activeTab === 'audit') void loadAuditLogs();
    if (activeTab === 'settings') void loadSettings();
    if (activeTab === 'custom-domains') void loadCustomDomainRequests();
  }, [
    activeTab,
    hasAdminAccess,
    loadAuditLogs,
    loadContent,
    loadCustomDomainRequests,
    loadGiveaways,
    loadOverview,
    loadPremium,
    loadSettings,
    loadStaff,
    loadUsers,
  ]);

  const handleTabSelect = (tabId: AdminTabId) => {
    setActiveTab(tabId);
    setBannerFeedback(null);
  };

  const handleRoleChangeRequest = (target: AdminUserBadgeEntry, nextRole: UserRole) => {
    if (target.role === nextRole) return;
    openConfirm({
      title: `Change role for @${target.username}`,
      description: `Update @${target.username} from ${formatRoleLabel(target.role)} to ${formatRoleLabel(nextRole)}. ${
        nextRole === 'staff'
          ? 'This will also grant the Staff badge.'
          : target.role === 'staff'
            ? 'This will remove their Staff badge.'
            : ''
      }`,
      confirmLabel: `Set ${formatRoleLabel(nextRole)}`,
      tone: nextRole === 'owner' || nextRole === 'admin' ? 'accent' : 'accent',
      showReasonInput: true,
      reasonLabel: 'Audit log reason',
      reasonPlaceholder: `Role updated to ${formatRoleLabel(nextRole)}`,
      onConfirm: async (reason) => {
        await api.updateAdminUserRole(target.id, nextRole, reason);
        showSuccess(`Updated @${target.username} to ${formatRoleLabel(nextRole)}.`);
        await loadUsers();
      },
    });
  };

  const handleToggleAccountStatus = (target: AdminUserBadgeEntry) => {
    const suspending = target.accountStatus === 'active';
    openConfirm({
      title: suspending ? `Suspend @${target.username}` : `Restore @${target.username}`,
      description: suspending
        ? `Suspending @${target.username} will immediately revoke active sessions and hide their public profile.`
        : `Restoring @${target.username} will allow them to sign in and display their public profile again.`,
      confirmLabel: suspending ? 'Suspend Account' : 'Restore Account',
      tone: suspending ? 'danger' : 'accent',
      showReasonInput: true,
      reasonLabel: suspending ? 'Suspension reason' : 'Restoration note',
      reasonPlaceholder: suspending ? 'Violation of platform guidelines' : 'Account reviewed and restored',
      onConfirm: async (reason) => {
        await api.updateAdminUserStatus(target.id, suspending ? 'suspended' : 'active', reason);
        showSuccess(
          suspending ? `Suspended @${target.username}.` : `Restored @${target.username} to active status.`
        );
        await loadUsers();
      },
    });
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffIdentifier.trim()) return;
    setStaffBusy(true);
    setBannerFeedback(null);
    try {
      const res = await api.addStaffMember({
        identifier: staffIdentifier.trim(),
        reason: staffReason.trim() || undefined,
      });
      setStaffIdentifier('');
      setStaffReason('');
      showSuccess(res.message);
      await loadStaff();
    } catch (err) {
      showError(err, 'Unable to assign Staff role.');
    } finally {
      setStaffBusy(false);
    }
  };

  const handleRemoveStaff = (member: AdminStaffMember) => {
    openConfirm({
      title: `Remove @${member.username} from Staff`,
      description: `Revoke Staff permissions and remove the Staff badge from @${member.username}.`,
      confirmLabel: 'Remove Staff',
      tone: 'danger',
      showReasonInput: true,
      reasonLabel: 'Reason for removal',
      reasonPlaceholder: 'Stepped down from moderation team',
      onConfirm: async (reason) => {
        const res = await api.removeStaffMember(member.id, reason);
        showSuccess(res.message);
        await loadStaff();
      },
    });
  };

  const handleGrantPremium = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!premiumIdentifier.trim()) return;
    setPremiumBusy(true);
    setBannerFeedback(null);
    try {
      const res = await api.grantAdminPremium({
        identifier: premiumIdentifier.trim(),
        duration: premiumDuration,
        reason: premiumReason.trim() || undefined,
      });
      setPremiumIdentifier('');
      setPremiumReason('');
      showSuccess(res.message);
      await loadPremium();
    } catch (err) {
      showError(err, 'Unable to grant Premium.');
    } finally {
      setPremiumBusy(false);
    }
  };

  const handleRevokePremium = (member: { id: string; username: string }) => {
    openConfirm({
      title: `Revoke Premium from @${member.username}`,
      description: `This removes active Premium entitlement and the Premium badge from @${member.username}.`,
      confirmLabel: 'Revoke Premium',
      tone: 'danger',
      showReasonInput: true,
      reasonLabel: 'Revocation reason',
      reasonPlaceholder: 'Manual Premium revocation',
      onConfirm: async (reason) => {
        const res = await api.revokeAdminPremium({ userId: member.id, reason });
        showSuccess(res.message);
        await Promise.all([loadPremium(), activeTab === 'users' ? loadUsers() : Promise.resolve()]);
      },
    });
  };

  const handleAwardGiveaway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!giveawayTitle.trim()) return;
    const identifiers = giveawayUsernames
      .split(/[\n,]+/)
      .map((s) => s.trim().replace(/^@/, ''))
      .filter(Boolean);

    if (giveawayMode === 'specific' && identifiers.length === 0) {
      showError(new Error('Enter at least one username or email for specific winners.'), 'Missing winners.');
      return;
    }

    openConfirm({
      title: `Confirm Giveaway "${giveawayTitle.trim()}"`,
      description:
        giveawayMode === 'random'
          ? `Randomly select ${giveawayCount} active user(s) and grant ${
              giveawayDuration === 'permanent' ? 'permanent' : `${giveawayDuration}-day`
            } Premium + Premium badge.`
          : `Grant ${giveawayDuration === 'permanent' ? 'permanent' : `${giveawayDuration}-day`} Premium to ${identifiers.join(
              ', '
            )}.`,
      confirmLabel: 'Award Winners',
      tone: 'accent',
      onConfirm: async () => {
        setGiveawayBusy(true);
        try {
          const res = await api.awardGiveawayWinners({
            title: giveawayTitle.trim(),
            mode: giveawayMode,
            count: giveawayMode === 'random' ? giveawayCount : undefined,
            onlyWithoutPremium: giveawayOnlyFree,
            identifiers: giveawayMode === 'specific' ? identifiers : undefined,
            duration: giveawayDuration,
            notes: giveawayNotes.trim() || undefined,
          });
          setGiveawayTitle('');
          setGiveawayUsernames('');
          setGiveawayNotes('');
          showSuccess(res.message);
          await loadGiveaways();
        } finally {
          setGiveawayBusy(false);
        }
      },
    });
  };

  const resetContentForm = () => {
    setEditingContentId(null);
    setContentKind('announcement');
    setContentTone('accent');
    setContentTitle('');
    setContentMessage('');
    setContentLinkLabel('');
    setContentLinkUrl('');
    setContentActive(true);
  };

  const startEditContent = (item: SiteContentItem) => {
    setEditingContentId(item.id);
    setContentKind(item.kind);
    setContentTone(item.tone);
    setContentTitle(item.title);
    setContentMessage(item.message);
    setContentLinkLabel(item.linkLabel);
    setContentLinkUrl(item.linkUrl);
    setContentActive(item.isActive);
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    setContentBusy(true);
    setBannerFeedback(null);
    try {
      if (editingContentId) {
        await api.updateAdminContent(editingContentId, {
          kind: contentKind,
          tone: contentTone,
          title: contentTitle.trim(),
          message: contentMessage.trim(),
          linkLabel: contentLinkLabel.trim(),
          linkUrl: contentLinkUrl.trim(),
          isActive: contentActive,
        });
        showSuccess('Updated website content item.');
      } else {
        await api.createAdminContent({
          kind: contentKind,
          tone: contentTone,
          title: contentTitle.trim(),
          message: contentMessage.trim(),
          linkLabel: contentLinkLabel.trim(),
          linkUrl: contentLinkUrl.trim(),
          isActive: contentActive,
        });
        showSuccess('Published new website content item.');
      }
      resetContentForm();
      await loadContent();
    } catch (err) {
      showError(err, 'Unable to save website content.');
    } finally {
      setContentBusy(false);
    }
  };

  const handleToggleContentActive = async (item: SiteContentItem) => {
    try {
      await api.updateAdminContent(item.id, { isActive: !item.isActive });
      showSuccess(`${item.isActive ? 'Paused' : 'Activated'} "${item.title}".`);
      await loadContent();
    } catch (err) {
      showError(err, 'Unable to update item status.');
    }
  };

  const handleDeleteContent = (item: SiteContentItem) => {
    openConfirm({
      title: `Delete "${item.title}"`,
      description: `Permanently delete this ${item.kind} from the website?`,
      confirmLabel: 'Delete Content',
      tone: 'danger',
      onConfirm: async () => {
        await api.deleteAdminContent(item.id);
        if (editingContentId === item.id) resetContentForm();
        showSuccess(`Deleted "${item.title}".`);
        await loadContent();
      },
    });
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsData || !isOwner) return;

    const persistSettings = async () => {
      setSettingsBusy(true);
      try {
        const res = await api.updateAdminSettings(settingsData);
        setSettingsData(res.settings);
        showSuccess('Administrative settings saved.');
      } finally {
        setSettingsBusy(false);
      }
    };

    if (settingsData.maintenanceMode || !settingsData.registrationsEnabled) {
      openConfirm({
        title: 'Save Global Platform Settings',
        description: `${
          settingsData.maintenanceMode ? 'Maintenance mode is enabled. ' : ''
        }${!settingsData.registrationsEnabled ? 'New registrations will be paused. ' : ''}Apply these changes now?`,
        confirmLabel: 'Apply Settings',
        tone: settingsData.maintenanceMode ? 'danger' : 'accent',
        onConfirm: persistSettings,
      });
      return;
    }

    void persistSettings().catch((err) => showError(err, 'Unable to update settings.'));
  };

  const handleSendAiMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = aiDraft.trim();
    if (!text || aiBusy || !isOwner) return;
    const nextMessages = [...aiMessages, { role: 'user' as const, text }];
    setAiMessages(nextMessages);
    setAiDraft('');
    setAiBusy(true);
    try {
      const response = await api.sendAdminAiChat(nextMessages);
      setAiMessages([...nextMessages, { role: 'model', text: response.text }]);
    } catch (err) {
      setAiMessages([...nextMessages, { role: 'model', text: err instanceof Error ? err.message : 'Gemini request failed.' }]);
    } finally {
      setAiBusy(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    onNavigate('/');
  };

  if (authLoading || !user || !hasAdminAccess) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080808] text-sm text-[#9EA6B5]">
        Verifying administrative permissions...
      </div>
    );
  }

  const visibleTabs = isOwner ? [...ADMIN_TABS, OWNER_AI_TAB, OWNER_BADGE_TAB, OWNER_REWARDS_TAB, OWNER_SHOP_TAB, OWNER_TOKENS_TAB, OWNER_NAVIGATION_TAB, OWNER_DIAGNOSTIC_TAB] : [...ADMIN_TABS];
  const currentTabMeta = visibleTabs.find((t) => t.id === activeTab) || ADMIN_TABS[0];

  return (
    <div className="flex min-h-screen flex-col bg-[#080808] text-[#F8FAFC] lg:flex-row">
      {/* Admin Sidebar */}
      <aside className="w-full min-w-0 shrink-0 border-b border-white/[0.06] bg-[#0B0C10] lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <button
            type="button"
            onClick={() => onNavigate('/admin')}
            className="flex items-center gap-2 font-display text-base font-bold tracking-tight text-white cursor-pointer"
          >
            <Shield className="h-4 w-4 text-[#168BFF]" />
            <span>VEXRA <span className="text-[#168BFF]">CONTROL</span></span>
          </button>
          <span className="font-mono-tabular text-[11px] font-medium text-[#168BFF]">
            OWNER ACCESS
          </span>
        </div>

        <nav
          aria-label="Admin panel navigation"
          className="flex w-full max-w-full flex-col gap-2 overflow-y-auto p-3"
        >
          {([
            { title: 'Overview', tabs: visibleTabs.filter((tab) => tab.id === 'overview') },
            { title: 'User Management', tabs: visibleTabs.filter((tab) => ['users', 'staff', 'premium', 'token-management', 'badge-management', 'investigation'].includes(tab.id)) },
            { title: 'Shop & Rewards', tabs: visibleTabs.filter((tab) => ['shop-management', 'reward-management'].includes(tab.id)) },
            { title: 'Community & Events', tabs: visibleTabs.filter((tab) => ['giveaways'].includes(tab.id)) },
            { title: 'Website & Configuration', tabs: visibleTabs.filter((tab) => ['content', 'custom-domains', 'settings', 'ai-studio'].includes(tab.id)) },
            { title: 'Logs & Security', tabs: visibleTabs.filter((tab) => ['audit'].includes(tab.id)) },
          ]).filter((group) => group.tabs.length > 0).map((group) => (
            <section key={group.title} className="rounded-xl border border-white/[0.06] bg-white/[0.015] p-2">
              <p className="px-2 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#697386]">{group.title}</p>
              <div className="flex flex-col gap-1">
                {group.tabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-admin-tab={tab.id}
                      onClick={() => handleTabSelect(tab.id)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border border-[#168BFF]/40 bg-[#168BFF]/15 text-white'
                          : 'border border-transparent text-[#9EA6B5] hover:bg-white/[0.04] hover:text-white'
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#168BFF]' : 'text-[#7D8596]'}`} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>

        <div className="hidden lg:block mt-auto space-y-1 border-t border-white/[0.06] p-4">
          <button
            type="button"
            onClick={() => onNavigate('/dashboard')}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#C4C9D4] transition-colors hover:bg-white/[0.04] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#9EA6B5] transition-colors hover:bg-white/[0.04] hover:text-white cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] bg-[#080808]/90 px-4 py-3.5 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[#7D8596]">Admin</span>
            <span className="text-[#4B5262]">/</span>
            <span className="font-medium text-white">{currentTabMeta.label}</span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline font-mono-tabular text-xs text-[#7D8596]">
              Signed in as @{user.username}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-white/[0.08] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-6xl space-y-6">
            {bannerFeedback && (
              <div
                role="status"
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                  bannerFeedback.type === 'ok'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                }`}
              >
                <span>{bannerFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setBannerFeedback(null)}
                  className="text-current/70 hover:text-current cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {activeTab === 'ai-studio' && isOwner && (
              <section className="flex min-h-[68vh] flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0F1116]">
                <div className="flex items-center gap-3 border-b border-white/[0.08] px-5 py-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-400/10 text-violet-300">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h1 className="font-display text-lg font-semibold text-white">VEXRA AI Studio</h1>
                    <p className="text-xs text-[#9EA6B5]">Powered by Gemini · Owner only</p>
                  </div>
                  <span className="ml-auto rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-medium text-emerald-300">ONLINE</span>
                </div>
                <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
                  {aiMessages.length === 0 && (
                    <div className="mx-auto max-w-lg py-12 text-center">
                      <Bot className="mx-auto h-10 w-10 text-violet-300" />
                      <h2 className="mt-4 text-lg font-semibold text-white">What should we build today?</h2>
                      <p className="mt-2 text-sm text-[#9EA6B5]">Describe a feature, a design change, or a bug. Gemini can help plan the implementation and write code guidance.</p>
                      <div className="mt-5 flex flex-wrap justify-center gap-2">
                        {['Redesign the dashboard navigation','Add a new profile feature','Help me fix a website bug'].map((suggestion) => (
                          <button key={suggestion} type="button" onClick={() => setAiDraft(suggestion)} className="rounded-full border border-white/10 bg-white/[.04] px-3 py-2 text-xs text-[#C4C9D4] hover:border-violet-400/40 hover:text-white">{suggestion}</button>
                        ))}
                      </div>
                    </div>
                  )}
                  {aiMessages.map((message, index) => (
                    <div key={index} className={message.role === 'user' ? 'ml-auto max-w-[88%] rounded-2xl rounded-br-sm bg-violet-500/15 px-4 py-3 text-sm text-white' : 'mr-auto max-w-[94%] rounded-2xl rounded-bl-sm border border-white/[.08] bg-[#171A22] px-4 py-3 text-sm leading-relaxed text-[#D8DCE5] whitespace-pre-wrap'}>
                      {message.text}
                    </div>
                  ))}
                  {aiBusy && <div className="text-xs text-violet-300">Gemini is thinking…</div>}
                </div>
                <form onSubmit={handleSendAiMessage} className="border-t border-white/[.08] p-3 sm:p-4">
                  <div className="flex items-end gap-2 rounded-xl border border-white/10 bg-[#090B10] p-2 focus-within:border-violet-400/40">
                    <textarea value={aiDraft} onChange={(e) => setAiDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSendAiMessage(e as unknown as React.FormEvent); } }} rows={2} maxLength={4000} placeholder="Tell Gemini what you want to add or change…" className="max-h-36 min-h-[48px] flex-1 resize-y bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-[#687080]" />
                    <button type="submit" disabled={!aiDraft.trim() || aiBusy} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-500 text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Send message">
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-2 text-center text-[10px] text-[#737B8B]">Gemini provides guidance only. It does not edit or deploy website files.</p>
                </form>
              </section>
            )}

            {activeTab === 'custom-domains' && (
              <section className="space-y-5">
                <div>
                  <h1 className="font-display text-2xl font-semibold text-white">Custom Domain Requests</h1>
                  <p className="mt-1 text-sm text-[#9EA6B5]">Approve access only after the team confirms payment in the Discord ticket.</p>
                </div>
                <div className="flex justify-end">
                  <button type="button" onClick={() => void loadCustomDomainRequests()} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white">Refresh</button>
                </div>
                <form onSubmit={async (e) => {
                  e.preventDefault();
                  setDomainAssignBusy(true);
                  try {
                    const result = await api.assignCustomDomain(domainUsername, domainUrl);
                    showSuccess(`Assigned ${result.assignedUrl} to @${result.username}. DNS must point to VEXRA for it to open.`);
                    setDomainUsername(''); setDomainUrl(''); await loadCustomDomainRequests();
                  } catch (error) { showError(error, 'Could not assign custom URL.'); }
                  finally { setDomainAssignBusy(false); }
                }} className="grid gap-3 rounded-xl border border-white/10 bg-[#0F1116] p-4 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end">
                  <label className="block text-xs text-[#9EA6B5]">Username
                    <input required value={domainUsername} onChange={e => setDomainUsername(e.target.value)} placeholder="username" className="mt-1 w-full rounded-lg border border-white/10 bg-[#090B10] px-3 py-2 text-sm text-white" />
                  </label>
                  <label className="block text-xs text-[#9EA6B5]">Custom URL
                    <input required type="url" value={domainUrl} onChange={e => setDomainUrl(e.target.value)} placeholder="https://malefic.wtf/vexra" className="mt-1 w-full rounded-lg border border-white/10 bg-[#090B10] px-3 py-2 text-sm text-white" />
                  </label>
                  <button disabled={domainAssignBusy || !domainUsername.trim() || !domainUrl.trim()} className="rounded-lg bg-[#5865F2] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{domainAssignBusy ? 'Assigning…' : 'Assign URL'}</button>
                  <p className="text-[11px] leading-5 text-amber-300 sm:col-span-3">Assigning saves the profile URL in VEXRA; it does not configure external DNS or guarantee that the domain resolves to this server.</p>
                </form>
                {domainRequestsLoading ? <p className="text-sm text-[#9EA6B5]">Loading requests...</p> : domainRequests.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-[#0F1116] p-6 text-sm text-[#9EA6B5]">No custom domain requests yet.</div>
                ) : domainRequests.map((item) => (
                  <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#0F1116] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-medium text-white">@{item.username} <span className="ml-2 text-xs text-[#9EA6B5]">{item.status}</span></p>
                      <p className="mt-1 break-all text-xs text-[#9EA6B5]">{item.assignedUrl || 'No custom URL assigned'}</p>
                      <p className="mt-1 text-[11px] text-[#737B8B]">{formatDateTime(item.createdAt)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {item.assignedUrl && <button type="button" disabled={domainActionBusy === item.id} onClick={async () => { setDomainActionBusy(item.id); try { await api.removeCustomDomain(item.username); showSuccess('Custom URL removed.'); await loadCustomDomainRequests(); } catch (e) { showError(e, 'Could not remove custom URL.'); } finally { setDomainActionBusy(null); } }} className="rounded-lg border border-rose-500/30 px-3 py-2 text-xs text-rose-300 disabled:opacity-50">Remove URL</button>}
                    </div>
                    {item.status === 'pending' && <div className="flex gap-2">
                      <button type="button" disabled={domainActionBusy === item.id} onClick={async () => { setDomainActionBusy(item.id); try { await api.reviewCustomDomainRequest(item.id, 'approve'); showSuccess('Custom domain access approved.'); await loadCustomDomainRequests(); } catch (e) { showError(e, 'Approval failed.'); } finally { setDomainActionBusy(null); } }} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50">Approve</button>
                      <button type="button" disabled={domainActionBusy === item.id} onClick={async () => { setDomainActionBusy(item.id); try { await api.reviewCustomDomainRequest(item.id, 'reject'); showSuccess('Request rejected.'); await loadCustomDomainRequests(); } catch (e) { showError(e, 'Rejection failed.'); } finally { setDomainActionBusy(null); } }} className="rounded-lg border border-rose-500/30 px-3 py-2 text-xs text-rose-300 disabled:opacity-50">Reject</button>
                    </div>}
                  </div>
                ))}
              </section>
            )}

            {/* 1. OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
                      Administrative Overview
                    </h1>
                    <p className="mt-1 text-sm text-[#9EA6B5]">
                      Platform totals, Premium memberships, staff activity and recent audit events.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadOverview()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#E2E8F0] hover:bg-white/[0.08] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${overviewLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                <section className="relative overflow-hidden rounded-2xl border border-[#168BFF]/20 bg-[radial-gradient(ellipse_at_top_right,rgba(22,139,255,0.18),transparent_42%),linear-gradient(135deg,#111827_0%,#0B0D13_55%,#11101B_100%)] p-5 sm:p-7">
                  <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full border border-white/[0.06]" />
                  <div className="pointer-events-none absolute -right-2 -top-6 h-36 w-36 rounded-full border border-white/[0.06]" />
                  <div className="relative flex flex-wrap items-start justify-between gap-4">
                    <div className="max-w-2xl">
                      <div className="inline-flex items-center gap-2 rounded-full border border-[#168BFF]/25 bg-[#168BFF]/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7DBBFF]">
                        <ShieldCheck className="h-3.5 w-3.5" /> Owner Control Center
                      </div>
                      <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">Command your VEXRA platform.</h2>
                      <p className="mt-2 max-w-xl text-xs leading-5 text-[#A7B2C4] sm:text-sm">Manage your community, memberships, rewards and platform configuration from one secure workspace.</p>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-2">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]" />
                      <span className="text-[11px] font-medium text-emerald-200">Owner session verified</span>
                    </div>
                  </div>
                  <div className="relative mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                    {[
                      { id: 'users', label: 'Users', detail: 'Accounts & access', icon: Users, tint: 'text-sky-300' },
                      { id: 'staff', label: 'Team & Roles', detail: 'Staff permissions', icon: ShieldCheck, tint: 'text-emerald-300' },
                      { id: 'premium', label: 'Premium', detail: 'Plans & memberships', icon: Crown, tint: 'text-amber-300' },
                      { id: 'shop-management', label: 'Shop', detail: 'Products, prices & orders', icon: Gift, tint: 'text-fuchsia-300' },
                      { id: 'token-management', label: 'Tokens', detail: 'Balances & economy', icon: Sparkles, tint: 'text-violet-300' },
                      { id: 'reward-management', label: 'Rewards', detail: 'Catalog & claims', icon: Gift, tint: 'text-orange-300' },
                      { id: 'badge-management', label: 'Badges', detail: 'Catalog & awards', icon: ShieldCheck, tint: 'text-emerald-300' },
                      { id: 'giveaways', label: 'Giveaways', detail: 'Winners & grants', icon: Gift, tint: 'text-pink-300' },
                      { id: 'content', label: 'Website Content', detail: 'Announcements & banners', icon: Megaphone, tint: 'text-cyan-300' },
                      { id: 'custom-domains', label: 'Custom Domains', detail: 'Requests & URLs', icon: Globe, tint: 'text-sky-300' },
                      { id: 'settings', label: 'Platform Settings', detail: 'Global configuration', icon: Settings, tint: 'text-[#9EA6B5]' },
                      { id: 'audit', label: 'Security & Logs', detail: 'Administrative history', icon: ScrollText, tint: 'text-rose-300' },
                      { id: 'investigation', label: 'Diagnostics', detail: 'Premium investigations', icon: ShieldAlert, tint: 'text-amber-300' },
                      { id: 'ai-studio', label: 'AI Studio', detail: 'Owner assistant', icon: Sparkles, tint: 'text-violet-300' },
                    ].filter((item) => visibleTabs.some((tab) => tab.id === item.id)).map((item) => {
                      const Icon = item.icon;
                      return (
                        <button key={item.id} type="button" onClick={() => handleTabSelect(item.id as AdminTabId)} className="group flex min-w-0 items-center gap-2.5 rounded-xl border border-white/[0.08] bg-black/20 px-3 py-3 text-left transition hover:-translate-y-0.5 hover:border-[#168BFF]/40 hover:bg-[#168BFF]/[0.08]">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.05]"><Icon className={`h-4 w-4 ${item.tint}`} /></span>
                          <span className="min-w-0"><span className="block truncate text-xs font-semibold text-white">{item.label}</span><span className="mt-0.5 block truncate text-[10px] text-[#778296]">{item.detail}</span></span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {overviewLoading && !overview ? (
                  <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-8 text-center text-sm text-[#9EA6B5]">
                    Loading platform overview...
                  </div>
                ) : overview ? (
                  <>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
                        <div className="flex items-center justify-between text-xs text-[#9EA6B5]">
                          <span>Total Users</span>
                          <Users className="h-4 w-4 text-[#168BFF]" />
                        </div>
                        <p className="mt-3 font-mono-tabular text-3xl font-semibold text-white">
                          {overview.metrics.totalUsers.toLocaleString()}
                        </p>
                        <p className="mt-1 font-mono-tabular text-xs text-[#7D8596]">
                          {overview.metrics.activeUsers} active · {overview.metrics.suspendedUsers} suspended
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
                        <div className="flex items-center justify-between text-xs text-[#9EA6B5]">
                          <span>Premium Members</span>
                          <Crown className="h-4 w-4 text-amber-400" />
                        </div>
                        <p className="mt-3 font-mono-tabular text-3xl font-semibold text-white">
                          {overview.metrics.activePremiumUsers.toLocaleString()}
                        </p>
                        <p className="mt-1 font-mono-tabular text-xs text-[#7D8596]">
                          {overview.metrics.permanentPremiumUsers} permanent · {overview.metrics.timedPremiumUsers} timed
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
                        <div className="flex items-center justify-between text-xs text-[#9EA6B5]">
                          <span>Team & Moderation</span>
                          <ShieldCheck className="h-4 w-4 text-emerald-400" />
                        </div>
                        <p className="mt-3 font-mono-tabular text-3xl font-semibold text-white">
                          {(overview.metrics.staffCount + overview.metrics.adminCount + overview.metrics.ownerCount).toLocaleString()}
                        </p>
                        <p className="mt-1 font-mono-tabular text-xs text-[#7D8596]">
                          {overview.metrics.ownerCount} owner · {overview.metrics.adminCount} admin · {overview.metrics.staffCount} staff
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
                        <div className="flex items-center justify-between text-xs text-[#9EA6B5]">
                          <span>Profile Views</span>
                          <Sparkles className="h-4 w-4 text-[#168BFF]" />
                        </div>
                        <p className="mt-3 font-mono-tabular text-3xl font-semibold text-white">
                          {overview.metrics.totalProfileViews.toLocaleString()}
                        </p>
                        <p className="mt-1 font-mono-tabular text-xs text-[#7D8596]">
                          {overview.metrics.activeContentCount} active notices · {overview.metrics.giveawayCount} giveaways
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      <section className="rounded-xl border border-white/[0.08] bg-[#0F1116] lg:col-span-7">
                        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                          <h2 className="text-sm font-semibold text-white">Recent Administrative Activity</h2>
                          <button
                            type="button"
                            onClick={() => handleTabSelect('audit')}
                            className="text-xs font-medium text-[#168BFF] hover:text-[#60A5FA] whitespace-nowrap cursor-pointer"
                          >
                            View All Logs
                          </button>
                        </div>
                        <div className="divide-y divide-white/[0.06]">
                          {overview.recentActivity.length === 0 ? (
                            <p className="px-5 py-8 text-center text-xs text-[#7D8596]">
                              No administrative actions recorded yet.
                            </p>
                          ) : (
                            overview.recentActivity.map((log) => (
                              <div key={log.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3.5">
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-white">
                                    {ACTION_LABELS[log.action] || log.action}
                                    {log.targetUsername && (
                                      <span className="font-mono-tabular text-[#168BFF]"> @{log.targetUsername}</span>
                                    )}
                                  </p>
                                  <p className="mt-0.5 text-xs text-[#9EA6B5] truncate">
                                    by @{log.actorUsername} ({formatRoleLabel(log.actorRole)})
                                    {log.reason ? ` — ${log.reason}` : ''}
                                  </p>
                                </div>
                                <span className="font-mono-tabular text-[11px] text-[#7D8596] shrink-0">
                                  {formatDateTime(log.createdAt)}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </section>

                      <section className="rounded-xl border border-white/[0.08] bg-[#0F1116] lg:col-span-5">
                        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                          <h2 className="text-sm font-semibold text-white">Newest Accounts</h2>
                          <button
                            type="button"
                            onClick={() => handleTabSelect('users')}
                            className="text-xs font-medium text-[#168BFF] hover:text-[#60A5FA] whitespace-nowrap cursor-pointer"
                          >
                            Manage Users
                          </button>
                        </div>
                        <div className="divide-y divide-white/[0.06]">
                          {overview.recentUsers.map((u) => (
                            <div key={u.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                              <div className="min-w-0">
                                <p className="font-mono-tabular text-xs font-medium text-white truncate">
                                  @{u.username}
                                  {u.hasPremium && (
                                    <span className="ml-2 text-amber-400">Premium</span>
                                  )}
                                </p>
                                <p className="mt-0.5 text-[11px] text-[#7D8596] truncate">
                                  `${u.displayName} · ${formatRoleLabel(u.role)}`
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-xs font-medium text-[#C4C9D4]">{formatRoleLabel(u.role)}</p>
                                <p
                                  className={`text-[11px] ${
                                    u.accountStatus === 'suspended' ? 'text-rose-400' : 'text-emerald-400'
                                  }`}
                                >
                                  {u.accountStatus === 'suspended' ? 'Suspended' : 'Active'}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    </div>
                  </>
                ) : null}
              </div>
            )}

            {/* 2. USERS */}
            {activeTab === 'users' && (
              <div className="space-y-5">
                <div>
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
                    Users Directory
                  </h1>
                  <p className="mt-1 text-sm text-[#9EA6B5]">
                    Search user accounts, update roles, suspend or restore access, and inspect Premium status.
                  </p>
                </div>

                <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#0F1116] p-4 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7D8596]" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search by username, email, or display name..."
                      className="w-full rounded-lg border border-white/12 bg-[#0B0D12] py-2 pl-9 pr-3 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter by role"
                      value={userRoleFilter}
                      onChange={(e) => setUserRoleFilter(e.target.value)}
                      className="rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-xs text-white focus:border-[#168BFF] focus:outline-none"
                    >
                      <option value="all">All Roles</option>
                      <option value="owner">Owner</option>
                      <option value="admin">Admin</option>
                      <option value="staff">Staff</option>
                      <option value="user">User</option>
                    </select>
                    <select
                      aria-label="Filter by status"
                      value={userStatusFilter}
                      onChange={(e) => setUserStatusFilter(e.target.value)}
                      className="rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-xs text-white focus:border-[#168BFF] focus:outline-none"
                    >
                      <option value="all">All Statuses</option>
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void loadUsers()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2A96FF] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Search
                    </button>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1116]">
                  {usersLoading ? (
                    <div className="p-8 text-center text-sm text-[#9EA6B5]">Searching accounts...</div>
                  ) : usersList.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#7D8596]">No matching users found.</div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {usersList.map((entry) => {
                        const targetProtectedForAdmin =
                          !isOwner && (entry.role === 'owner' || entry.role === 'admin');
                        const isSelf = entry.id === user.id;

                        return (
                          <div
                            key={entry.id}
                            className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-tabular text-sm font-semibold text-white">
                                  @{entry.username}
                                </span>
                                <span className="text-xs text-[#7D8596]">· {entry.displayName}</span>
                                <span
                                  className={`text-xs font-medium ${
                                    entry.accountStatus === 'suspended' ? 'text-rose-400' : 'text-emerald-400'
                                  }`}
                                >
                                  {entry.accountStatus === 'suspended' ? 'Suspended' : 'Active'}
                                </span>
                                {entry.entitlements.hasPremium && (
                                  <span className="text-xs font-medium text-amber-400">
                                    Premium ({formatDurationBadge(entry.entitlements.premiumExpiresAt)})
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#9EA6B5] truncate">
                                `${formatRoleLabel(entry.role)} (@${entry.username})`{' '}
                                · {entry.viewsCount.toLocaleString()} views · Joined{' '}
                                {formatDateTime(entry.createdAt)}
                              </p>
                              {entry.accountStatus === 'suspended' && entry.statusReason && (
                                <p className="text-xs text-rose-300">Reason: {entry.statusReason}</p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <select
                                aria-label={`Role for ${entry.username}`}
                                value={entry.role}
                                disabled={targetProtectedForAdmin}
                                onChange={(e) => handleRoleChangeRequest(entry, e.target.value as UserRole)}
                                className="rounded-lg border border-white/12 bg-[#0B0D12] px-2.5 py-1.5 text-xs text-white disabled:opacity-50 focus:border-[#168BFF] focus:outline-none"
                              >
                                {(isOwner || entry.role === 'owner') && <option value="owner">Owner</option>}
                                {(isOwner || entry.role === 'admin') && <option value="admin">Admin</option>}
                                <option value="staff">Staff</option>
                                <option value="user">User</option>
                              </select>

                              {!isSelf && !targetProtectedForAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleAccountStatus(entry)}
                                  className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                                    entry.accountStatus === 'active'
                                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                                      : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                                  }`}
                                >
                                  {entry.accountStatus === 'active' ? (
                                    <>
                                      <ShieldAlert className="h-3.5 w-3.5" />
                                      Suspend
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="h-3.5 w-3.5" />
                                      Restore
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 3. STAFF MANAGEMENT */}
            {activeTab === 'staff' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
                    Staff Management
                  </h1>
                  <p className="mt-1 text-sm text-[#9EA6B5]">
                    Assign or remove Staff team members. Staff members receive limited moderation access and cannot grant or revoke Premium.
                  </p>
                </div>

                <form
                  onSubmit={handleAddStaff}
                  className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4"
                >
                  <h2 className="text-sm font-semibold text-white">Assign Staff Member</h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">
                        Username or Email
                      </label>
                      <input
                        type="text"
                        required
                        value={staffIdentifier}
                        onChange={(e) => setStaffIdentifier(e.target.value)}
                        placeholder="username or email@domain.com"
                        className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">
                        Reason (Optional)
                      </label>
                      <input
                        type="text"
                        value={staffReason}
                        onChange={(e) => setStaffReason(e.target.value)}
                        placeholder="Community moderation team"
                        className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={staffBusy || !staffIdentifier.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white hover:bg-[#2A96FF] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {staffBusy ? 'Assigning...' : 'Add Staff Member'}
                    </button>
                  </div>
                </form>

                <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1116]">
                  <div className="border-b border-white/[0.06] px-5 py-3.5">
                    <h2 className="text-sm font-semibold text-white">Leadership & Staff Roster</h2>
                  </div>
                  {staffLoading ? (
                    <div className="p-8 text-center text-sm text-[#9EA6B5]">Loading team roster...</div>
                  ) : staffMembers.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#7D8596]">No team members assigned yet.</div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {staffMembers.map((member) => (
                        <div
                          key={member.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                        >
                          <div className="min-w-0">
                            <p className="font-mono-tabular text-sm font-medium text-white">
                              @{member.username}
                              <span className="ml-2 text-xs font-normal text-[#168BFF]">
                                {formatRoleLabel(member.role)}
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs text-[#7D8596]">
                              `@${member.username} · ${formatRoleLabel(member.role)}`{' '}
                              · {member.staffBadgeAwarded ? 'Staff badge active' : 'Administrative role'}
                            </p>
                          </div>
                          <div className="shrink-0">
                            {member.role === 'staff' ? (
                              <button
                                type="button"
                                onClick={() => handleRemoveStaff(member)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 whitespace-nowrap cursor-pointer"
                              >
                                <UserMinus className="h-3.5 w-3.5" />
                                Remove Staff
                              </button>
                            ) : (
                              <span className="text-xs text-[#7D8596]">Managed via Owner role settings</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 4. PREMIUM MANAGEMENT */}
            {activeTab === 'premium' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
                    Premium Management
                  </h1>
                  <p className="mt-1 text-sm text-[#9EA6B5]">
                    Grant timed (7, 30, 90 days) or permanent Premium access, or revoke Premium from an account.
                  </p>
                </div>

                <form
                  onSubmit={handleGrantPremium}
                  className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4"
                >
                  <h2 className="text-sm font-semibold text-white">Grant Premium Access</h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">
                        Target Username or Email
                      </label>
                      <input
                        type="text"
                        required
                        value={premiumIdentifier}
                        onChange={(e) => setPremiumIdentifier(e.target.value)}
                        placeholder="username or email@domain.com"
                        className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">
                        Reason (Optional)
                      </label>
                      <input
                        type="text"
                        value={premiumReason}
                        onChange={(e) => setPremiumReason(e.target.value)}
                        placeholder="Support grant or partnership"
                        className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="mb-2 block text-xs font-medium text-[#C4C9D4]">Duration</span>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(['7', '30', '90', 'permanent'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setPremiumDuration(opt)}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            premiumDuration === opt
                              ? 'border-[#168BFF] bg-[#168BFF]/15 text-white'
                              : 'border-white/12 bg-[#0B0D12] text-[#9EA6B5] hover:text-white'
                          }`}
                        >
                          {opt === 'permanent' ? 'Permanent' : `${opt} Days`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={premiumBusy || !premiumIdentifier.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white hover:bg-[#2A96FF] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Crown className="h-3.5 w-3.5" />
                      {premiumBusy ? 'Granting...' : 'Grant Premium'}
                    </button>
                  </div>
                </form>

                <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1116]">
                  <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
                    <h2 className="text-sm font-semibold text-white">Active Premium Accounts</h2>
                    <span className="font-mono-tabular text-xs text-[#7D8596]">
                      {premiumMembers.length} active
                    </span>
                  </div>
                  {premiumLoading ? (
                    <div className="p-8 text-center text-sm text-[#9EA6B5]">Loading Premium members...</div>
                  ) : premiumMembers.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#7D8596]">No active Premium accounts yet.</div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {premiumMembers.map((member) => (
                        <div
                          key={member.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                        >
                          <div className="min-w-0">
                            <p className="font-mono-tabular text-sm font-medium text-white">
                              @{member.username}
                              <span className="ml-2 text-xs font-normal text-amber-400">
                                {member.isPermanent
                                  ? 'Permanent'
                                  : `Expires ${formatDateTime(member.premiumExpiresAt)} (${formatDurationBadge(
                                      member.premiumExpiresAt
                                    )})`}
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs text-[#7D8596]">
                              `@${member.username} · ${formatRoleLabel(member.role)}`
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRevokePremium(member)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Revoke Premium
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 5. GIVEAWAY WINNERS */}
            {activeTab === 'giveaways' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
                    Giveaway Winners
                  </h1>
                  <p className="mt-1 text-sm text-[#9EA6B5]">
                    Select specific accounts or draw random active winners and grant Premium with an audit record.
                  </p>
                </div>

                {!giveawayEnabled && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                    Giveaways are currently paused in Admin Settings. An Owner must re-enable Giveaways before running new draws.
                  </div>
                )}

                <form
                  onSubmit={handleAwardGiveaway}
                  className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">Giveaway Title</label>
                      <input
                        type="text"
                        required
                        value={giveawayTitle}
                        onChange={(e) => setGiveawayTitle(e.target.value)}
                        placeholder="Weekend Discord Nitro & Premium Drop"
                        className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">Selection Mode</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setGiveawayMode('random')}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
                            giveawayMode === 'random'
                              ? 'border-[#168BFF] bg-[#168BFF]/15 text-white'
                              : 'border-white/12 bg-[#0B0D12] text-[#9EA6B5]'
                          }`}
                        >
                          Random Draw
                        </button>
                        <button
                          type="button"
                          onClick={() => setGiveawayMode('specific')}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
                            giveawayMode === 'specific'
                              ? 'border-[#168BFF] bg-[#168BFF]/15 text-white'
                              : 'border-white/12 bg-[#0B0D12] text-[#9EA6B5]'
                          }`}
                        >
                          Specific Users
                        </button>
                      </div>
                    </div>
                  </div>

                  {giveawayMode === 'random' ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">
                          Number of Winners (1–25)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={25}
                          value={giveawayCount}
                          onChange={(e) => setGiveawayCount(Math.min(25, Math.max(1, Number(e.target.value) || 1)))}
                          className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 font-mono-tabular text-sm text-white focus:border-[#168BFF] focus:outline-none"
                        />
                      </div>
                      <label className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-[#0B0D12] px-3 py-2.5 text-xs text-[#C4C9D4] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={giveawayOnlyFree}
                          onChange={(e) => setGiveawayOnlyFree(e.target.checked)}
                          className="h-4 w-4 accent-[#168BFF]"
                        />
                        Only select accounts without active Premium
                      </label>
                    </div>
                  ) : (
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">
                        Winner Usernames or Emails (comma or line separated)
                      </label>
                      <textarea
                        rows={3}
                        value={giveawayUsernames}
                        onChange={(e) => setGiveawayUsernames(e.target.value)}
                        placeholder="alex, aria@example.com"
                        className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <span className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">Prize Duration</span>
                      <div className="grid grid-cols-4 gap-2">
                        {(['7', '30', '90', 'permanent'] as const).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setGiveawayDuration(opt)}
                            className={`rounded-lg border px-2 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
                              giveawayDuration === opt
                                ? 'border-[#168BFF] bg-[#168BFF]/15 text-white'
                                : 'border-white/12 bg-[#0B0D12] text-[#9EA6B5]'
                            }`}
                          >
                            {opt === 'permanent' ? 'Perm' : `${opt}d`}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">Notes (Optional)</label>
                      <input
                        type="text"
                        value={giveawayNotes}
                        onChange={(e) => setGiveawayNotes(e.target.value)}
                        placeholder="Discord community event"
                        className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!giveawayEnabled || giveawayBusy || !giveawayTitle.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white hover:bg-[#2A96FF] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Gift className="h-3.5 w-3.5" />
                      {giveawayBusy ? 'Awarding...' : 'Select & Grant Premium'}
                    </button>
                  </div>
                </form>

                <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1116]">
                  <div className="border-b border-white/[0.06] px-5 py-3.5">
                    <h2 className="text-sm font-semibold text-white">Winner History</h2>
                  </div>
                  {giveawayLoading ? (
                    <div className="p-8 text-center text-sm text-[#9EA6B5]">Loading winners...</div>
                  ) : giveawayWinners.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#7D8596]">No giveaway winners recorded yet.</div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {giveawayWinners.map((w) => (
                        <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">
                              <span className="font-mono-tabular text-[#168BFF]">@{w.username}</span> · {w.title}
                            </p>
                            <p className="mt-0.5 text-xs text-[#7D8596]">
                              {w.durationDays ? `${w.durationDays} days Premium` : 'Permanent Premium'} · Awarded by @
                              {w.awardedByUsername}
                              {w.notes ? ` · ${w.notes}` : ''}
                            </p>
                          </div>
                          <span className="font-mono-tabular text-xs text-[#7D8596] shrink-0">
                            {formatDateTime(w.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 6. WEBSITE MANAGEMENT */}
            {activeTab === 'content' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
                    Website Management
                  </h1>
                  <p className="mt-1 text-sm text-[#9EA6B5]">
                    Create, edit, pause, or delete live announcements, banners, and dashboard notifications.
                  </p>
                </div>

                <form
                  onSubmit={handleSaveContent}
                  className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-white">
                      {editingContentId ? 'Edit Content Item' : 'Create Content Item'}
                    </h2>
                    {editingContentId && (
                      <button
                        type="button"
                        onClick={resetContentForm}
                        className="text-xs text-[#9EA6B5] hover:text-white cursor-pointer"
                      >
                        Cancel Editing
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">Type</label>
                      <select
                        value={contentKind}
                        onChange={(e) => setContentKind(e.target.value as SiteContentKind)}
                        className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white focus:border-[#168BFF] focus:outline-none"
                      >
                        <option value="announcement">Announcement</option>
                        <option value="banner">Banner</option>
                        <option value="notification">Notification</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">Tone</label>
                      <select
                        value={contentTone}
                        onChange={(e) => setContentTone(e.target.value as SiteContentTone)}
                        className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white focus:border-[#168BFF] focus:outline-none"
                      >
                        <option value="accent">Electric Cobalt</option>
                        <option value="info">Neutral Info</option>
                        <option value="success">Success Green</option>
                        <option value="warning">Warning Amber</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <label className="flex w-full items-center gap-2.5 rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={contentActive}
                          onChange={(e) => setContentActive(e.target.checked)}
                          className="h-4 w-4 accent-[#168BFF]"
                        />
                        Visible on site
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">Headline</label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={contentTitle}
                      onChange={(e) => setContentTitle(e.target.value)}
                      placeholder="Vexra Spring Update is Live"
                      className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">Message Body</label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={contentMessage}
                      onChange={(e) => setContentMessage(e.target.value)}
                      placeholder="New animated effects and badge drops are now unlocked in the dashboard."
                      className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">
                        Link Label (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={contentLinkLabel}
                        onChange={(e) => setContentLinkLabel(e.target.value)}
                        placeholder="Open Badges"
                        className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">
                        Link URL (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={240}
                        value={contentLinkUrl}
                        onChange={(e) => setContentLinkUrl(e.target.value)}
                        placeholder="/dashboard?tab=badges or https://..."
                        className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={contentBusy || !contentTitle.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white hover:bg-[#2A96FF] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Megaphone className="h-3.5 w-3.5" />
                      {contentBusy
                        ? 'Saving...'
                        : editingContentId
                          ? 'Save Content Update'
                          : 'Publish Content'}
                    </button>
                  </div>
                </form>

                <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1116]">
                  <div className="border-b border-white/[0.06] px-5 py-3.5">
                    <h2 className="text-sm font-semibold text-white">Published & Draft Content</h2>
                  </div>
                  {contentLoading ? (
                    <div className="p-8 text-center text-sm text-[#9EA6B5]">Loading content items...</div>
                  ) : contentItems.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#7D8596]">No announcements, banners, or notifications yet.</div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {contentItems.map((item) => (
                        <div key={item.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-white">{item.title}</span>
                              <span className="text-xs text-[#168BFF] capitalize">{item.kind}</span>
                              <span
                                className={`text-xs ${item.isActive ? 'text-emerald-400' : 'text-[#7D8596]'}`}
                              >
                                {item.isActive ? 'Active' : 'Paused'}
                              </span>
                            </div>
                            {item.message && <p className="text-xs text-[#9EA6B5]">{item.message}</p>}
                            {item.linkUrl && (
                              <p className="font-mono-tabular text-[11px] text-[#7D8596]">
                                Link: {item.linkLabel || item.linkUrl} ({item.linkUrl})
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleToggleContentActive(item)}
                              className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:bg-white/[0.08] whitespace-nowrap cursor-pointer"
                            >
                              {item.isActive ? 'Pause' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditContent(item)}
                              className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:bg-white/[0.08] whitespace-nowrap cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteContent(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 whitespace-nowrap cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 7. AUDIT LOGS */}
            {activeTab === 'audit' && (
              <div className="space-y-5">
                <div>
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
                    Audit Logs
                  </h1>
                  <p className="mt-1 text-sm text-[#9EA6B5]">
                    Immutable administrative log recording action type, actor, affected account, reason, and timestamp.
                  </p>
                </div>

                <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#0F1116] p-4 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7D8596]" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Filter by admin username, affected user, or reason..."
                      className="w-full rounded-lg border border-white/12 bg-[#0B0D12] py-2 pl-9 pr-3 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Filter by audit action"
                      value={auditActionFilter}
                      onChange={(e) => setAuditActionFilter(e.target.value)}
                      className="rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-xs text-white focus:border-[#168BFF] focus:outline-none"
                    >
                      <option value="all">All Actions</option>
                      {Object.entries(ACTION_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void loadAuditLogs()}
                      className="rounded-lg bg-[#168BFF] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2A96FF] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1116]">
                  {auditLoading ? (
                    <div className="p-8 text-center text-sm text-[#9EA6B5]">Loading audit trail...</div>
                  ) : auditLogs.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#7D8596]">No matching audit records found.</div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {auditLogs.map((log) => (
                        <div key={log.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <p className="text-sm font-medium text-white">
                              {ACTION_LABELS[log.action] || log.action}
                              {log.targetUsername && (
                                <span className="font-mono-tabular text-[#168BFF]"> @{log.targetUsername}</span>
                              )}
                            </p>
                            <p className="text-xs text-[#9EA6B5]">
                              Actor: <span className="font-mono-tabular text-white">@{log.actorUsername}</span> (
                              {formatRoleLabel(log.actorRole)})
                              {log.reason ? ` · Reason: ${log.reason}` : ''}
                            </p>
                          </div>
                          <span className="font-mono-tabular text-xs text-[#7D8596] shrink-0">
                            {formatDateTime(log.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'navigation-manager' && isOwner && <OwnerNavigationManagerSection />}

            {/* 8. SETTINGS */}
            {activeTab === 'settings' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
                    Administrative Settings
                  </h1>
                  <p className="mt-1 text-sm text-[#9EA6B5]">
                    Platform access controls and operational toggles. Only the Owner account can modify global settings.
                  </p>
                </div>

                {!isOwner && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                    You are viewing Settings with Admin permissions. Saving changes requires Owner privileges.
                  </div>
                )}

                {settingsLoading || !settingsData ? (
                  <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-8 text-center text-sm text-[#9EA6B5]">
                    Loading administrative configuration...
                  </div>
                ) : (
                  <form onSubmit={handleSaveSettings} className="space-y-6">
                    <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#0F1116]">
                      <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
                        <div>
                          <p className="text-sm font-medium text-white">New Account Registrations</p>
                          <p className="mt-0.5 text-xs text-[#9EA6B5]">
                            Allow visitors to register new accounts on vexra.wtf.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          disabled={!isOwner}
                          checked={settingsData.registrationsEnabled}
                          onChange={(e) =>
                            setSettingsData({ ...settingsData, registrationsEnabled: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#168BFF]"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
                        <div>
                          <p className="text-sm font-medium text-white">Giveaway Draws Enabled</p>
                          <p className="mt-0.5 text-xs text-[#9EA6B5]">
                            Permit administrators to run giveaway draws and award winners.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          disabled={!isOwner}
                          checked={settingsData.giveawaysEnabled}
                          onChange={(e) =>
                            setSettingsData({ ...settingsData, giveawaysEnabled: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#168BFF]"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
                        <div>
                          <p className="text-sm font-medium text-white">Site Banners & Notifications</p>
                          <p className="mt-0.5 text-xs text-[#9EA6B5]">
                            Display active announcements, banners, and dashboard notifications publicly.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          disabled={!isOwner}
                          checked={settingsData.siteBannersEnabled}
                          onChange={(e) =>
                            setSettingsData({ ...settingsData, siteBannersEnabled: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#168BFF]"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
                        <div>
                          <p className="text-sm font-medium text-white">Staff Account Moderation</p>
                          <p className="mt-0.5 text-xs text-[#9EA6B5]">
                            Allow Staff members to review and suspend/restore standard user accounts. Staff never gain Premium access.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          disabled={!isOwner}
                          checked={settingsData.staffModerationEnabled}
                          onChange={(e) =>
                            setSettingsData({ ...settingsData, staffModerationEnabled: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#168BFF]"
                        />
                      </label>

                      <div className="space-y-3 p-5">
                        <label className="flex items-center justify-between gap-4 cursor-pointer">
                          <div>
                            <p className="text-sm font-medium text-white">Maintenance Banner Mode</p>
                            <p className="mt-0.5 text-xs text-[#9EA6B5]">
                              Show an elevated maintenance notice across the public storefront and dashboard.
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            disabled={!isOwner}
                            checked={settingsData.maintenanceMode}
                            onChange={(e) =>
                              setSettingsData({ ...settingsData, maintenanceMode: e.target.checked })
                            }
                            className="h-4 w-4 accent-[#168BFF]"
                          />
                        </label>
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">
                            Maintenance Message
                          </label>
                          <input
                            type="text"
                            disabled={!isOwner}
                            maxLength={240}
                            value={settingsData.maintenanceMessage}
                            onChange={(e) =>
                              setSettingsData({ ...settingsData, maintenanceMessage: e.target.value })
                            }
                            className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white disabled:opacity-60 focus:border-[#168BFF] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {integrationsStatus && (
                      <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 sm:grid-cols-3">
                        <div>
                          <p className="text-xs text-[#7D8596]">Stripe Checkout</p>
                          <p
                            className={`mt-1 text-sm font-medium ${
                              integrationsStatus.stripeConfigured ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {integrationsStatus.stripeConfigured ? 'Configured' : 'Not Configured'}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#7D8596]">SMTP Mail Delivery</p>
                          <p
                            className={`mt-1 text-sm font-medium ${
                              integrationsStatus.smtpConfigured ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {integrationsStatus.smtpConfigured ? 'Configured' : 'Not Configured'}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#7D8596]">Discord Invite</p>
                          <p
                            className={`mt-1 text-sm font-medium ${
                              integrationsStatus.discordConfigured ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {integrationsStatus.discordConfigured ? 'Configured' : 'Not Configured'}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="font-mono-tabular text-xs text-[#7D8596]">
                        {settingsData.updatedBy
                          ? `Last saved by @${settingsData.updatedBy} on ${formatDateTime(settingsData.updatedAt)}`
                          : 'Using default platform settings'}
                      </span>
                      {isOwner && (
                        <button
                          type="submit"
                          disabled={settingsBusy}
                          className="rounded-lg bg-[#168BFF] px-5 py-2.5 text-xs font-medium text-white hover:bg-[#2A96FF] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {settingsBusy ? 'Saving...' : 'Save Settings'}
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* TEMPORARY OWNER DIAGNOSTIC: PREMIUM INVESTIGATION */}
            {activeTab === 'badge-management' && isOwner && <OwnerBadgeManagementSection />}
            {activeTab === 'reward-management' && isOwner && <OwnerRewardsManagementSection />}
            {activeTab === 'shop-management' && isOwner && <OwnerShopManagementSection />}
            {activeTab === 'token-management' && isOwner && <OwnerTokenManagementSection />}
            {activeTab === 'investigation' && isOwner && <PremiumInvestigationSection />}
          </div>
        </main>
      </div>

      {/* Confirmation Dialog */}
      {confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0F1116] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                  confirmModal.tone === 'danger'
                    ? 'border-rose-500/30 bg-rose-500/15 text-rose-400'
                    : 'border-[#168BFF]/30 bg-[#168BFF]/15 text-[#168BFF]'
                }`}
              >
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="confirm-dialog-title" className="font-display text-base font-semibold text-white">
                  {confirmModal.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#9EA6B5]">{confirmModal.description}</p>
              </div>
            </div>

            {confirmModal.showReasonInput && (
              <div className="mt-4">
                <label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">
                  {confirmModal.reasonLabel || 'Reason'}
                </label>
                <input
                  type="text"
                  value={confirmReason}
                  onChange={(e) => setConfirmReason(e.target.value)}
                  placeholder={confirmModal.reasonPlaceholder || 'Optional audit note'}
                  className="w-full rounded-lg border border-white/12 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                />
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmModal(null)}
                className="rounded-lg border border-white/12 bg-white/[0.04] px-4 py-2 text-xs font-medium text-[#E2E8F0] hover:bg-white/[0.08] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void executeConfirm()}
                className={`rounded-lg px-4 py-2 text-xs font-medium text-white disabled:opacity-50 whitespace-nowrap cursor-pointer ${
                  confirmModal.tone === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-[#168BFF] hover:bg-[#2A96FF]'
                }`}
              >
                {confirmBusy ? 'Processing...' : confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
