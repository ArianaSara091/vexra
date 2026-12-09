import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Copy, Eye, Link2, MousePointerClick, Palette, Settings, UserRound, AtSign, ExternalLink, Sparkles, ShieldCheck } from 'lucide-react';
import { AuthUser, CustomButton, ProfileConfig, SocialLink } from '../../types/vexra';

interface Props {
  user: AuthUser;
  profile: ProfileConfig;
  socialLinks: SocialLink[];
  customButtons: CustomButton[];
  onNavigateTab: (tab: string) => void;
  onOpenPublicProfile: () => void;
  hasPremium: boolean;
}

export function OverviewPanel({ user, profile, socialLinks, customButtons, onNavigateTab, onOpenPublicProfile, hasPremium }: Props) {
  const [copied, setCopied] = useState(false);
  const profilePath = `${window.location.origin}/${user.username}`;
  const totalClicks = socialLinks.reduce((sum, item) => sum + item.clicksCount, 0) + customButtons.reduce((sum, item) => sum + item.clicksCount, 0);
  const activeLinks = socialLinks.filter((item) => item.enabled).length + customButtons.filter((item) => item.enabled).length;
  const ctr = profile.viewsCount > 0 ? ((totalClicks / profile.viewsCount) * 100).toFixed(1) : '0.0';
  const completion = useMemo(() => {
    const checks = [Boolean(profile.displayName?.trim()), Boolean(profile.bio?.trim()), Boolean(profile.avatarUrl), activeLinks > 0, Boolean(profile.musicUrl), Boolean(profile.backgroundUrl || profile.backgroundType === 'none')];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [profile, activeLinks]);
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(profilePath); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); }
  };
  const stats = [
    { label: 'User ID', value: user.id.slice(0, 8), icon: AtSign, note: 'Vexra account' },
    { label: 'Total views', value: profile.viewsCount.toLocaleString(), icon: Eye, note: 'Profile visits' },
    { label: 'Username', value: user.username, icon: UserRound, note: 'Your public handle' },
    { label: 'Plan', value: hasPremium ? 'Premium' : 'Free', icon: Sparkles, note: hasPremium ? 'Premium plan active' : 'Free plan active' },
  ];
  const actions = [
    { id: 'editor', title: 'Username', subtitle: `@${user.username}`, icon: AtSign },
    { id: 'editor', title: 'Display Name', subtitle: profile.displayName || 'Set your display name', icon: UserRound },
    { id: 'appearance', title: 'Appearance', subtitle: 'Colors & effects', icon: Palette },
    { id: 'links', title: 'Links', subtitle: `${activeLinks} active`, icon: Link2 },
    { id: 'settings', title: 'Settings', subtitle: 'Account & security', icon: Settings },
    { id: 'badges', title: 'Badges', subtitle: 'Your earned badges', icon: ShieldCheck },
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-400">Workspace</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">Account Overview</h1><p className="mt-1 text-xs text-[#8D9692]">Overview of your Vexra account and profile performance.</p></div>
        <button type="button" onClick={onOpenPublicProfile} className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"><ExternalLink className="h-3.5 w-3.5" />View Profile</button>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((item) => { const Icon=item.icon; return <div key={item.label} className="rounded-2xl border border-white/[0.07] bg-[#101211] p-4 shadow-[0_8px_24px_rgba(0,0,0,.12)]"><div className="flex items-center justify-between gap-2"><span className="text-[10px] font-medium uppercase tracking-[0.13em] text-[#828D87]">{item.label}</span><span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.045] text-emerald-300"><Icon className="h-4 w-4" /></span></div><p className="mt-2 truncate text-lg font-semibold text-white">{item.value}</p><p className="mt-0.5 text-[10px] text-[#78817B]">{item.note}</p></div>; })}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.07] bg-[#101211] p-5">
          <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-semibold text-white">Profile Complete</h2><p className="mt-1 text-[11px] text-[#87918B]">Everything important is set up. Your page is ready to share.</p></div><span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-medium text-emerald-300"><Check className="mr-1 inline h-3 w-3" />{completion === 100 ? 'Completed' : 'In progress'}</span></div>
          <div className="mt-5 flex items-center gap-3 rounded-xl border border-white/[0.06] bg-[#151917] p-3.5"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300"><Check className="h-4 w-4" /></span><div><p className="text-xs font-semibold text-white">{completion === 100 ? 'Your page is live and fully set up.' : 'Your page is taking shape.'}</p><p className="mt-1 text-[10px] text-[#89938D]">{completion === 100 ? 'Everything important is done and ready to share.' : 'Complete a few more details to finish your page.'}</p></div></div>
          <div className="mt-4 flex items-center gap-3"><span className="text-xs font-semibold text-emerald-300">{completion}%</span><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-emerald-400 transition-all" style={{width:`${completion}%`}} /></div><span className="text-emerald-300"><ShieldCheck className="h-4 w-4" /></span></div>
          <div className="mt-4 grid grid-cols-2 gap-2"><button type="button" onClick={onOpenPublicProfile} className="rounded-xl border border-emerald-400/40 bg-emerald-600/80 px-3 py-2.5 text-[11px] font-semibold text-white transition hover:bg-emerald-500">View your page</button><button type="button" onClick={()=>onNavigateTab('editor')} className="rounded-xl bg-white/[0.035] px-3 py-2.5 text-[11px] font-semibold text-[#D4DDD7] transition hover:bg-white/[0.08]">Keep editing</button></div>
        </section>
        <section className="rounded-2xl border border-white/[0.07] bg-[#101211] p-5">
          <div><h2 className="text-sm font-semibold text-white">Quick Actions</h2><p className="mt-1 text-[11px] text-[#87918B]">Manage your account and connections.</p></div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {actions.map((item)=>{const Icon=item.icon;return <button key={item.title} type="button" onClick={()=>onNavigateTab(item.id)} className="group flex min-w-0 items-center gap-2.5 rounded-xl border border-white/[0.055] bg-[#151816] p-3 text-left transition hover:border-emerald-400/25 hover:bg-emerald-400/[0.06]"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.045] text-emerald-300"><Icon className="h-3.5 w-3.5"/></span><span className="min-w-0 flex-1"><span className="block truncate text-[10px] font-semibold text-white">{item.title}</span><span className="mt-0.5 block truncate text-[9px] text-[#87918B]">{item.subtitle}</span></span><ArrowUpRight className="h-3 w-3 shrink-0 text-[#68736C] transition group-hover:text-emerald-300"/></button>;})}
          </div>
        </section>
      </div>
      <section className="rounded-2xl border border-white/[0.07] bg-[#101211] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-sm font-semibold text-white"><span className="text-emerald-400">⌁</span>Analytics Overview</h2><p className="mt-1 text-[11px] text-[#87918B]">Track your profile performance.</p></div><button type="button" onClick={()=>onNavigateTab('analytics')} className="rounded-lg border border-white/10 px-3 py-1.5 text-[10px] text-[#C8D1CB] hover:border-emerald-400/30 hover:text-emerald-200">View analytics <ArrowUpRight className="ml-1 inline h-3 w-3"/></button></div>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-white/[0.055] bg-[#151816] p-4"><div className="flex items-center justify-between text-[11px] text-[#AAB4AD]"><span className="flex items-center gap-2"><Eye className="h-3.5 w-3.5 text-emerald-400"/>Views</span><span className="text-[9px] text-[#758078]">All time</span></div><p className="mt-3 text-2xl font-semibold text-white">{profile.viewsCount.toLocaleString()}</p><div className="mt-3 h-1 rounded-full bg-white/10"><div className="h-full w-full rounded-full bg-emerald-400/80"/></div></div>
          <div className="rounded-xl border border-white/[0.055] bg-[#151816] p-4"><div className="flex items-center justify-between text-[11px] text-[#AAB4AD]"><span className="flex items-center gap-2"><MousePointerClick className="h-3.5 w-3.5 text-emerald-400"/>Clicks</span><span className="text-[9px] text-[#758078]">{ctr}% click rate</span></div><p className="mt-3 text-2xl font-semibold text-white">{totalClicks.toLocaleString()}</p><div className="mt-3 h-1 rounded-full bg-white/10"><div className="h-full rounded-full bg-emerald-400/80" style={{width:`${Math.min(100,Number(ctr))}%`}}/></div></div>
        </div>
      </section>
      <section className="flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-[#101211] p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="text-[10px] uppercase tracking-[0.14em] text-[#7F8B83]">Your profile link</p><p className="mt-1 truncate font-mono text-xs text-[#D5DED8]">vexra.wtf/{user.username} <span className="text-[#738078]">· {profile.isPublished?'Published':'Draft'}</span></p></div><button type="button" onClick={copyLink} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[10px] font-medium text-[#D5DED8] hover:border-emerald-400/30">{copied?<Check className="h-3.5 w-3.5 text-emerald-300"/>:<Copy className="h-3.5 w-3.5"/>}{copied?'Copied':'Copy link'}</button></section>
    </div>
  );
}
