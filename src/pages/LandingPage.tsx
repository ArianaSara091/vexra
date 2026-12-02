import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, ExternalLink, Eye, Sliders, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/authContext';
import {
  BACKGROUND_PRESETS,
  DEFAULT_AVATAR_IMAGE,
  HERO_BACKDROP_IMAGE,
} from '../lib/constants';
import { FeaturedProfile, ProfileConfig, ProfileEffect } from '../types/vexra';
import { CustomButton, SocialLink } from '../types';
import { ProfileRenderer } from '../components/ProfileRenderer';
import { SiteNoticesBar } from '../components/SiteNoticesBar';

interface Props {
  onNavigate: (path: string) => void;
}

const SHOWCASE_PROFILE_BASE: ProfileConfig = {
  username: 'vexra',
  emailVerified: true,
  displayName: 'vexra',
  bio: 'Obsidian biolink studio.\nCustom cursors, audio loops, and live telemetry.',
  avatarUrl: DEFAULT_AVATAR_IMAGE,
  backgroundUrl: BACKGROUND_PRESETS[0].url,
  backgroundType: 'image',
  backgroundBlur: 2,
  backgroundOpacity: 62,
  musicUrl: '',
  musicTitle: 'Obsidian Signal',
  musicArtist: 'vexra studio',
  musicCoverUrl: '',
  musicAutoplay: false,
  musicVisible: false,
  cursorPreset: 'ring',
  cursorUrl: '',
  cursorTrail: false,
  fontFamily: 'Outfit',
  accentColor: '#D879F5',
  cardOpacity: 74,
  cardBlur: 18,
  cardRadius: 16,
  cardBorderGlow: true,
  layoutAlign: 'center',
  profileEffect: 'starfield',
  clickToEnter: false,
  enterText: 'Click to enter',
  showViews: true,
  isPublished: true,
  viewsCount: 1284,
  updatedAt: new Date().toISOString(),
};

const SHOWCASE_SOCIALS: SocialLink[] = [
  { id: 's1', platform: 'discord', url: 'https://discord.com', label: 'Discord', sortOrder: 0, enabled: true, clicksCount: 0 },
  { id: 's2', platform: 'github', url: 'https://github.com', label: 'GitHub', sortOrder: 1, enabled: true, clicksCount: 0 },
  { id: 's3', platform: 'x', url: 'https://x.com', label: 'X', sortOrder: 2, enabled: true, clicksCount: 0 },
  { id: 's4', platform: 'spotify', url: 'https://open.spotify.com', label: 'Spotify', sortOrder: 3, enabled: true, clicksCount: 0 },
];

const SHOWCASE_BUTTONS: CustomButton[] = [
  {
    id: 'b1',
    title: 'Claim Your Handle',
    subtitle: 'vexra.wtf/username',
    url: 'https://vexra.wtf',
    icon: 'zap',
    style: 'solid',
    sortOrder: 0,
    enabled: true,
    clicksCount: 0,
  },
  {
    id: 'b2',
    title: 'Obsidian Theme Spec',
    subtitle: 'Typography, glass & effects',
    url: 'https://vexra.wtf',
    icon: 'code',
    style: 'glass',
    sortOrder: 1,
    enabled: true,
    clicksCount: 0,
  },
];

export function LandingPage({ onNavigate }: Props) {
  const { user } = useAuth();
  const [handleInput, setHandleInput] = useState('');
  const [availability, setAvailability] = useState<{
    checking: boolean;
    available?: boolean;
    error?: string;
  }>({ checking: false });
  const [featured, setFeatured] = useState<FeaturedProfile[]>([]);
  const [loadingFeatured, setLoadingFeatured] = useState(true);

  const [demoEffect, setDemoEffect] = useState<ProfileEffect>('starfield');
  const [demoFont, setDemoFont] = useState<string>('Outfit');
  const [demoBgIdx, setDemoBgIdx] = useState<number>(0);

  useEffect(() => {
    api
      .getFeaturedProfiles()
      .then((res) => setFeatured(res.profiles))
      .catch(() => setFeatured([]))
      .finally(() => setLoadingFeatured(false));
  }, []);

  useEffect(() => {
    const clean = handleInput.trim().toLowerCase();
    if (clean.length < 2) {
      setAvailability({ checking: false });
      return;
    }
    const timer = setTimeout(async () => {
      setAvailability({ checking: true });
      try {
        const res = await api.checkUsername(clean);
        setAvailability({ checking: false, available: res.available, error: res.error });
      } catch {
        setAvailability({ checking: false });
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [handleInput]);

  const handleClaimSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = handleInput.trim().toLowerCase();
    if (clean) {
      onNavigate(`/register?handle=${encodeURIComponent(clean)}`);
    } else {
      onNavigate('/register');
    }
  };

  const liveDemoProfile: ProfileConfig = {
    ...SHOWCASE_PROFILE_BASE,
    profileEffect: demoEffect,
    fontFamily: demoFont,
    backgroundUrl: BACKGROUND_PRESETS[demoBgIdx]?.url || BACKGROUND_PRESETS[0].url,
  };

  return (
    <div className="min-h-screen bg-[#080808] text-[#F8FAFC]">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#050407]/80 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            vexra.wtf
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A1A7B3]">
            <a href="#features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#showcase" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Interactive Preview
            </a>
            <a href="#directory" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Directory
            </a>
            {user ? (
              <button
                type="button"
                onClick={() => onNavigate(`/${user.username}`)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                My Profile
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            )}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(user ? '/dashboard' : '/register')}
              className="rounded-lg bg-[#D879F5] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#E879F9] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? 'Open Dashboard' : 'Claim Handle'}
            </button>
          </div>
        </div>
      </header>

      <SiteNoticesBar mode="public" onNavigate={onNavigate} />

      {/* Hero Section */}
      <section className="relative isolate overflow-hidden border-b border-white/[0.06]">
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -top-40 left-1/2 h-[34rem] w-[54rem] -translate-x-1/2 rounded-full bg-[#A855F7]/[0.13] blur-[120px]" />
          <div className="absolute -bottom-56 right-[-8rem] h-[28rem] w-[28rem] rounded-full bg-violet-500/[0.10] blur-[110px]" />
          <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.12)_1px,transparent_1px)] [background-size:34px_34px] opacity-[0.12]" />
          <div className="absolute inset-x-0 top-0 h-[34rem] opacity-40" style={{ backgroundImage: "linear-gradient(rgba(216,121,245,.13) 1px, transparent 1px), linear-gradient(90deg, rgba(216,121,245,.13) 1px, transparent 1px)", backgroundSize: "52px 52px", maskImage: "linear-gradient(to bottom, black, transparent)" }} />
          <div className="absolute left-1/2 top-0 h-72 w-px -translate-x-1/2 bg-gradient-to-b from-fuchsia-200/80 via-fuchsia-400/20 to-transparent shadow-[0_0_50px_18px_rgba(216,121,245,.25)]" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/15 via-[#080808]/55 to-[#080808]" />
        </div>
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-6 pb-24 pt-20 sm:pt-28 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pb-32 lg:pt-28">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D879F5]/25 bg-[#D879F5]/[0.08] px-3.5 py-1.5 text-[11px] font-medium tracking-wide text-[#F0ABFC] shadow-[0_0_35px_rgba(216,121,245,0.08)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E879F9] shadow-[0_0_10px_#E879F9]" />
              YOUR SPACE ON THE INTERNET
            </div>
            <h1 className="mt-7 max-w-[13ch] font-display text-5xl font-semibold leading-[1.02] tracking-[-0.055em] text-white sm:text-6xl lg:text-[4.65rem]">
              Make your
              <span className="block bg-gradient-to-r from-white via-[#F5D0FE] to-[#F0ABFC] bg-clip-text text-transparent">
                presence
              </span>
              unforgettable.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-[#A1A7B3] sm:text-lg sm:leading-8">
              One link for everything that makes you, you. Build a profile that brings your socials, projects and personality together — with the freedom to make it yours.
            </p>
            <form onSubmit={handleClaimSubmit} className="mt-9 max-w-xl">
              <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.10] bg-[#10131B]/85 p-2 shadow-[0_24px_80px_rgba(0,0,0,0.38)] backdrop-blur-xl sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center px-3 py-2">
                  <span className="select-none whitespace-nowrap font-mono-tabular text-sm text-[#7D8596]">vexra.wtf/</span>
                  <input
                    type="text"
                    value={handleInput}
                    onChange={(e) => setHandleInput(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ''))}
                    placeholder="yourname"
                    maxLength={24}
                    aria-label="Choose your username"
                    className="w-full min-w-0 bg-transparent pl-0.5 font-mono-tabular text-sm text-white placeholder-[#596274] focus:outline-none"
                  />
                  {availability.checking && <span className="text-[11px] text-[#9EA6B5]">...</span>}
                  {!availability.checking && availability.available === true && <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
                  {!availability.checking && availability.available === false && <X className="h-4 w-4 shrink-0 text-rose-400" />}
                </div>
                <button type="submit" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#080B12] transition-all hover:bg-[#DCEBFF] hover:shadow-[0_0_28px_rgba(232,121,249,0.22)] cursor-pointer">
                  {user ? 'Create another profile' : 'Claim your username'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              {availability.error && <p className="mt-2 px-2 text-xs text-rose-400">{availability.error}</p>}
              {availability.available && <p className="mt-2 px-2 text-xs text-emerald-400">vexra.wtf/{handleInput} is available.</p>}
            </form>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#7D8596]">
              <span className="inline-flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#F0ABFC]" /> Your identity, your design</span>
              <span className="inline-flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#F0ABFC]" /> Made for every screen</span>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-[34rem] lg:justify-self-end">
            <div className="pointer-events-none absolute -inset-8 rounded-[3rem] bg-gradient-to-br from-[#D879F5]/20 via-violet-500/10 to-transparent blur-3xl" />
            <div className="relative overflow-hidden rounded-[2rem] border border-white/[0.12] bg-[#11141D]/80 p-3 shadow-[0_35px_100px_rgba(0,0,0,0.6)] backdrop-blur-2xl sm:p-4">
              <div className="flex items-center justify-between border-b border-white/[0.07] px-2 pb-3">
                <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#5B9FFF]" /><span className="text-[11px] font-medium tracking-wide text-[#A1A7B3]">VEXRA / PROFILE PREVIEW</span></div>
                <span className="rounded-full border border-emerald-400/20 bg-emerald-400/[0.08] px-2.5 py-1 text-[10px] text-emerald-300">LIVE DESIGN</span>
              </div>
              <div className="relative mt-3 overflow-hidden rounded-[1.5rem] border border-white/[0.08] bg-[#080B12] p-5 sm:p-7">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(168,85,247,0.22),transparent_65%)]" />
                <div className="relative flex flex-col items-center text-center">
                  <div className="rounded-full bg-gradient-to-br from-[#5AA8FF] to-violet-500 p-[2px] shadow-[0_0_36px_rgba(216,121,245,0.25)]">
                    <img src={DEFAULT_AVATAR_IMAGE} alt="Vexra profile preview" className="h-24 w-24 rounded-full border-4 border-[#0A0D14] object-cover sm:h-28 sm:w-28" />
                  </div>
                  <div className="mt-4 flex items-center gap-2"><span className="text-xl font-semibold tracking-tight text-white">Your name</span><span className="rounded-full border border-[#D879F5]/30 bg-[#D879F5]/10 px-2 py-0.5 text-[9px] font-medium text-[#8FC5FF]">CREATOR</span></div>
                  <p className="mt-2 max-w-[24rem] text-xs leading-6 text-[#8E98AA]">A little corner of the internet that feels like you.</p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {['Socials','Projects','Music'].map((item) => <span key={item} className="rounded-full border border-white/[0.09] bg-white/[0.035] px-3 py-1.5 text-[10px] text-[#C2CAD8]">{item}</span>)}
                  </div>
                  <div className="mt-6 w-full space-y-2.5">
                    <div className="rounded-xl border border-white/[0.10] bg-white/[0.045] px-4 py-3 text-left"><div className="text-xs font-medium text-white">Your main link</div><div className="mt-1 text-[10px] text-[#7D8596]">A place to start exploring</div></div>
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-left"><div className="text-xs font-medium text-[#D8E4F7]">Your latest project</div><div className="mt-1 text-[10px] text-[#7D8596]">Show what you are creating</div></div>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between px-2 pt-3 text-[10px] text-[#687386]"><span>Designed by you</span><span>vexra.wtf/yourname</span></div>
            </div>
            <div className="absolute -bottom-5 -left-5 hidden rounded-2xl border border-white/[0.10] bg-[#171B27]/90 px-4 py-3 shadow-xl backdrop-blur-xl sm:block"><div className="text-[10px] text-[#7D8596]">PERSONALISE</div><div className="mt-1 text-xs font-medium text-white">Every detail is yours</div></div>
          </div>
        </div>
      </section>
      {/* Interactive Profile Showcase */}
      <section id="showcase" className="border-b border-white/[0.06] py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#D879F5]">
                  <Sliders className="h-3.5 w-3.5" />
                  <span>Interactive Sandbox</span>
                </div>
                <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Test live effects and typography before signing up
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#A1A7B3]">
                  Every element on your public page—from background blur and glass opacity to custom cursors and particle physics—updates live in the editor.
                </p>

                <div className="mt-8 space-y-5">
                  <div>
                    <div className="text-xs font-medium text-[#C4C9D4]">Atmospheric Effect</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(['starfield', 'rain', 'embers', 'snow', 'scanlines', 'none'] as ProfileEffect[]).map((ef) => (
                        <button
                          key={ef}
                          type="button"
                          onClick={() => setDemoEffect(ef)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                            demoEffect === ef
                              ? 'border-[#D879F5] bg-[#D879F5]/15 text-white'
                              : 'border-white/10 bg-[#0F1116] text-[#9EA6B5] hover:text-white'
                          }`}
                        >
                          {ef}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-[#C4C9D4]">Typography</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {['Outfit', 'Syne', 'JetBrains Mono', 'Cormorant Garamond'].map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setDemoFont(f)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            demoFont === f
                              ? 'border-[#D879F5] bg-[#D879F5]/15 text-white'
                              : 'border-white/10 bg-[#0F1116] text-[#9EA6B5] hover:text-white'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-[#C4C9D4]">Backdrop Preset</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {BACKGROUND_PRESETS.slice(0, 3).map((bg, idx) => (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() => setDemoBgIdx(idx)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            demoBgIdx === idx
                              ? 'border-[#D879F5] bg-[#D879F5]/15 text-white'
                              : 'border-white/10 bg-[#0F1116] text-[#9EA6B5] hover:text-white'
                          }`}
                        >
                          {bg.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => onNavigate(user ? '/dashboard' : '/register')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#D879F5] hover:text-[#4CA5FF] cursor-pointer"
                >
                  <span>{user ? 'Customize your live profile' : 'Create your account'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0B0C10]">
              <ProfileRenderer
                profile={liveDemoProfile}
                socialLinks={SHOWCASE_SOCIALS}
                customButtons={SHOWCASE_BUTTONS}
                isPreview
                onSocialClick={() => {}}
                onButtonClick={() => onNavigate(user ? '/dashboard' : '/register')}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Bento */}
      <section id="features" className="border-b border-white/[0.06] py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Built for creators who care about visual precision
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2 rounded-xl border border-white/[0.08] bg-[#0F1116] p-6">
              <div className="text-xs font-medium text-[#D879F5]">01. Real-Time Studio Editor</div>
              <h3 className="mt-2 text-lg font-semibold text-white">Desktop & Mobile Live Preview</h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#A1A7B3]">
                Adjust card glass opacity, backdrop blur, border radius, accent color, and layout alignment with instant live preview before publishing to vexra.wtf/username.
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-6">
              <div className="text-xs font-medium text-[#D879F5]">02. Audio & Video</div>
              <h3 className="mt-2 text-lg font-semibold text-white">Embedded Media Engine</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A7B3]">
                Upload MP3 audio tracks with cover artwork, optional click-to-enter reveal screens, and MP4/WebM background loops.
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-6">
              <div className="text-xs font-medium text-[#D879F5]">03. Pointer & Particles</div>
              <h3 className="mt-2 text-lg font-semibold text-white">Custom Cursors & Effects</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A7B3]">
                Choose precision reticle cursors or upload your own PNG/CUR cursor, paired with starfield, rain, snowfall, embers, or scanlines.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-white/[0.08] bg-[#0F1116] p-6">
              <div className="text-xs font-medium text-[#D879F5]">04. Real Traffic Telemetry</div>
              <h3 className="mt-2 text-lg font-semibold text-white">Verified Views, Clicks & Referrers</h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#A1A7B3]">
                Track every visit, outbound link click, device category, and referrer domain in real time—backed by persistent SQLite storage and zero simulated metrics.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Public Profile Directory */}
      <section id="directory" className="py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                Published Profiles
              </h2>
              <p className="mt-1 text-sm text-[#A1A7B3]">
                Explore active pages hosted on vexra.wtf.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(user ? '/dashboard' : '/register')}
              className="text-xs font-medium text-[#D879F5] hover:text-[#4CA5FF] cursor-pointer"
            >
              {user ? 'Edit your profile →' : 'Create yours →'}
            </button>
          </div>

          {loadingFeatured ? (
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-28 animate-pulse rounded-xl border border-white/[0.06] bg-[#0F1116]" />
              ))}
            </div>
          ) : featured.length === 0 ? (
            <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#0F1116] p-8 text-center sm:flex-row sm:text-left">
              <div>
                <div className="flex items-center justify-center gap-2 text-sm font-medium text-white sm:justify-start">
                  <Sparkles className="h-4 w-4 text-[#D879F5]" />
                  <span>Be the first profile in the directory</span>
                </div>
                <p className="mt-1 text-xs text-[#9EA6B5]">
                  Register a handle and publish your profile to appear here automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="rounded-lg bg-[#D879F5] px-4 py-2 text-xs font-medium text-white hover:bg-[#E879F9] whitespace-nowrap cursor-pointer"
              >
                Register Account
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((item) => (
                <button
                  key={item.username}
                  type="button"
                  onClick={() => onNavigate(`/${item.username}`)}
                  className="group flex items-start gap-3.5 rounded-xl border border-white/[0.08] bg-[#0F1116] p-4 text-left transition-colors hover:border-[#D879F5]/60 cursor-pointer"
                >
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/15 bg-[#151821]">
                    {item.avatarUrl ? (
                      <img
                        src={item.avatarUrl}
                        alt={item.displayName || item.username}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-sm font-semibold text-white">
                        {item.username.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-white group-hover:text-[#D879F5]">
                        {item.displayName || item.username}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#7D8596] group-hover:text-white" />
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 font-mono-tabular text-xs text-[#7D8596]">
                      <span>@{item.username}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3 w-3" />
                        {item.viewsCount.toLocaleString()}
                      </span>
                    </div>
                    {item.bio && (
                      <p className="mt-1.5 line-clamp-1 text-xs text-[#A1A7B3]">{item.bio}</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-white/[0.06] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-[#7D8596]">
          <span className="font-medium text-[#C4C9D4]">vexra.wtf</span>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => onNavigate('/login')} className="hover:text-white cursor-pointer">
              Login
            </button>
            <button type="button" onClick={() => onNavigate('/register')} className="hover:text-white cursor-pointer">
              Register
            </button>
            <a href="mailto:noreply@vexra.wtf" className="hover:text-white">
              noreply@vexra.wtf
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
