import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, Copy, Eye, Hash, Crown, UserRound, Globe2, RefreshCw } from 'lucide-react';
import { AuthUser, CustomButton, ProfileConfig, SocialLink } from '../../types/vexra';
import { AnalyticsResponse } from '../../types';
import { api } from '../../lib/api';

interface Props {
  user: AuthUser;
  profile: ProfileConfig;
  socialLinks: SocialLink[];
  customButtons: CustomButton[];
  onNavigateTab: (tab: string) => void;
  onOpenPublicProfile: () => void;
  hasPremium: boolean;
}

type Range = '7d' | '14d' | '30d';

export function OverviewPanel({ user, profile, socialLinks, customButtons, onNavigateTab, onOpenPublicProfile, hasPremium }: Props) {
  const [copied, setCopied] = useState(false);
  const [range, setRange] = useState<Range>('7d');
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState('');
  const profilePath = `${window.location.origin}/${user.username}`;
  const totalClicks = socialLinks.reduce((sum, item) => sum + item.clicksCount, 0) + customButtons.reduce((sum, item) => sum + item.clicksCount, 0);
  const activeLinks = socialLinks.filter((item) => item.enabled).length + customButtons.filter((item) => item.enabled).length;
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(profilePath); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); }
  };

  useEffect(() => {
    let cancelled = false;
    setAnalyticsLoading(true);
    setAnalyticsError('');
    api.getAnalytics(range).then((data) => {
      if (!cancelled) setAnalytics(data);
    }).catch((err) => {
      if (!cancelled) setAnalyticsError(err instanceof Error ? err.message : 'Unable to load visitor analytics.');
    }).finally(() => {
      if (!cancelled) setAnalyticsLoading(false);
    });
    return () => { cancelled = true; };
  }, [range]);

  const series = analytics?.series ?? [];
  const maxViews = Math.max(1, ...series.map((point) => point.views));
  const chartPoints = useMemo(() => series.map((point, index) => {
    const x = series.length <= 1 ? 50 : (index / (series.length - 1)) * 100;
    const y = 92 - (point.views / maxViews) * 78;
    return { x, y };
  }), [series, maxViews]);
  const chartLine = chartPoints.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const chartArea = chartLine ? `${chartLine} L 100 100 L 0 100 Z` : '';
  const statCards = [
    { label: 'USERNAME', value: `@${user.username}`, icon: UserRound, accent: 'neutral' },
    { label: 'ACCOUNT TYPE', value: hasPremium ? 'Premium' : 'Free', icon: Crown, accent: 'premium' },
    { label: 'ID UTILIZATOR', value: user.accountNumber ? `#${user.accountNumber.toLocaleString()}` : '—', icon: Hash, accent: 'neutral' },
    { label: 'TOTAL VIZUALIZĂRI', value: profile.viewsCount.toLocaleString(), icon: Eye, accent: 'neutral' },
  ];

  return (
    <div className="space-y-7 pb-5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-violet-300">VEXRA ACCOUNT</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">Overview</h1>
        </div>
        <button type="button" onClick={onOpenPublicProfile} className="inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/10 px-4 py-2.5 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/20">
          <Globe2 className="h-4 w-4" /> View profile <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {statCards.map((item) => {
          const Icon = item.icon;
          return (
            <section key={item.label} className={`relative min-h-[168px] overflow-hidden rounded-[2rem] border bg-gradient-to-br from-[#17191d] via-[#111116] to-[#100d18] px-6 py-7 shadow-[0_16px_45px_rgba(0,0,0,.24)] sm:px-8 sm:py-8 ${item.accent === 'premium' ? 'border-violet-500/60 shadow-[0_0_30px_rgba(124,58,237,.12)]' : 'border-white/[0.12]'}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold tracking-wide text-white/35 sm:text-base">{item.label}</p>
                  {item.accent === 'premium' ? (
                    <span className="mt-8 inline-flex items-center gap-2 rounded-full border border-amber-300/20 bg-amber-400/10 px-4 py-2 text-lg font-bold text-amber-300">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-400/15"><Crown className="h-4 w-4 fill-current" /></span>{item.value}
                    </span>
                  ) : (
                    <p className="mt-8 truncate text-3xl font-bold tracking-tight text-white sm:text-4xl">{item.value}</p>
                  )}
                </div>
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/[0.055] text-white/30"><Icon className="h-7 w-7" /></span>
              </div>
            </section>
          );
        })}
      </div>

      <section className="rounded-[2rem] border border-violet-300/10 bg-gradient-to-br from-[#17151d] via-[#111116] to-[#0d0d12] p-5 shadow-[0_16px_45px_rgba(0,0,0,.22)] sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white sm:text-2xl">Vizitatori profil</h2>
            <p className="mt-1 text-xs text-white/40">Vizualizările reale ale profilului tău.</p>
          </div>
          <button type="button" onClick={() => onNavigateTab('analytics')} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white/65 hover:border-violet-300/30 hover:text-white">Analytics <ArrowUpRight className="h-3.5 w-3.5" /></button>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.045] px-4 py-3">
            <Eye className="h-5 w-5 text-white/35" />
            <span className="text-sm text-white/55">Total vizualizări</span>
            <strong className="text-lg text-white">{analyticsLoading ? '—' : (analytics?.summary.periodViews ?? 0).toLocaleString()}</strong>
          </div>
          <div className="inline-flex rounded-full border border-white/10 bg-white/[0.045] p-1">
            {(['7d', '14d', '30d'] as const).map((value) => (
              <button key={value} type="button" onClick={() => setRange(value)} className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${range === value ? 'bg-violet-600 text-white shadow-[0_4px_18px_rgba(124,58,237,.35)]' : 'text-white/35 hover:text-white'}`}>{value}</button>
            ))}
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-white/[0.06] bg-black/20 p-3 sm:p-5">
          {analyticsError ? (
            <div className="flex min-h-40 items-center justify-center text-sm text-rose-300">{analyticsError}</div>
          ) : analyticsLoading ? (
            <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-white/40"><RefreshCw className="h-4 w-4 animate-spin" /> Se încarcă statisticile…</div>
          ) : series.length ? (
            <>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-44 w-full overflow-visible sm:h-56" role="img" aria-label="Graficul vizualizărilor profilului">
                <defs><linearGradient id="overviewViewsFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#8B5CF6" stopOpacity=".38"/><stop offset="100%" stopColor="#8B5CF6" stopOpacity="0"/></linearGradient></defs>
                {[25, 50, 75].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="rgba(255,255,255,.09)" strokeDasharray="1.5 2"/>)}
                {chartArea && <path d={chartArea} fill="url(#overviewViewsFill)"/>}
                {chartLine && <path d={chartLine} fill="none" stroke="#9B6BFF" strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>}
                {chartPoints.length > 0 && <circle cx={chartPoints[chartPoints.length - 1].x} cy={chartPoints[chartPoints.length - 1].y} r="1.8" fill="#C4A7FF" vectorEffect="non-scaling-stroke"/>}
              </svg>
              <div className="mt-3 flex justify-between text-[10px] text-white/30"><span>{series[0]?.date}</span><span>{series[Math.floor(series.length / 2)]?.date}</span><span>{series[series.length - 1]?.date}</span></div>
            </>
          ) : <div className="flex min-h-40 items-center justify-center text-sm text-white/35">Nu există vizualizări în această perioadă.</div>}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-white/40">
          <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-violet-400"/> Vizualizări profil</span>
          <span>{analytics?.summary.periodClicks?.toLocaleString() ?? 0} click-uri pe linkuri</span>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#111116] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/35">LINK PROFIL</p><p className="mt-2 truncate font-mono text-sm text-white/75">vexra.wtf/{user.username} <span className="text-white/35">· {profile.isPublished ? 'Published' : 'Draft'}</span></p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={copyLink} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs font-semibold text-white/70 hover:border-violet-300/30">{copied ? <Check className="h-4 w-4 text-emerald-300"/> : <Copy className="h-4 w-4"/>}{copied ? 'Copied' : 'Copy link'}</button>
          <button type="button" onClick={() => onNavigateTab('analytics')} className="rounded-xl bg-violet-600 px-4 py-3 text-xs font-semibold text-white hover:bg-violet-500">Open analytics</button>
        </div>
      </section>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => onNavigateTab('editor')} className="rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-left text-sm font-semibold text-white hover:border-violet-300/30">Edit profile <span className="mt-1 block text-xs font-normal text-white/40">Update your public details</span></button>
        <button type="button" onClick={() => onNavigateTab('look')} className="rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-left text-sm font-semibold text-white hover:border-violet-300/30">Personalize <span className="mt-1 block text-xs font-normal text-white/40">Colors, effects and style</span></button>
      </div>
    </div>
  );
}
