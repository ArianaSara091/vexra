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
  accentColor: '#168BFF',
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
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#080808]/85 backdrop-blur-md">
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
              className="rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? 'Open Dashboard' : 'Claim Handle'}
            </button>
          </div>
        </div>
      </header>

      <SiteNoticesBar mode="public" onNavigate={onNavigate} />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <div className="pointer-events-none absolute inset-0">
          <img
            src={HERO_BACKDROP_IMAGE}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/60 via-[#080808]/80 to-[#080808]" />
        </div>

        <div className="relative mx-auto max-w-6xl px-6 py-20 lg:py-28">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-[#9EA6B5]">
              Minimalist Biolink Platform · Custom Cursors · Audio & Video
            </p>
            <h1
              className="mt-4 font-display text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-[56px] lg:leading-[1.08]"
              style={{ textWrap: 'balance' }}
            >
              Your minimalist digital identity at vexra.wtf
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#A1A7B3]">
              Build a custom obsidian profile page with ambient video backdrops, embedded audio playback, precision cursors, atmospheric particle effects, and real-time traffic analytics.
            </p>

            {/* Claim Handle Form */}
            <form onSubmit={handleClaimSubmit} className="mt-8 max-w-lg">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="flex flex-1 items-center rounded-xl border border-white/15 bg-[#0E1015]/90 px-4 py-3 focus-within:border-[#168BFF]">
                  <span className="font-mono-tabular text-sm text-[#7D8596] select-none">vexra.wtf/</span>
                  <input
                    type="text"
                    value={handleInput}
                    onChange={(e) => setHandleInput(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ''))}
                    placeholder="username"
                    maxLength={24}
                    aria-label="Choose your username"
                    className="w-full bg-transparent pl-0.5 font-mono-tabular text-sm text-white placeholder-[#5B6374] focus:outline-none"
                  />
                  {availability.checking && (
                    <span className="text-[11px] text-[#9EA6B5]">...</span>
                  )}
                  {!availability.checking && availability.available === true && (
                    <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                  )}
                  {!availability.checking && availability.available === false && (
                    <X className="h-4 w-4 shrink-0 text-rose-400" />
                  )}
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#168BFF] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#2A96FF] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Claim Handle
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              {availability.error && (
                <p className="mt-2 text-xs text-rose-400">{availability.error}</p>
              )}
              {availability.available && (
                <p className="mt-2 text-xs text-emerald-400">
                  vexra.wtf/{handleInput} is available.
                </p>
              )}
            </form>
          </div>
        </div>
      </section>

      {/* Interactive Profile Showcase */}
      <section id="showcase" className="border-b border-white/[0.06] py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#168BFF]">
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
                              ? 'border-[#168BFF] bg-[#168BFF]/15 text-white'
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
                              ? 'border-[#168BFF] bg-[#168BFF]/15 text-white'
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
                              ? 'border-[#168BFF] bg-[#168BFF]/15 text-white'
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
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#168BFF] hover:text-[#4CA5FF] cursor-pointer"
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
              <div className="text-xs font-medium text-[#168BFF]">01. Real-Time Studio Editor</div>
              <h3 className="mt-2 text-lg font-semibold text-white">Desktop & Mobile Live Preview</h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#A1A7B3]">
                Adjust card glass opacity, backdrop blur, border radius, accent color, and layout alignment with instant live preview before publishing to vexra.wtf/username.
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-6">
              <div className="text-xs font-medium text-[#168BFF]">02. Audio & Video</div>
              <h3 className="mt-2 text-lg font-semibold text-white">Embedded Media Engine</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A7B3]">
                Upload MP3 audio tracks with cover artwork, optional click-to-enter reveal screens, and MP4/WebM background loops.
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-6">
              <div className="text-xs font-medium text-[#168BFF]">03. Pointer & Particles</div>
              <h3 className="mt-2 text-lg font-semibold text-white">Custom Cursors & Effects</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A7B3]">
                Choose precision reticle cursors or upload your own PNG/CUR cursor, paired with starfield, rain, snowfall, embers, or scanlines.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-white/[0.08] bg-[#0F1116] p-6">
              <div className="text-xs font-medium text-[#168BFF]">04. Real Traffic Telemetry</div>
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
              className="text-xs font-medium text-[#168BFF] hover:text-[#4CA5FF] cursor-pointer"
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
                  <Sparkles className="h-4 w-4 text-[#168BFF]" />
                  <span>Be the first profile in the directory</span>
                </div>
                <p className="mt-1 text-xs text-[#9EA6B5]">
                  Register a handle and publish your profile to appear here automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white hover:bg-[#2A96FF] whitespace-nowrap cursor-pointer"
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
                  className="group flex items-start gap-3.5 rounded-xl border border-white/[0.08] bg-[#0F1116] p-4 text-left transition-colors hover:border-[#168BFF]/60 cursor-pointer"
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
                      <span className="truncate text-sm font-semibold text-white group-hover:text-[#168BFF]">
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
