import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Gift,
  Globe,
  BarChart3,
  Coins,
  ShieldCheck,
  Users,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutGrid,
  LayoutTemplate,
  Link2,
  LogOut,
  MousePointer,
  Music,
  Palette,
  Save,
  Search,
  Menu,
  X,
  Settings,
  Shield,
  UserCog,
  TreePine,
  ChevronDown,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/authContext';
import { AwardedBadge, CustomButton, SocialLink } from '../types';
import { ProfileConfig } from '../types/vexra';
import { ProfileRenderer } from '../components/ProfileRenderer';
import { SiteNoticesBar } from '../components/SiteNoticesBar';
import { OverviewPanel } from '../components/dashboard/OverviewPanel';
import { ProfileEditorPanel } from '../components/dashboard/ProfileEditorPanel';
import { AppearancePanel } from '../components/dashboard/AppearancePanel';
import { CardsPanel } from '../components/dashboard/CardsPanel';
import { WidgetsPanel } from '../components/dashboard/WidgetsPanel';
import { MusicPanel } from '../components/dashboard/MusicPanel';
import { BackgroundsPanel } from '../components/dashboard/BackgroundsPanel';
import { CursorsPanel } from '../components/dashboard/CursorsPanel';
import { FontsPanel } from '../components/dashboard/FontsPanel';
import { SocialLinksPanel } from '../components/dashboard/SocialLinksPanel';
import { AnalyticsPanel } from '../components/dashboard/AnalyticsPanel';
import { SettingsPanel } from '../components/dashboard/SettingsPanel';
import { AdminBadgesPanel } from '../components/dashboard/AdminBadgesPanel';
import { BadgesCatalogPanel } from '../components/dashboard/BadgesCatalogPanel';
import { TemplatesPanel } from '../components/dashboard/TemplatesPanel';
import { RewardsPanel } from '../components/dashboard/RewardsPanel';
import { ShopPanel } from '../components/dashboard/ShopPanel';
import { ClansPanel } from '../components/dashboard/ClansPanel';
import { FriendsPanel } from '../components/dashboard/FriendsPanel';
import { ChristmasTreePanel } from '../components/dashboard/ChristmasTreePanel';
import { LuckyWheelPanel } from '../components/dashboard/LuckyWheelPanel';

interface Props {
  onNavigate: (path: string) => void;
}

type NavItem = { id: string; label: string; icon: string; preview: boolean; visible: boolean };
type NavGroup = { id: string; label: string; items: NavItem[]; dropdown?: { id: 'personalize' | 'profile'; label: string; items: NavItem[] } };
const DEFAULT_NAV_GROUPS: NavGroup[] = [
  { id: 'workspace', label: 'Main', items: [{ id: 'overview', label: 'Overview', icon: 'LayoutDashboard', preview: false, visible: true }] },
  { id: 'discover', label: 'Discover', items: [
    { id: 'shop', label: 'Shop', icon: 'Coins', preview: false, visible: true },
    { id: 'friends', label: 'Friends', icon: 'Users', preview: false, visible: true },
    { id: 'clans', label: 'Clans', icon: 'ShieldCheck', preview: false, visible: true },
  ] },
  { id: 'customize', label: 'Personalization', items: [], dropdown: { id: 'personalize', label: 'Personalizează', items: [
    { id: 'editor', label: 'Profile', icon: 'UserCog', preview: true, visible: true }, { id: 'look', label: 'Look', icon: 'Palette', preview: true, visible: true },
    { id: 'backgrounds', label: 'Background', icon: 'Image', preview: true, visible: true }, { id: 'effects', label: 'Effects', icon: 'MousePointer', preview: true, visible: true },
    { id: 'music', label: 'Music', icon: 'Music', preview: true, visible: true }, { id: 'links', label: 'Links', icon: 'Link2', preview: true, visible: true },
    { id: 'widgets', label: 'Widgets', icon: 'LayoutGrid', preview: false, visible: true },
  ]}},
  { id: 'community', label: 'Community', items: [
    { id: 'christmas-tree', label: 'Christmas Tree', icon: 'TreePine', preview: false, visible: true },
    { id: 'lucky-wheel', label: 'Lucky Wheel', icon: 'Gift', preview: false, visible: true },
  ]},
  { id: 'account', label: 'Account', items: [], dropdown: { id: 'profile', label: 'Setări', items: [
    { id: 'analytics', label: 'Statistici', icon: 'BarChart3', preview: false, visible: true }, { id: 'settings', label: 'Account Settings', icon: 'Settings', preview: false, visible: true },
    { id: 'badges', label: 'Insigne', icon: 'Award', preview: false, visible: true }, { id: 'custom-domains', label: 'Domains', icon: 'Globe', preview: false, visible: true },
  ]}},
  { id: 'administration', label: 'Administration', items: [{ id: 'admin-panel', label: 'Admin Panel', icon: 'Shield', preview: false, visible: true }] },
];
const NAV_ICON_MAP: Record<string, typeof LayoutDashboard> = {
  LayoutDashboard, Coins, Shield, ShieldCheck, Users, UserCog, Palette, Image: ImageIcon, MousePointer, Music, Link2, LayoutGrid, TreePine, Gift, BarChart3, Settings, Award, Globe,
};
const getNavGroups = (saved: Array<{id:string;label:string;dropdownLabel?:string;items:Array<{id:string;label:string;icon:string;visible:boolean}>}> | null): NavGroup[] => {
  if (!saved?.length) return DEFAULT_NAV_GROUPS;
  const defaults = new Map(DEFAULT_NAV_GROUPS.map(group => [group.id, group]));
  const discoverDefault = defaults.get('discover')!;
  const discoverSource = saved.flatMap(group => ['discover', 'shop', 'social-hub', 'clans'].includes(group.id) ? group.items : []);
  const discoverItems = discoverDefault.items.map(item => {
    const savedItem = discoverSource.find(candidate => candidate.id === item.id);
    return { ...item, ...(savedItem ?? {}), preview: item.preview };
  }).filter(item => item.visible);
  const mapped: NavGroup[] = [];
  let discoverAdded = false;
  for (const group of saved) {
    if (['social-hub', 'clans'].includes(group.id)) continue;
    if (group.id === 'shop' || group.id === 'discover') {
      if (!discoverAdded) {
        const savedDiscover = saved.find(candidate => candidate.id === 'discover');
        mapped.push({ ...discoverDefault, label: savedDiscover?.label || (group.id === 'discover' ? group.label : 'Discover'), items: discoverItems });
        discoverAdded = true;
      }
      continue;
    }
    const fallback = defaults.get(group.id);
    const items = group.items
      .filter(item => !(group.id === 'account' && item.id === 'clans'))
      .map(item => ({ ...item, preview: fallback?.items.concat(fallback.dropdown?.items ?? []).find(x => x.id === item.id)?.preview ?? false }));
    mapped.push({ id: group.id, label: group.label, items: fallback?.dropdown ? [] : items.filter(item => item.visible), dropdown: fallback?.dropdown ? { id: fallback.dropdown.id, label: group.dropdownLabel || fallback.dropdown.label, items: items.filter(item => item.visible) } : undefined });
  }
  if (!discoverAdded) {
    const workspaceIndex = mapped.findIndex(group => group.id === 'workspace');
    mapped.splice(workspaceIndex >= 0 ? workspaceIndex + 1 : mapped.length, 0, { ...discoverDefault, items: discoverItems });
  }
  for (const defaultGroup of DEFAULT_NAV_GROUPS) {
    if (!mapped.some(group => group.id === defaultGroup.id)) mapped.push(defaultGroup);
  }
  return mapped;
};
const TABS = DEFAULT_NAV_GROUPS.flatMap(group => [...group.items, ...(group.dropdown?.items ?? [])]);
type TabId = string;

export function DashboardPage({ onNavigate }: Props) {
  const { user, logout, setUserDirect } = useAuth();
  const [showLuckyWheelPopup, setShowLuckyWheelPopup] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab');
    return !requestedTab && !params.has('checkout');
  });
  const [navGroups, setNavGroups] = useState<NavGroup[]>(DEFAULT_NAV_GROUPS);
  const [activeTab, setActiveTab] = useState<TabId>(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab');
    if (requestedTab && TABS.some((t) => t.id === requestedTab)) {
      return requestedTab as TabId;
    }
    if (params.has('checkout')) {
      return params.get('tab') === 'shop' ? 'shop' : 'badges';
    }
    return 'overview';
  });
  const [badgesView, setBadgesView] = useState<'catalog' | 'admin'>('catalog');
  const [profile, setProfile] = useState<ProfileConfig | null>(null);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [customButtons, setCustomButtons] = useState<CustomButton[]>([]);
  const [badges, setBadges] = useState<AwardedBadge[]>([]);
  const [hasPremium, setHasPremium] = useState(false);
  const [customDomainStatus, setCustomDomainStatus] = useState<{ request: { id: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string; updatedAt: string } | null; canCreate: boolean; assignedUrl?: string | null } | null>(null);
  const [customDomainBusy, setCustomDomainBusy] = useState(false);
  const [canClaimFirstAdmin, setCanClaimFirstAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [openNavGroups, setOpenNavGroups] = useState<Record<string, boolean>>({ Customize: true });
  const [navSearchOpen, setNavSearchOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [discordConnection, setDiscordConnection] = useState<{ connected: boolean; username: string }>({ connected: false, username: '' });
  const [discordConnecting, setDiscordConnecting] = useState(false);

  useEffect(() => {
    let active = true;
    api.getDiscordConnection().then((status) => { if (active) setDiscordConnection(status); }).catch(() => undefined);
    const params = new URLSearchParams(window.location.search);
    if (params.has('discord')) {
      const result = params.get('discord');
      if (result === 'connected') {
        api.getDiscordConnection().then((status) => { if (active) setDiscordConnection(status); }).catch(() => undefined);
        setSaveFeedback({ type: 'ok', text: 'Discord account connected successfully.' });
      } else if (result === 'already-linked') setSaveFeedback({ type: 'err', text: 'This Discord account is already linked to another VEXRA account.' });
      else if (result === 'not-configured') setSaveFeedback({ type: 'err', text: 'Discord OAuth is not configured yet. Add the credentials in cPanel.' });
      else if (result === 'error') setSaveFeedback({ type: 'err', text: 'Discord connection failed. Please try again.' });
      window.history.replaceState({}, '', window.location.pathname);
    }
    return () => { active = false; };
  }, []);
  const handleDiscordConnect = async () => {
    setDiscordConnecting(true);
    try { const result = await api.startDiscordConnection(); window.location.assign(result.url); }
    catch (error) { setSaveFeedback({ type: 'err', text: error instanceof Error ? error.message : 'Unable to start Discord connection.' }); setDiscordConnecting(false); }
  };

  const handleCustomDomainRequest = async () => {
    setCustomDomainBusy(true);
    try {
      const result = await api.requestCustomDomain();
      setCustomDomainStatus({ request: result.request as { id: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string; updatedAt: string }, canCreate: false });
      setSaveFeedback({ type: 'ok', text: 'Request created. Open a ticket in Discord to receive the price and payment instructions.' });
    } catch (error) {
      if (error instanceof Error && error.message.toLowerCase().includes('already pending')) {
        setCustomDomainStatus(await api.getCustomDomainStatus());
      } else {
        setSaveFeedback({ type: 'err', text: error instanceof Error ? error.message : 'Unable to request a custom domain.' });
      }
    } finally { setCustomDomainBusy(false); }
  };

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const [bundle, adminStatus, badgeData] = await Promise.all([
        api.getDashboard(),
        api.getAdminStatus().catch(() => ({ isAdmin: false, role: 'user' as const, canClaimFirstAdmin: false })),
        api.getBadgeCatalog().catch(() => null),
      ]);
      setProfile(bundle.profile);
      setSocialLinks(bundle.socialLinks);
      setCustomButtons(bundle.customButtons);
      setBadges(bundle.badges || []);
      setHasPremium(Boolean(badgeData?.entitlements?.hasPremium));
      setUserDirect(bundle.user);
      setCanClaimFirstAdmin(Boolean(adminStatus.canClaimFirstAdmin));
      if (!silent) {
        setDirty(false);
      }
    } catch (err) {
      setSaveFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load dashboard.',
      });
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [setUserDirect]);

  useEffect(() => {
    loadDashboard();
    api.getCustomDomainStatus().then(setCustomDomainStatus).catch(() => undefined);
    api.getNavigationConfig().then(result => setNavGroups(getNavGroups(result.groups))).catch(() => undefined);
  }, [loadDashboard]);

  const visibleTabs = useMemo(() => navGroups.flatMap(group => [...group.items, ...(group.dropdown?.items ?? [])]), [navGroups]);
  const filteredNavGroups = useMemo(() => navGroups.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      `${group.label} ${item.label}`.toLowerCase().includes(navSearch.trim().toLowerCase())
    ),
    dropdown: group.dropdown ? {
      ...group.dropdown,
      items: group.dropdown.items.filter((item) =>
        `${group.label} ${group.dropdown!.label} ${item.label}`.toLowerCase().includes(navSearch.trim().toLowerCase())
      ),
    } : undefined,
  })).filter((group) => (group.id !== 'administration' || user?.role === 'owner' || user?.id === '20e89cb3') && (group.items.length > 0 || Boolean(group.dropdown?.items.length))), [navGroups, navSearch, user?.id, user?.role]);

  const handleProfilePatch = (patch: Partial<ProfileConfig>) => {
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
    setSaveFeedback(null);
  };

  const handleUploadComplete = (patch: Partial<ProfileConfig>) => {
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
    setSaveFeedback({ type: 'ok', text: 'Uploaded and applied to your profile.' });
  };

  const handleSaveProfile = async () => {
    if (!profile) return;
    setSaving(true);
    setSaveFeedback(null);
    try {
      const res = await api.updateProfile(profile);
      setProfile(res.profile);
      setUserDirect(res.user);
      setDirty(false);
      setSaveFeedback({ type: 'ok', text: 'Profile saved & published.' });
    } catch (err) {
      setSaveFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save changes.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    onNavigate('/');
  };

  const currentTabMeta = visibleTabs.find((t) => t.id === activeTab) || visibleTabs[0];
  const CurrentTabIcon = NAV_ICON_MAP[currentTabMeta.icon] || LayoutDashboard;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080808] text-sm text-[#9EA6B5]">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#080808] px-6 text-center text-sm text-[#9EA6B5]">
        <p>Your session could not be restored. Please sign in again.</p>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="rounded-xl border border-white/10 bg-white/[0.06] px-4 py-2.5 font-medium text-white transition hover:bg-white/[0.1]"
        >
          Go to sign in
        </button>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#080808] px-6 text-center">
        <div className="max-w-md">
          <h1 className="text-base font-semibold text-white">Workspace couldn't load</h1>
          <p className="mt-2 text-sm leading-6 text-[#9EA6B5]">
            {saveFeedback?.text || 'We could not load your profile. Please try again.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadDashboard()}
          className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#080909] text-[#F8FAFC] lg:flex-row">
      {/* Mobile navigation controls */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-white/[0.06] bg-[#090B0A]/95 px-4 py-3 backdrop-blur lg:hidden">
        <button type="button" onClick={() => setMobileNavOpen(true)} aria-label="Open dashboard categories" className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.035] text-white">
          <Menu className="h-6 w-6" />
        </button>
        <span className="text-sm font-semibold tracking-tight text-white">vexra.wtf</span>
        <button type="button" onClick={() => { setNavSearchOpen((open) => !open); setMobileNavOpen(true); }} aria-label="Search dashboard sections" className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.035] text-white">
          <Search className="h-6 w-6" />
        </button>
      </div>

      {/* Mobile backdrop */}
      {mobileNavOpen && <button type="button" aria-label="Close dashboard menu" onClick={() => setMobileNavOpen(false)} className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden" />}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[min(84vw,320px)] min-w-0 shrink-0 flex-col overflow-y-auto border-r border-white/[0.06] bg-[#0B0C10] transition-transform duration-200 lg:sticky lg:top-0 lg:z-20 lg:h-screen lg:w-64 lg:translate-x-0 ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="font-display text-lg font-bold tracking-tight text-white cursor-pointer"
          >
            vexra.wtf
          </button>
          <div className="flex items-center gap-2">
            <span className="font-mono-tabular text-xs text-[#7D8596] truncate max-w-[120px]">@{user.username}</span>
            <button type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close categories" className="rounded-lg p-2 text-[#929BAD] hover:bg-white/[0.06] lg:hidden"><X className="h-5 w-5" /></button>
          </div>
        </div>

        {navSearchOpen && (
          <div className="px-3 pt-3">
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#08090D] px-3">
              <Search className="h-4 w-4 shrink-0 text-[#748096]" />
              <input autoFocus value={navSearch} onChange={(e) => setNavSearch(e.target.value)} placeholder="Search categories..." className="w-full bg-transparent py-3 text-sm text-white outline-none placeholder:text-[#667085]" />
              {navSearch && <button type="button" onClick={() => setNavSearch('')} className="text-xs text-[#929BAD]">Clear</button>}
            </div>
          </div>
        )}

        <nav
          aria-label="Dashboard navigation"
          className="flex w-full max-w-full flex-col items-stretch gap-4 overflow-visible p-3 lg:gap-5 lg:px-3 lg:py-5"
        >
          {filteredNavGroups.map((group) => {
            return (
              <section key={group.label} className="min-w-0">
                {(!group.dropdown || group.dropdown.label !== group.label) && (
                  <h2 className="px-3 pb-2 text-[10px] font-semibold tracking-[0.18em] text-[#788397]">{group.label}</h2>
                )}
                <div className="flex w-full flex-col items-stretch gap-1.5">
                  {group.items.map((tab) => {
                    const Icon = NAV_ICON_MAP[tab.icon] || LayoutDashboard;
                    const active = activeTab === tab.id;
                    return (
                      <button key={`${group.label}-${tab.id}-${tab.label}`} type="button" data-tab-id={tab.id}
                        onClick={() => { if (tab.id === 'admin-panel') { setMobileNavOpen(false); onNavigate('/admin'); return; } setActiveTab(tab.id as TabId); setMobileNavOpen(false); setNavSearchOpen(false); setNavSearch(''); }}
                        aria-current={active ? 'page' : undefined}
                        className={`group flex w-full items-center gap-2.5 rounded-xl border px-3 py-3 text-xs font-medium whitespace-nowrap transition-all cursor-pointer lg:gap-3 ${active ? 'border-emerald-400/25 bg-emerald-400/[0.10] text-emerald-200' : 'border-transparent text-[#929BAD] hover:border-white/[0.06] hover:bg-white/[0.045] hover:text-white'}`}>
                        <Icon className={`h-4 w-4 shrink-0 transition-colors ${active ? 'text-emerald-300' : 'text-[#687386] group-hover:text-[#B7C2D3]'}`} />
                        <span>{tab.label}</span>
                        {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-300" />}
                      </button>
                    );
                  })}
                  {group.dropdown && (
                    <div className="mt-1 rounded-xl border border-white/[0.06] bg-white/[0.025] p-1.5">
                      <button type="button" onClick={() => setOpenNavGroups((open) => ({ ...open, [group.label]: !(open[group.label] ?? group.label === 'Customize') }))}
                        aria-expanded={openNavGroups[group.label] ?? group.label === 'Customize'}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-3 text-left text-xs font-semibold text-white transition hover:bg-white/[0.05]">
                        <span>{group.dropdown.label}</span>
                        <ChevronDown className={`h-4 w-4 text-[#8993A5] transition-transform ${(openNavGroups[group.label] ?? group.label === 'Customize') ? 'rotate-180' : ''}`} />
                      </button>
                      {((openNavGroups[group.label] ?? group.label === 'Customize') || navSearch.trim()) && group.dropdown.items.map((tab) => {
                        const Icon = NAV_ICON_MAP[tab.icon] || LayoutDashboard;
                        const active = activeTab === tab.id;
                        return (
                          <button key={`${group.label}-${tab.id}`} type="button" data-tab-id={tab.id}
                            onClick={() => { if (tab.id === 'admin-panel') { setMobileNavOpen(false); onNavigate('/admin'); return; } setActiveTab(tab.id as TabId); setMobileNavOpen(false); setNavSearchOpen(false); setNavSearch(''); setOpenNavGroups((open) => ({ ...open, [group.label]: true })); }}
                            aria-current={active ? 'page' : undefined}
                            className={`group flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${active ? 'bg-emerald-400/[0.10] text-emerald-200' : 'text-[#929BAD] hover:bg-white/[0.045] hover:text-white'}`}>
                            <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-300' : 'text-[#687386] group-hover:text-[#B7C2D3]'}`} />
                            <span>{tab.label}</span>
                            {tab.id === 'clans' && <span className="ml-auto rounded-full border border-emerald-400/25 bg-emerald-400/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-300">NEW</span>}
                            {active && tab.id !== 'clans' && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-300" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </nav>

        <div className="hidden lg:block mt-auto border-t border-white/[0.06] p-4">
          {hasPremium && (
            <button
              type="button"
              onClick={() => { setActiveTab('badges'); setBadgesView('catalog'); }}
              className="mb-3 flex w-full items-center gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.10] px-3 py-3 text-left transition hover:border-emerald-300/40 hover:bg-emerald-500/[0.16]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300"><Gift className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-emerald-100">Gift Premium</span><span className="mt-0.5 block text-[10px] text-emerald-200/60">Share Premium with a friend</span></span>
            </button>
          )}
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
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] bg-[#080909]/90 px-6 py-3.5 backdrop-blur-md">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[#7D8596]">Dashboard</span>
            <span className="text-[#4B5262]">/</span>
            <span className="font-medium text-white">{currentTabMeta.label}</span>
            {dirty && <span className="ml-2 text-xs text-amber-400">· Unsaved edits</span>}
          </div>
          <button type="button" onClick={handleDiscordConnect} disabled={discordConnecting || discordConnection.connected} className="inline-flex items-center gap-2 rounded-xl border border-[#5865F2]/40 bg-[#5865F2]/15 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5865F2]/25 disabled:cursor-default disabled:opacity-80">
            <DashboardDiscordIcon /> {discordConnection.connected ? `Connected: ${discordConnection.username}` : discordConnecting ? 'Connecting…' : 'Connect with Discord'}
          </button>
        </header>

        {/* Workspace Body */}
        <main className={`flex-1 p-6 ${dirty ? 'pb-32' : ''}`}>
          <div className="mx-auto max-w-[1440px]">
            <SiteNoticesBar mode="dashboard" onNavigate={onNavigate} />
          </div>
          <div
            className={`mx-auto w-full max-w-[1600px] ${
              currentTabMeta.preview ? 'grid grid-cols-1 gap-6 xl:grid-cols-12' : ''
            }`}
          >
            <div className={currentTabMeta.preview ? 'min-w-0 xl:col-span-7' : 'min-w-0 w-full'}>
              {activeTab !== 'overview' && (
                <div className="dashboard-category-heading mb-6">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-300/20 bg-emerald-400/[0.09] text-emerald-200 shadow-[0_8px_28px_rgba(16,185,129,0.08)]">
                      <CurrentTabIcon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300/80">VEXRA WORKSPACE</p>
                      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">{currentTabMeta.label}</h1>
                    </div>
                  </div>
                  <p className="mt-3 max-w-2xl text-sm leading-6 text-[#929DAB]">
                    {activeTab === 'analytics' && 'Understand your profile traffic, engagement and audience activity.'}
                    {activeTab === 'badges' && 'Explore your badges, account perks and available rewards.'}
                    {activeTab === 'templates' && 'Choose a ready-made style and apply it to your public profile.'}
                    {activeTab === 'editor' && 'Edit your public identity and manage the details visitors see.'}
                    {activeTab === 'backgrounds' && 'Choose or upload a background that gives your profile its atmosphere.'}
                    {activeTab === 'effects' && 'Customize visual effects, typography and cursor details.'}
                    {activeTab === 'music' && 'Add audio and artwork to make your profile feel more personal.'}
                    {activeTab === 'links' && 'Organize your social destinations and custom profile buttons.'}
                    {activeTab === 'settings' && 'Manage account security, verification and your session.'}
                    {activeTab === 'christmas-tree' && 'Decorate the shared VEXRA Christmas tree, earn daily tokens and unlock the Christmas Spirit badge.'}
                  </p>
                </div>
              )}
              <div className={activeTab === 'overview' ? '' : 'dashboard-category-surface'}>
              {activeTab === 'custom-domains' && (
                <section className="mx-auto max-w-3xl space-y-5">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-white">Custom Domains</h2>
                    <p className="mt-1 text-sm leading-6 text-[#9EA6B5]">Get a personal domain for your VEXRA profile. Pricing and payment are handled by the team through a Discord ticket.</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#0F1116] p-5 sm:p-6">
                    {!customDomainStatus?.request && (
                      <>
                        <p className="text-sm text-white">Request a custom domain</p>
                        <p className="mt-2 text-xs leading-5 text-[#9EA6B5]">Submit your request, join our Discord server, and open a ticket. The team will provide the price and payment instructions. Access is enabled only after payment is manually confirmed.</p>
                        <button type="button" disabled={customDomainBusy} onClick={() => void handleCustomDomainRequest()} className="mt-5 rounded-xl bg-[#5865F2] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{customDomainBusy ? 'Opening request...' : 'Request Custom Domain'}</button>
                      </>
                    )}
                    {customDomainStatus?.request?.status === 'pending' && (
                      <div><p className="font-medium text-amber-300">Request pending</p><p className="mt-2 text-sm text-[#9EA6B5]">Open a ticket in Discord to receive payment instructions. Your access will not be enabled until the team confirms payment.</p><a href="https://discord.gg/vexrawtf" target="_blank" rel="noreferrer" className="mt-4 inline-flex rounded-xl bg-[#5865F2] px-4 py-3 text-sm font-semibold text-white">Open VEXRA Discord</a></div>
                    )}
                    {customDomainStatus?.request?.status === 'rejected' && (
                      <div><p className="font-medium text-rose-300">Request not approved</p><p className="mt-2 text-sm text-[#9EA6B5]">You can submit a new request or contact the team on Discord.</p><button type="button" onClick={() => void handleCustomDomainRequest()} className="mt-4 rounded-xl bg-[#5865F2] px-4 py-3 text-sm font-semibold text-white">Request Again</button></div>
                    )}
                    {customDomainStatus?.canCreate && (
                      <div><p className="font-medium text-emerald-300">Custom domain access approved</p><p className="mt-2 text-sm text-[#9EA6B5]">Your payment has been approved. Contact the VEXRA team in your ticket to complete domain setup.</p><a href="https://discord.gg/vexrawtf" target="_blank" rel="noreferrer" className="mt-4 inline-flex rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white">Create Custom Domain</a></div>
                    )}
                    {customDomainStatus?.assignedUrl && (
                      <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4">
                        <p className="text-sm font-medium text-emerald-300">Custom URL assigned</p>
                        <a href={customDomainStatus.assignedUrl} target="_blank" rel="noreferrer" className="mt-2 block break-all text-sm text-white underline">{customDomainStatus.assignedUrl}</a>
                        <p className="mt-2 text-xs text-[#9EA6B5]">The URL opens only after its domain is configured to point to VEXRA.</p>
                      </div>
                    )}
                  </div>
                </section>
              )}
              {activeTab === 'templates' && <TemplatesPanel onApply={handleProfilePatch} />}
              {activeTab === 'christmas-tree' && <ChristmasTreePanel />}
              {activeTab === 'lucky-wheel' && <LuckyWheelPanel />}
              {activeTab === 'rewards' && <RewardsPanel />}
              {activeTab === 'shop' && <ShopPanel section="shop" />}
              {activeTab === 'clans' && <ClansPanel />}
              {activeTab === 'friends' && <FriendsPanel />}
              {activeTab === 'overview' && (
                <OverviewPanel
                  user={user}
                  profile={profile}
                  socialLinks={socialLinks}
                  customButtons={customButtons}
                  onNavigateTab={(id) => setActiveTab(id as TabId)}
                  onOpenPublicProfile={() => onNavigate(`/${profile.username}`)}
                  hasPremium={hasPremium}
                />
              )}
              {activeTab === 'editor' && (
                <ProfileEditorPanel
                  profile={profile}
                  onChange={handleProfilePatch}
                  onUploadComplete={handleUploadComplete}
                />
              )}
              {activeTab === 'look' && <div className="space-y-8"><AppearancePanel profile={profile} onChange={handleProfilePatch} hasPremium={hasPremium} /><CardsPanel profile={profile} onChange={handleProfilePatch} hasPremium={hasPremium} /></div>}
              {activeTab === 'music' && (
                <MusicPanel
                  profile={profile}
                  onChange={handleProfilePatch}
                  onUploadComplete={handleUploadComplete}
                />
              )}
              {activeTab === 'backgrounds' && (
                <BackgroundsPanel
                  profile={profile}
                  onChange={handleProfilePatch}
                  onUploadComplete={handleUploadComplete}
                />
              )}
              {activeTab === 'effects' && <div className="space-y-6"><CursorsPanel profile={profile} onChange={handleProfilePatch} onUploadComplete={handleUploadComplete} /><FontsPanel profile={profile} onChange={handleProfilePatch} /></div>}
              {activeTab === 'widgets' && <WidgetsPanel profile={profile} onChange={handleProfilePatch} />}
              {activeTab === 'links' && (
                <SocialLinksPanel
                  socialLinks={socialLinks}
                  customButtons={customButtons}
                  onSocialLinksChange={setSocialLinks}
                  onCustomButtonsChange={setCustomButtons}
                />
              )}
              {activeTab === 'analytics' && <AnalyticsPanel />}
              {activeTab === 'badges' && (
                <div className="space-y-6">
                  {user.isAdmin && (
                    <div className="inline-flex rounded-xl border border-white/10 bg-[#0F1116] p-1">
                      <button
                        type="button"
                        onClick={() => setBadgesView('catalog')}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          badgesView === 'catalog'
                            ? 'bg-emerald-600 text-white'
                            : 'text-[#9EA6B5] hover:text-white'
                        }`}
                      >
                        Available Badges
                      </button>
                      <button
                        type="button"
                        onClick={() => setBadgesView('admin')}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          badgesView === 'admin'
                            ? 'bg-emerald-600 text-white'
                            : 'text-[#9EA6B5] hover:text-white'
                        }`}
                      >
                        Admin Management
                      </button>
                    </div>
                  )}
                  {user.isAdmin && badgesView === 'admin' ? (
                    <AdminBadgesPanel onBadgesChanged={() => loadDashboard(true)} />
                  ) : (
                    <BadgesCatalogPanel onBadgesChanged={() => loadDashboard(true)} />
                  )}
                </div>
              )}
              {activeTab === 'settings' && (
                <SettingsPanel
                  user={user}
                  canClaimFirstAdmin={canClaimFirstAdmin}
                  onAdminClaimed={(claimedUser) => {
                    setUserDirect(claimedUser);
                    setCanClaimFirstAdmin(false);
                    setActiveTab('badges');
                    setBadgesView('admin');
                  }}
                  onLogout={handleLogout}
                />
              )}
              </div>
            </div>

            {/* Live Preview Pane */}
            {currentTabMeta.preview && (
              <div className="xl:col-span-5">
                <div className="sticky top-20 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#D8C6E2]">Live Preview · vexra.wtf/{profile.username}</span>
                  </div>

                  <div className="mx-auto w-full overflow-hidden rounded-[2rem] border border-fuchsia-200/15 bg-[#08060B] shadow-[0_24px_90px_rgba(0,0,0,.45),0_0_45px_rgba(216,121,245,.08)]">
                    <ProfileRenderer
                      profile={profile}
                      socialLinks={socialLinks}
                      customButtons={customButtons}
                      badges={badges}
                      isPreview
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
        {showLuckyWheelPopup && activeTab === 'overview' && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label="VEXRA Lucky Wheel"
            onClick={() => setShowLuckyWheelPopup(false)}
          >
            <div
              className="relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-violet-300/20 bg-[#090B12] p-3 shadow-[0_25px_100px_rgba(0,0,0,.75),0_0_70px_rgba(139,92,246,.16)] sm:p-6"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Close Lucky Wheel"
                onClick={() => setShowLuckyWheelPopup(false)}
                className="sticky top-0 z-20 ml-auto flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-[#171923] text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
              <LuckyWheelPanel />
              <p className="mt-4 text-center text-xs text-slate-500">You can open Lucky Wheel anytime from Community.</p>
            </div>
          </div>
        )}
        {dirty && (
          <div className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-[#0B0C10]/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:px-6">
            <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-white">Unsaved changes</p>
                {saveFeedback && (
                  <p className={`mt-0.5 truncate text-[11px] ${saveFeedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {saveFeedback.text}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveProfile}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-[0_6px_24px_rgba(16,185,129,0.22)] transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save & Publish'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
function DashboardDiscordIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current"><path d="M19.7 5.3A18.2 18.2 0 0 0 15.2 4l-.6 1.2a16.7 16.7 0 0 0-5.2 0L8.8 4a18.2 18.2 0 0 0-4.5 1.3C1.5 9.5.7 13.6 1.1 17.7a18.3 18.3 0 0 0 5.5 2.8l1.2-2a11.8 11.8 0 0 1-1.9-.9l.5-.4a13 13 0 0 0 11.2 0l.5.4a11.8 11.8 0 0 1-1.9.9l1.2 2a18.3 18.3 0 0 0 5.5-2.8c.5-4.8-.8-8.8-3.2-12.4ZM8.7 14.8c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg>;
}
