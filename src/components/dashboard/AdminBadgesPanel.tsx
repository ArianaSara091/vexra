import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { api, resolveMediaUrl } from '../../lib/api';
import {
  AdminUserBadgeEntry,
  AwardRule,
  BadgeCategory,
  BadgeDefinition,
  BadgeRequestEntry,
  UserEntitlements,
} from '../../types';
import { BadgeIcon } from '../BadgeIcon';

interface Props {
  onBadgesChanged?: () => void;
}

const BADGE_CATEGORIES: Array<{ id: BadgeCategory; label: string }> = [
  { id: 'staff', label: 'Staff' },
  { id: 'community', label: 'Community' },
  { id: 'supporter', label: 'Supporter' },
  { id: 'verified', label: 'Verified' },
  { id: 'creator', label: 'Creator' },
  { id: 'event', label: 'Event' },
  { id: 'achievement', label: 'Achievement' },
  { id: 'general', label: 'General' },
];

const AWARD_RULE_OPTIONS: Array<{ id: AwardRule; label: string }> = [
  { id: 'manual', label: 'Manual Admin Award' },
  { id: 'staff_role', label: 'Automatic: Staff Role Assigned' },
  { id: 'helper_eligibility', label: 'Automatic: Helper Eligibility Verified' },
  { id: 'premium_purchase', label: 'Automatic: Premium Payment Confirmed' },
  { id: 'verified_approval', label: 'Automatic: Verification Approved' },
  { id: 'donor_threshold', label: 'Automatic: Confirmed Donations >= €10' },
  { id: 'gift_confirmation', label: 'Automatic: Confirmed Gift Sent' },
  { id: 'image_host_purchase', label: 'Automatic: Image Host Payment Confirmed' },
];

const BADGE_COLOR_SWATCHES = [
  '#168BFF',
  '#38BDF8',
  '#A78BFA',
  '#34D399',
  '#FBBF24',
  '#FB7185',
  '#F97316',
  '#E2E8F0',
];

const SVG_PRESETS: Array<{ id: string; label: string; svg: string }> = [
  {
    id: 'shield',
    label: 'Shield',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#168BFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
  },
  {
    id: 'crown',
    label: 'Crown',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#FBBF24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/></svg>',
  },
  {
    id: 'verified',
    label: 'Verified',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#38BDF8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/></svg>',
  },
  {
    id: 'heart',
    label: 'Heart',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#FB7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>',
  },
  {
    id: 'gift',
    label: 'Gift',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#A78BFA" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/></svg>',
  },
  {
    id: 'image',
    label: 'Image',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#F97316" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>',
  },
];

function slugifyBadgeId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 48);
}

export function AdminBadgesPanel({ onBadgesChanged }: Props) {
  const [badges, setBadges] = useState<BadgeDefinition[]>([]);
  const [loadingBadges, setLoadingBadges] = useState(true);

  const [requests, setRequests] = useState<BadgeRequestEntry[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [requestFeedback, setRequestFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editingBadgeId, setEditingBadgeId] = useState<string | null>(null);
  const [badgeIdInput, setBadgeIdInput] = useState('');
  const [idTouched, setIdTouched] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [requirement, setRequirement] = useState('');
  const [actionLabel, setActionLabel] = useState('');
  const [actionUrl, setActionUrl] = useState('');
  const [awardRule, setAwardRule] = useState<string>('manual');
  const [awardText, setAwardText] = useState('');
  const [category, setCategory] = useState<string>('general');
  const [color, setColor] = useState('#168BFF');
  const [svgIcon, setSvgIcon] = useState(SVG_PRESETS[0].svg);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingSvg, setUploadingSvg] = useState(false);
  const [formFeedback, setFormFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [userQuery, setUserQuery] = useState('');
  const [users, setUsers] = useState<AdminUserBadgeEntry[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selectedBadgeByUser, setSelectedBadgeByUser] = useState<Record<string, string>>({});
  const [assignFeedback, setAssignFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyUserKey, setBusyUserKey] = useState<string | null>(null);

  const svgFileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchBadges = useCallback(async () => {
    setLoadingBadges(true);
    try {
      const res = await api.getAdminBadges();
      setBadges(res.badges);
    } catch (err) {
      setFormFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load badges.',
      });
    } finally {
      setLoadingBadges(false);
    }
  }, []);

  const fetchRequests = useCallback(async () => {
    setLoadingRequests(true);
    try {
      const res = await api.getAdminBadgeRequests();
      setRequests(res.requests);
    } catch (err) {
      setRequestFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load badge requests.',
      });
    } finally {
      setLoadingRequests(false);
    }
  }, []);

  const fetchUsers = useCallback(async (query: string) => {
    setLoadingUsers(true);
    try {
      const res = await api.searchAdminUsers(query);
      setUsers(res.users);
    } catch (err) {
      setAssignFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to search users.',
      });
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    fetchBadges();
    fetchRequests();
    fetchUsers('');
  }, [fetchBadges, fetchRequests, fetchUsers]);

  const resetForm = () => {
    setEditingBadgeId(null);
    setBadgeIdInput('');
    setIdTouched(false);
    setName('');
    setDescription('');
    setRequirement('');
    setActionLabel('');
    setActionUrl('');
    setAwardRule('manual');
    setAwardText('');
    setCategory('general');
    setColor('#168BFF');
    setSvgIcon(SVG_PRESETS[0].svg);
  };

  const handleStartEdit = (badge: BadgeDefinition) => {
    setEditingBadgeId(badge.id);
    setBadgeIdInput(badge.id);
    setIdTouched(true);
    setName(badge.name);
    setDescription(badge.description);
    setRequirement(badge.requirement || '');
    setActionLabel(badge.actionLabel || '');
    setActionUrl(badge.actionUrl || '');
    setAwardRule(badge.awardRule || 'manual');
    setAwardText(badge.awardText || '');
    setCategory(badge.category || 'general');
    setColor(badge.color || '#168BFF');
    setSvgIcon(badge.svgIcon);
    setFormFeedback(null);
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!editingBadgeId && !idTouched) {
      setBadgeIdInput(slugifyBadgeId(val));
    }
  };

  const handleSvgFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingSvg(true);
    setFormFeedback(null);
    try {
      const res = await api.uploadBadgeSvg(file);
      setSvgIcon(res.svgIcon);
      setFormFeedback({ type: 'ok', text: `Validated and loaded "${file.name}".` });
    } catch (err) {
      setFormFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to validate SVG file.',
      });
    } finally {
      setUploadingSvg(false);
    }
  };

  const handleSaveBadge = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormFeedback(null);

    try {
      const payload = {
        name,
        description,
        requirement,
        actionLabel,
        actionUrl,
        awardRule,
        awardText,
        category,
        color,
        svgIcon,
      };
      if (editingBadgeId) {
        await api.updateBadge(editingBadgeId, payload);
        setFormFeedback({ type: 'ok', text: `Updated badge "${name}".` });
      } else {
        await api.createBadge({
          id: badgeIdInput.trim() || slugifyBadgeId(name),
          ...payload,
        });
        setFormFeedback({ type: 'ok', text: `Created badge "${name}".` });
      }
      resetForm();
      await fetchBadges();
      await fetchUsers(userQuery);
      onBadgesChanged?.();
    } catch (err) {
      setFormFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save badge.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteBadge = async (badge: BadgeDefinition) => {
    setFormFeedback(null);
    try {
      await api.deleteBadge(badge.id);
      if (editingBadgeId === badge.id) {
        resetForm();
      }
      setFormFeedback({ type: 'ok', text: `Deleted badge "${badge.name}".` });
      await fetchBadges();
      await fetchUsers(userQuery);
      onBadgesChanged?.();
    } catch (err) {
      setFormFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete badge.',
      });
    }
  };

  const handleConfirmRequest = async (reqEntry: BadgeRequestEntry) => {
    setBusyUserKey(`req:${reqEntry.id}`);
    setRequestFeedback(null);
    try {
      const res = await api.confirmBadgeRequest(reqEntry.id);
      setRequestFeedback({ type: 'ok', text: res.message });
      await Promise.all([fetchRequests(), fetchBadges(), fetchUsers(userQuery)]);
      onBadgesChanged?.();
    } catch (err) {
      setRequestFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to confirm request.',
      });
    } finally {
      setBusyUserKey(null);
    }
  };

  const handleRejectRequest = async (reqEntry: BadgeRequestEntry) => {
    setBusyUserKey(`req:${reqEntry.id}`);
    setRequestFeedback(null);
    try {
      const res = await api.rejectBadgeRequest(reqEntry.id);
      setRequestFeedback({ type: 'ok', text: res.message });
      await fetchRequests();
    } catch (err) {
      setRequestFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to reject request.',
      });
    } finally {
      setBusyUserKey(null);
    }
  };

  const handleToggleEntitlement = async (
    targetUser: AdminUserBadgeEntry,
    patch: Partial<UserEntitlements>
  ) => {
    setBusyUserKey(`ent:${targetUser.id}`);
    setAssignFeedback(null);
    try {
      const res = await api.updateAdminUserEntitlements(targetUser.id, patch);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === targetUser.id
            ? { ...u, entitlements: res.entitlements, badges: res.badges }
            : u
        )
      );
      setAssignFeedback({ type: 'ok', text: res.message });
      await fetchBadges();
      onBadgesChanged?.();
    } catch (err) {
      setAssignFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update user roles.',
      });
    } finally {
      setBusyUserKey(null);
    }
  };

  const handleAwardBadge = async (targetUser: AdminUserBadgeEntry) => {
    const earnedIds = new Set(targetUser.badges.map((b) => b.id));
    const availableBadges = badges.filter((b) => !earnedIds.has(b.id));
    const selectedId = selectedBadgeByUser[targetUser.id];
    // Ignore stale selections after a badge has already been awarded.
    const chosenId = selectedId && availableBadges.some((badge) => badge.id === selectedId)
      ? selectedId
      : availableBadges[0]?.id;
    if (!chosenId) return;

    setBusyUserKey(`award:${targetUser.id}`);
    setAssignFeedback(null);
    try {
      const res = await api.awardBadge(targetUser.id, chosenId);
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, badges: res.badges } : u))
      );
      setAssignFeedback({
        type: 'ok',
        text: `Awarded "${res.badge.name}" badge to @${targetUser.username}.`,
      });
      await fetchBadges();
      onBadgesChanged?.();
    } catch (err) {
      setAssignFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to award badge.',
      });
    } finally {
      setBusyUserKey(null);
    }
  };

  const handleRevokeBadge = async (targetUser: AdminUserBadgeEntry, badgeId: string, badgeName: string) => {
    setBusyUserKey(`revoke:${targetUser.id}:${badgeId}`);
    setAssignFeedback(null);
    try {
      const res = await api.revokeBadge(targetUser.id, badgeId);
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, badges: res.badges } : u))
      );
      setAssignFeedback({
        type: 'ok',
        text: `Revoked "${badgeName}" badge from @${targetUser.username}.`,
      });
      await fetchBadges();
      onBadgesChanged?.();
    } catch (err) {
      setAssignFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to revoke badge.',
      });
    } finally {
      setBusyUserKey(null);
    }
  };

  const pendingRequests = requests.filter((r) => r.status === 'pending');

  return (
    <div className="space-y-6">
      {/* Pending Confirmations & Approvals Queue */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#168BFF]" />
              Pending Confirmations & Approvals ({pendingRequests.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#9EA6B5]">
              Confirming a payment, donation, gift, or eligibility verification automatically awards the matching badge.
            </p>
          </div>
        </div>

        {requestFeedback && (
          <p className={`text-xs ${requestFeedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'}`}>
            {requestFeedback.text}
          </p>
        )}

        {loadingRequests ? (
          <div className="py-4 text-center text-xs text-[#7D8596]">Loading requests...</div>
        ) : pendingRequests.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 bg-[#080808] p-4 text-center text-xs text-[#7D8596]">
            No pending confirmations right now.
          </div>
        ) : (
          <div className="space-y-2.5">
            {pendingRequests.map((reqItem) => (
              <div
                key={reqItem.id}
                className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-[#080808] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-white">@{reqItem.username}</span>
                    <span
                      className="rounded border px-2 py-0.5 text-[11px] font-medium text-white"
                      style={{
                        borderColor: `${reqItem.badgeColor || '#168BFF'}66`,
                        backgroundColor: `${reqItem.badgeColor || '#168BFF'}1A`,
                      }}
                    >
                      {reqItem.badgeName}
                    </span>
                    {reqItem.amountEur > 0 && (
                      <span className="font-mono-tabular text-xs text-emerald-300">
                        €{reqItem.amountEur.toFixed(2)}
                      </span>
                    )}
                    {reqItem.recipientUsername && (
                      <span className="text-xs text-[#C4C9D4]">
                        Gift {reqItem.giftProduct} to @{reqItem.recipientUsername}
                      </span>
                    )}
                  </div>
                  {reqItem.notes && (
                    <p className="text-xs text-[#9EA6B5] break-all">Note: {reqItem.notes}</p>
                  )}
                  <p className="text-[11px] text-[#6E7787]">
                    Submitted {new Date(reqItem.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busyUserKey === `req:${reqItem.id}`}
                    onClick={() => handleConfirmRequest(reqItem)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2A96FF] disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm & Award
                  </button>
                  <button
                    type="button"
                    disabled={busyUserKey === `req:${reqItem.id}`}
                    onClick={() => handleRejectRequest(reqItem)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Roles, Entitlements & User Badge Assignment */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#168BFF]" />
              User Roles, Eligibility & Badges
            </h2>
            <p className="mt-0.5 text-xs text-[#9EA6B5]">
              Assign roles or confirmed entitlements to automatically trigger badge awards, or award/revoke manually.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchUsers(userQuery);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7385]" />
              <input
                type="text"
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="Search users..."
                className="w-48 sm:w-64 rounded-lg border border-white/12 bg-[#080808] py-2 pl-8 pr-3 text-xs text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loadingUsers}
              className="rounded-lg border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-medium text-white hover:bg-white/[0.1] disabled:opacity-50 cursor-pointer"
            >
              Search
            </button>
          </form>
        </div>

        {assignFeedback && (
          <p className={`text-xs ${assignFeedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'}`}>
            {assignFeedback.text}
          </p>
        )}

        {loadingUsers ? (
          <div className="py-6 text-center text-xs text-[#7D8596]">Searching users...</div>
        ) : users.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 bg-[#080808] p-6 text-center text-xs text-[#7D8596]">
            No matching users found.
          </div>
        ) : (
          <div className="space-y-3">
            {users.map((entry) => {
              const earnedIds = new Set(entry.badges.map((b) => b.id));
              const availableToAward = badges.filter((b) => !earnedIds.has(b.id));
              const selectedBadgeId =
                selectedBadgeByUser[entry.id] && !earnedIds.has(selectedBadgeByUser[entry.id])
                  ? selectedBadgeByUser[entry.id]
                  : availableToAward[0]?.id || '';
              const safeAvatar = resolveMediaUrl(entry.avatarUrl);
              const ent = entry.entitlements;

              return (
                <div
                  key={entry.id}
                  className="space-y-3 rounded-xl border border-white/[0.07] bg-[#080808] p-4"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-white/10 bg-[#12151C]">
                        {safeAvatar ? (
                          <img
                            src={safeAvatar}
                            alt={entry.username}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-[#C4C9D4]">
                            {entry.username.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium text-white">
                            {entry.displayName || entry.username}
                          </span>
                          <span className="font-mono-tabular text-xs text-[#9EA6B5]">
                            @{entry.username}
                          </span>
                          {entry.isAdmin && (
                            <span className="rounded border border-[#168BFF]/40 bg-[#168BFF]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#7DC0FF]">
                              {entry.role === 'owner' ? 'Owner' : 'Admin'}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-xs text-[#6E7787]">
                          {entry.role === 'owner' || !entry.email
                            ? `@${entry.username} · ${entry.role === 'owner' ? 'Owner' : 'Protected account'}`
                            : entry.email}
                        </div>
                      </div>
                    </div>

                    {/* Manual Award Controls */}
                    <div className="flex shrink-0 items-center gap-2">
                      {availableToAward.length > 0 ? (
                        <>
                          <select
                            value={selectedBadgeId}
                            onChange={(e) =>
                              setSelectedBadgeByUser((prev) => ({
                                ...prev,
                                [entry.id]: e.target.value,
                              }))
                            }
                            aria-label={`Select badge to award to ${entry.username}`}
                            className="rounded-lg border border-white/12 bg-[#0F1116] px-3 py-2 text-xs text-white focus:border-[#168BFF] focus:outline-none"
                          >
                            {availableToAward.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={busyUserKey === `award:${entry.id}` || !selectedBadgeId}
                            onClick={() => handleAwardBadge(entry)}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#168BFF] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] disabled:opacity-50 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Award
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-[#6E7787]">All badges awarded</span>
                      )}
                    </div>
                  </div>

                  {/* Role & Entitlement Quick Toggles (Auto-Award Rules) */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                    {(
                      [
                        { key: 'staffRole', label: 'Staff Role', active: ent.staffRole },
                        { key: 'helperEligible', label: 'Helper Verified', active: ent.helperEligible },
                        { key: 'hasPremium', label: 'Premium', active: ent.hasPremium },
                        { key: 'creatorVerified', label: 'Creator Verified', active: ent.creatorVerified },
                        { key: 'hasImageHost', label: 'Image Host', active: ent.hasImageHost },
                      ] as const
                    ).map((toggle) => (
                      <button
                        key={toggle.key}
                        type="button"
                        disabled={busyUserKey === `ent:${entry.id}`}
                        onClick={() =>
                          handleToggleEntitlement(entry, { [toggle.key]: !toggle.active })
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          toggle.active
                            ? 'border-[#168BFF]/60 bg-[#168BFF]/15 text-white'
                            : 'border-white/10 bg-[#0F1116] text-[#9EA6B5] hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {toggle.label}: {toggle.active ? 'Active' : 'Off'}
                      </button>
                    ))}
                    <span className="rounded-lg border border-white/10 bg-[#0F1116] px-2.5 py-1 font-mono-tabular text-[11px] text-[#C4C9D4]">
                      Donated: €{ent.donatedEur.toFixed(2)}
                    </span>
                    <span className="rounded-lg border border-white/10 bg-[#0F1116] px-2.5 py-1 font-mono-tabular text-[11px] text-[#C4C9D4]">
                      Gifts: {ent.giftedCount}
                    </span>
                  </div>

                  {/* Earned Badges */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {entry.badges.length === 0 ? (
                      <span className="text-[11px] text-[#5B6374]">No badges awarded yet</span>
                    ) : (
                      entry.badges.map((b) => (
                        <div
                          key={b.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border bg-white/[0.03] px-2.5 py-1 text-xs text-white"
                          style={{
                            borderColor: `${b.color}55`,
                            boxShadow: `0 0 10px ${b.color}22`,
                          }}
                        >
                          <BadgeIcon svgIcon={b.svgIcon} name={b.name} className="h-3.5 w-3.5" />
                          <span>{b.name}</span>
                          <button
                            type="button"
                            disabled={busyUserKey === `revoke:${entry.id}:${b.id}`}
                            onClick={() => handleRevokeBadge(entry, b.id, b.name)}
                            title={`Revoke ${b.name}`}
                            aria-label={`Revoke ${b.name} from ${entry.username}`}
                            className="ml-0.5 rounded p-0.5 text-[#9EA6B5] hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Badge Studio */}
      <form
        onSubmit={handleSaveBadge}
        className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Award className="h-4 w-4 text-[#168BFF]" />
              {editingBadgeId ? `Edit Badge · ${editingBadgeId}` : 'Create Custom Badge'}
            </h2>
            <p className="mt-1 text-xs text-[#9EA6B5]">
              Customize badge copy, requirements, button labels, SVG icons, and automatic award rules.
            </p>
          </div>
          {editingBadgeId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-[#C4C9D4] hover:bg-white/[0.08] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Badge Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={48}
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g. Premium"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Unique Badge ID</label>
            <input
              type="text"
              required
              disabled={Boolean(editingBadgeId)}
              value={badgeIdInput}
              onChange={(e) => {
                setIdTouched(true);
                setBadgeIdInput(slugifyBadgeId(e.target.value));
              }}
              placeholder="premium"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2 font-mono-tabular text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none disabled:opacity-55"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2 text-sm text-white focus:border-[#168BFF] focus:outline-none"
            >
              {BADGE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Description</label>
            <input
              type="text"
              maxLength={240}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Purchase the Premium package."
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Requirement</label>
            <input
              type="text"
              maxLength={240}
              value={requirement}
              onChange={(e) => setRequirement(e.target.value)}
              placeholder="e.g. Successfully purchase a Premium subscription."
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">
              Button Label (Leave blank for None)
            </label>
            <input
              type="text"
              maxLength={32}
              value={actionLabel}
              onChange={(e) => setActionLabel(e.target.value)}
              placeholder="Purchase / Unlock / Donate / Gift"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Award Trigger Rule</label>
            <select
              value={awardRule}
              onChange={(e) => setAwardRule(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2 text-sm text-white focus:border-[#168BFF] focus:outline-none"
            >
              {AWARD_RULE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Award Status Note</label>
            <input
              type="text"
              maxLength={160}
              value={awardText}
              onChange={(e) => setAwardText(e.target.value)}
              placeholder="Automatically after payment confirmation."
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
            />
          </div>
        </div>

        {actionLabel && (
          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">
              External Action URL (Optional, e.g. Discord Invite)
            </label>
            <input
              type="url"
              value={actionUrl}
              onChange={(e) => setActionUrl(e.target.value)}
              placeholder="https://discord.gg/vexra"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
            />
          </div>
        )}

        {/* SVG Icon & Glow Color */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#C4C9D4]">SVG Icon</label>
              <div>
                <input
                  ref={svgFileInputRef}
                  type="file"
                  accept=".svg,image/svg+xml"
                  onChange={handleSvgFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingSvg}
                  onClick={() => svgFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.1] disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-[#168BFF]" />
                  {uploadingSvg ? 'Validating SVG...' : 'Upload Custom SVG'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {SVG_PRESETS.map((preset) => {
                const selected = svgIcon.trim() === preset.svg.trim();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSvgIcon(preset.svg)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#168BFF]/60 bg-[#168BFF]/15 text-white'
                        : 'border-white/10 bg-[#080808] text-[#9EA6B5] hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <BadgeIcon svgIcon={preset.svg} name={preset.label} className="h-4 w-4" />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <textarea
              rows={3}
              required
              value={svgIcon}
              onChange={(e) => setSvgIcon(e.target.value)}
              placeholder="<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>...</svg>"
              className="w-full rounded-lg border border-white/12 bg-[#080808] p-3 font-mono-tabular text-[11px] text-[#C4C9D4] placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#080808] p-4">
            <div className="space-y-3">
              <label className="block text-xs font-medium text-[#C4C9D4]">Tile Glow Color</label>
              <div className="flex flex-wrap items-center gap-2">
                {BADGE_COLOR_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    aria-label={`Select glow color ${swatch}`}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-transform cursor-pointer ${
                      color.toUpperCase() === swatch ? 'scale-110 border-white' : 'border-white/15'
                    }`}
                    style={{ backgroundColor: swatch }}
                  >
                    {color.toUpperCase() === swatch && <Check className="h-3.5 w-3.5 text-[#080808]" />}
                  </button>
                ))}
                <input
                  type="text"
                  maxLength={7}
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-22 rounded-lg border border-white/12 bg-[#0F1116] px-2.5 py-1 font-mono-tabular text-xs text-white focus:border-[#168BFF] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-lg border border-white/[0.06] bg-[#0F1116] p-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-white/[0.04]"
                style={{
                  borderColor: `${color}66`,
                  boxShadow: `0 0 18px ${color}38, inset 0 0 10px ${color}18`,
                }}
              >
                <BadgeIcon svgIcon={svgIcon} name={name || 'Badge Preview'} className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">
                  {name || 'Badge Preview'}
                </div>
                <div className="truncate text-[11px] text-[#9EA6B5]">
                  {description || 'Badge description appears on click'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {formFeedback && (
          <p className={`text-xs ${formFeedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'}`}>
            {formFeedback.text}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] disabled:opacity-60 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {submitting
              ? 'Saving...'
              : editingBadgeId
              ? 'Save Badge Changes'
              : 'Create Badge'}
          </button>
        </div>
      </form>

      {/* Badge Management Grid */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-white">All Badges ({badges.length})</h2>
          <p className="mt-0.5 text-xs text-[#9EA6B5]">
            Edit any badge configuration or remove custom badges.
          </p>
        </div>

        {loadingBadges ? (
          <div className="py-8 text-center text-xs text-[#7D8596]">Loading badges...</div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {badges.map((badge) => (
              <div
                key={badge.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#080808] p-4 transition-colors hover:border-white/15"
              >
                <div className="flex items-start gap-3">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-white/[0.04]"
                    style={{
                      borderColor: `${badge.color}55`,
                      boxShadow: `0 0 18px ${badge.color}30`,
                    }}
                  >
                    <BadgeIcon svgIcon={badge.svgIcon} name={badge.name} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-sm font-semibold text-white">{badge.name}</h3>
                      <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[#9EA6B5]">
                        {badge.category}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono-tabular text-[11px] text-[#7D8596]">
                      ID: {badge.id} {badge.actionLabel ? `· Button: ${badge.actionLabel}` : '· Button: None'}
                    </div>
                    {badge.description && (
                      <p className="mt-1.5 line-clamp-2 text-xs text-[#A1A7B3]">
                        {badge.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px] text-[#7D8596]">
                  <span>
                    {badge.awardedCount ?? 0} awarded · {new Date(badge.createdAt).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(badge)}
                      aria-label={`Edit ${badge.name}`}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-[#C4C9D4] hover:bg-white/[0.09] hover:text-white cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBadge(badge)}
                      aria-label={`Delete ${badge.name}`}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/25 bg-rose-500/[0.07] px-2 py-1 text-xs text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

