import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  ExternalLink,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutTemplate,
  Link2,
  LogOut,
  Monitor,
  MousePointer,
  Music,
  Palette,
  Save,
  Settings,
  Shield,
  Smartphone,
  Type,
  UserCog,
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

interface Props {
  onNavigate: (path: string) => void;
}

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard, preview: false },
      { id: 'analytics', label: 'Analytics', icon: BarChart3, preview: false },
      { id: 'badges', label: 'Badges', icon: Award, preview: false },
    ],
  },
  {
    label: 'Discover',
    items: [
      { id: 'templates', label: 'Templates', icon: LayoutTemplate, preview: false },
    ],
  },
  {
    label: 'Profile',
    items: [
      { id: 'editor', label: 'Profile Editor', icon: UserCog, preview: true },
      { id: 'appearance', label: 'Appearance', icon: Palette, preview: true },
      { id: 'backgrounds', label: 'Backgrounds', icon: ImageIcon, preview: true },
      { id: 'fonts', label: 'Fonts', icon: Type, preview: true },
      { id: 'cursors', label: 'Cursors', icon: MousePointer, preview: true },
      { id: 'music', label: 'Music', icon: Music, preview: true },
    ],
  },
  {
    label: 'Connections',
    items: [
      { id: 'links', label: 'Social Links', icon: Link2, preview: true },
    ],
  },
  {
    label: 'Account',
    items: [
      { id: 'settings', label: 'Settings', icon: Settings, preview: false },
    ],
  },
] as const;

const TABS = NAV_GROUPS.flatMap((group) => group.items);
type TabId = (typeof TABS)[number]['id'];

export function DashboardPage({ onNavigate }: Props) {
  const { user, logout, setUserDirect } = useAuth();
  const [activeTab, setActiveTab] = useState<TabId>(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab');
    if (requestedTab && TABS.some((t) => t.id === requestedTab)) {
      return requestedTab as TabId;
    }
    if (params.has('checkout')) {
      return 'badges';
    }
    return 'overview';
  });
  const [badgesView, setBadgesView] = useState<'catalog' | 'admin'>('catalog');
  const [profile, setProfile] = useState<ProfileConfig | null>(null);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [customButtons, setCustomButtons] = useState<CustomButton[]>([]);
  const [badges, setBadges] = useState<AwardedBadge[]>([]);
  const [canClaimFirstAdmin, setCanClaimFirstAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const [bundle, adminStatus] = await Promise.all([
        api.getDashboard(),
        api.getAdminStatus().catch(() => ({ isAdmin: false, role: 'user' as const, canClaimFirstAdmin: false })),
      ]);
      setProfile(bundle.profile);
      setSocialLinks(bundle.socialLinks);
      setCustomButtons(bundle.customButtons);
      setBadges(bundle.badges || []);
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
  }, [loadDashboard]);

  const visibleTabs = useMemo(() => [...TABS], []);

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

  if (loading || !profile || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080808] text-sm text-[#9EA6B5]">
        Loading workspace...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#080808] text-[#F8FAFC] lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full min-w-0 shrink-0 border-b border-white/[0.06] bg-[#0B0C10] lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="font-display text-lg font-bold tracking-tight text-white cursor-pointer"
          >
            vexra.wtf
          </button>
          <span className="font-mono-tabular text-xs text-[#7D8596] truncate max-w-[120px]">
            @{user.username}
          </span>
        </div>

        <nav
          aria-label="Dashboard navigation"
          className="flex w-full max-w-full items-start gap-4 overflow-x-auto p-3 lg:flex-col lg:items-stretch lg:gap-5 lg:overflow-visible lg:px-3 lg:py-5"
        >
          {NAV_GROUPS.map((group) => (
            <section key={group.label} className="min-w-max lg:min-w-0">
              <h2 className="hidden px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#626D80] lg:block">
                {group.label}
              </h2>
              <div className="flex items-center gap-1 lg:flex-col lg:items-stretch">
                {group.items.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-tab-id={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`group flex shrink-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-all cursor-pointer lg:w-full ${
                        active
                          ? 'border-[#168BFF]/30 bg-[#168BFF]/[0.12] text-white shadow-[inset_0_0_18px_rgba(22,139,255,0.06)]'
                          : 'border-transparent text-[#929BAD] hover:border-white/[0.06] hover:bg-white/[0.045] hover:text-white'
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 transition-colors ${
                        active ? 'text-[#65B0FF]' : 'text-[#687386] group-hover:text-[#B7C2D3]'
                      }`} />
                      <span>{tab.label}</span>
                      {active && <span className="ml-auto hidden h-1.5 w-1.5 rounded-full bg-[#65B0FF] lg:block" />}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          {(user.role === 'owner' || user.role === 'admin' || user.isAdmin) && (
            <section className="min-w-max border-t border-white/[0.06] pt-3 lg:mt-1 lg:w-full">
              <h2 className="hidden px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#626D80] lg:block">
                Administration
              </h2>
              <button
                type="button"
                data-nav-admin="true"
                onClick={() => onNavigate('/admin')}
                className="flex shrink-0 items-center gap-3 rounded-xl border border-[#168BFF]/20 bg-[#168BFF]/[0.07] px-3 py-2.5 text-xs font-medium text-[#C9DFFF] whitespace-nowrap transition-colors hover:bg-[#168BFF]/[0.14] hover:text-white cursor-pointer lg:w-full"
              >
                <Shield className="h-4 w-4 shrink-0 text-[#65B0FF]" />
                <span>Admin Panel</span>
              </button>
            </section>
          )}
        </nav>

        <div className="hidden lg:block mt-auto border-t border-white/[0.06] p-4">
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
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] bg-[#080808]/90 px-6 py-3.5 backdrop-blur-md">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[#7D8596]">Dashboard</span>
            <span className="text-[#4B5262]">/</span>
            <span className="font-medium text-white">{currentTabMeta.label}</span>
            {dirty && <span className="ml-2 text-xs text-amber-400">· Unsaved edits</span>}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {saveFeedback && (
              <span
                className={`text-xs ${
                  saveFeedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {saveFeedback.text}
              </span>
            )}
            <button
              type="button"
              onClick={() => onNavigate(`/${profile.username}`)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-white/[0.08] whitespace-nowrap cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View Public Page
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveProfile}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save & Publish'}
            </button>
          </div>
        </header>

        {/* Workspace Body */}
        <main className="flex-1 p-6">
          <div className="mx-auto max-w-[1360px]">
            <SiteNoticesBar mode="dashboard" onNavigate={onNavigate} />
          </div>
          <div
            className={`mx-auto max-w-[1360px] ${
              currentTabMeta.preview ? 'grid grid-cols-1 gap-6 xl:grid-cols-12' : ''
            }`}
          >
            <div className={currentTabMeta.preview ? 'xl:col-span-7' : 'max-w-5xl'}>
              {activeTab === 'templates' && <TemplatesPanel onApply={handleProfilePatch} />}
              {activeTab === 'overview' && (
                <OverviewPanel
                  user={user}
                  profile={profile}
                  socialLinks={socialLinks}
                  customButtons={customButtons}
                  onNavigateTab={(id) => setActiveTab(id as TabId)}
                  onOpenPublicProfile={() => onNavigate(`/${profile.username}`)}
                />
              )}
              {activeTab === 'editor' && (
                <ProfileEditorPanel
                  profile={profile}
                  onChange={handleProfilePatch}
                  onUploadComplete={handleUploadComplete}
                />
              )}
              {activeTab === 'appearance' && (
                <AppearancePanel profile={profile} onChange={handleProfilePatch} />
              )}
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
              {activeTab === 'cursors' && (
                <CursorsPanel
                  profile={profile}
                  onChange={handleProfilePatch}
                  onUploadComplete={handleUploadComplete}
                />
              )}
              {activeTab === 'fonts' && (
                <FontsPanel profile={profile} onChange={handleProfilePatch} />
              )}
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
                            ? 'bg-[#168BFF] text-white'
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
                            ? 'bg-[#168BFF] text-white'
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

            {/* Live Preview Pane */}
            {currentTabMeta.preview && (
              <div className="xl:col-span-5">
                <div className="sticky top-20 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#C4C9D4]">
                      Live Preview · vexra.wtf/{profile.username}
                    </span>
                    <div className="inline-flex rounded-lg border border-white/10 bg-[#0F1116] p-1">
                      <button
                        type="button"
                        onClick={() => setPreviewDevice('desktop')}
                        aria-label="Desktop preview"
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          previewDevice === 'desktop' ? 'bg-[#168BFF] text-white' : 'text-[#9EA6B5] hover:text-white'
                        }`}
                      >
                        <Monitor className="h-3.5 w-3.5" />
                        Desktop
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewDevice('mobile')}
                        aria-label="Mobile preview"
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          previewDevice === 'mobile' ? 'bg-[#168BFF] text-white' : 'text-[#9EA6B5] hover:text-white'
                        }`}
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        Mobile
                      </button>
                    </div>
                  </div>

                  <div
                    className={`mx-auto overflow-hidden rounded-2xl border border-white/12 bg-[#080808] transition-all ${
                      previewDevice === 'mobile' ? 'max-w-[390px]' : 'w-full'
                    }`}
                  >
                    <ProfileRenderer
                      profile={profile}
                      socialLinks={socialLinks}
                      customButtons={customButtons}
                      badges={badges}
                      isPreview
                      mobileFrame={previewDevice === 'mobile'}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
