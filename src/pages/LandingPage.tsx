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
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="h-5 w-5 text-fuchsia-300" /> vexra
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

      {/* Centered Vexra hero — reference-matched composition */}
      <section className="relative isolate min-h-[calc(100vh-68px)] overflow-hidden border-b border-white/[0.06] bg-[#050407]">
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute inset-x-[-35%] top-0 h-[680px] opacity-45" style={{ backgroundImage: "linear-gradient(rgba(216,121,245,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(216,121,245,.16) 1px, transparent 1px)", backgroundSize: "52px 52px", transform: "perspective(680px) rotateX(62deg)", transformOrigin: "top center", maskImage: "linear-gradient(to bottom, black 0%, transparent 90%)" }} />
          <div className="absolute left-1/2 top-0 h-80 w-px -translate-x-1/2 bg-gradient-to-b from-fuchsia-100 via-fuchsia-300/30 to-transparent shadow-[0_0_75px_28px_rgba(216,121,245,.35)]" />
          <div className="absolute left-1/2 top-28 h-[30rem] w-[52rem] -translate-x-1/2 rounded-full bg-fuchsia-600/[0.10] blur-[140px]" />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#050407]/10 to-[#050407]" />
        </div>

        <div className="relative mx-auto flex max-w-7xl flex-col items-center px-5 pb-20 pt-16 text-center sm:px-8 sm:pt-20 lg:pt-24">
          <div className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300/25 bg-[#170F1D]/80 px-4 py-2 text-xs font-medium text-[#F2DDF8] shadow-[0_0_35px_rgba(216,121,245,.18)] backdrop-blur-xl">
            <Sparkles className="h-3.5 w-3.5 text-fuchsia-200" />
            New: Your own Vexra presence
          </div>

          <h1 className="mt-7 max-w-5xl text-5xl font-semibold leading-[.98] tracking-[-.055em] text-white sm:text-6xl md:text-7xl lg:text-[4.7rem]">
            Create your bio
            <br />
            in <span className="bg-gradient-to-r from-white via-fuchsia-100 to-fuchsia-400 bg-clip-text text-transparent">seconds.</span>
          </h1>
          <p className="mt-6 max-w-[620px] text-sm leading-6 text-[#BDB4C2] sm:text-base sm:leading-7">
            One link. All your socials, content, and more. Build a beautiful bio page and make your presence easier to find.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button type="button" onClick={() => onNavigate(user ? '/dashboard' : '/register')} className="inline-flex min-w-[142px] items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#100A13] shadow-[0_0_35px_rgba(255,255,255,.14)] transition hover:bg-fuchsia-100">
              Get started <ArrowRight className="h-4 w-4" />
            </button>
            <a href="#directory" className="inline-flex min-w-[142px] items-center justify-center gap-2 rounded-full border border-white/30 bg-black/20 px-6 py-3 text-sm font-medium text-white transition hover:border-fuchsia-200/60 hover:bg-white/[0.06]">
              View examples
            </a>
          </div>

          <div className="relative mt-12 w-full max-w-[1000px] sm:mt-16">
            <div className="pointer-events-none absolute -inset-8 rounded-[3rem] bg-gradient-to-r from-fuchsia-500/20 via-violet-500/15 to-fuchsia-300/20 blur-3xl" />
            <div className="relative overflow-hidden rounded-[1.4rem] border border-fuchsia-100/25 bg-[#09080E]/95 text-left shadow-[0_30px_110px_rgba(0,0,0,.7),0_0_65px_rgba(216,121,245,.16)] backdrop-blur-2xl">
              <div className="flex h-10 items-center gap-2 border-b border-white/[0.08] bg-white/[0.025] px-4">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FF6B8A]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FFD166]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#78D6A2]" />
                <div className="mx-auto flex max-w-sm flex-1 items-center justify-center rounded-md border border-white/[0.07] bg-black/30 px-3 py-1 text-[10px] text-[#A59AAA]">
                  <span className="mr-1.5">⌑</span> yourname.vexra.wtf
                </div>
              </div>

              <div className="grid min-h-[350px] grid-cols-1 md:grid-cols-[190px_minmax(0,1fr)_205px]">
                <aside className="hidden border-r border-white/[0.07] bg-black/25 p-5 text-left md:block">
                  <div className="mb-7 flex items-center gap-2 text-sm font-semibold text-white"><span className="text-xl text-fuchsia-300">✦</span> Vexra</div>
                  {['Profile','Links','Appearance','Analytics','Settings'].map((item,i)=><div key={item} className={`mb-2 flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[11px] ${i===0?'bg-white/[0.08] text-white':'text-[#8D8496]'}`}><span className="text-fuchsia-200">{['◉','↗','◈','⌁','⚙'][i]}</span>{item}</div>)}
                  <div className="mt-9 rounded-xl border border-fuchsia-200/10 bg-fuchsia-300/[0.06] p-3.5"><div className="text-[10px] font-semibold text-fuchsia-100">Upgrade to Premium</div><div className="mt-1 text-[9px] leading-4 text-[#9A8FA0]">Unlock more ways to customise your page.</div><div className="mt-2 text-right text-fuchsia-200">→</div></div>
                </aside>

                <div className="relative flex min-h-[350px] flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_0%,rgba(190,100,220,.25),transparent_60%),linear-gradient(180deg,#21142B,#0C0A12_75%)] px-5 py-9 sm:px-8">
                  <div className="pointer-events-none absolute inset-0 opacity-30" style={{ backgroundImage: "linear-gradient(transparent 65%,rgba(255,255,255,.05)), radial-gradient(rgba(255,255,255,.5) .7px,transparent .7px)", backgroundSize: "100% 100%, 22px 22px" }} />
                  <div className="relative flex h-[68px] w-[68px] items-center justify-center rounded-full border-2 border-fuchsia-100/80 bg-gradient-to-br from-fuchsia-300/40 to-violet-800/60 text-2xl shadow-[0_0_35px_rgba(216,121,245,.35)]">✦</div>
                  <div className="relative mt-3 text-xl font-semibold text-white">Nova <span className="text-fuchsia-300">✦</span></div>
                  <div className="relative mt-1 text-[11px] text-[#B6AABD]">@novax</div>
                  <p className="relative mt-3 max-w-xs text-center text-[11px] leading-5 text-[#C3B9C9]">Building cool things on the internet.<br/>Designer · Developer · Dreamer</p>
                  <div className="relative mt-4 flex gap-2">{['𝕏','◉','◎','▶','⌘','◍'].map((v,i)=><span key={i} className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/35 text-sm text-white">{v}</span>)}</div>
                  <div className="relative mt-5 w-full max-w-[390px] space-y-2.5">
                    {['Latest Project','YouTube','Spotify'].map((v,i)=><div key={v} className="flex items-center justify-between rounded-full border border-white/[0.09] bg-[#11101A]/90 px-4 py-3.5 text-left shadow-lg"><div><div className="text-[11px] font-medium text-white">{v}</div><div className="text-[9px] text-[#91889A]">{['Check out what I’m working on','Videos, tutorials and more','My favorite tracks'][i]}</div></div><ArrowRight className="h-4 w-4 text-fuchsia-200"/></div>)}
                  </div>
                </div>

                <aside className="hidden border-l border-white/[0.07] bg-black/25 p-5 text-left md:block">
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-3.5"><div className="text-[10px] text-[#9A91A2]">Total clicks</div><div className="mt-1 text-xl font-semibold text-white">24,892</div><div className="text-[10px] text-emerald-300">↗ +12%</div><div className="mt-2 flex h-7 items-end gap-1">{[20,30,22,44,36,55,48,70,62,90].map((h,i)=><span key={i} className="flex-1 rounded-t bg-fuchsia-300/70" style={{height:`${h}%`}} />)}</div></div>
                  <div className="mt-6 text-[10px] font-semibold text-[#A99EAF]">QUICK LINKS</div>
                  {['Edit profile','Customize theme','Share link'].map(v=><div key={v} className="mt-4 flex items-center justify-between text-[10px] text-[#C7BDCE]">{v}<span className="text-fuchsia-200">›</span></div>)}
                  <div className="mt-7 text-[10px] font-semibold text-[#A99EAF]">YOUR LINK</div>
                  <div className="mt-2 rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 text-[9px] text-[#C7BDCE]">↗ yourname.vexra.wtf</div>
                </aside>
              </div>
            </div>
            <div className="absolute -bottom-5 -left-5 hidden rounded-2xl border border-white/[0.10] bg-[#17101D]/95 px-4 py-3 shadow-xl backdrop-blur-xl sm:block"><div className="text-[9px] tracking-wide text-[#9A8FA0]">PERSONALISE</div><div className="mt-1 text-[11px] font-medium text-white">Every detail is yours</div></div>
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
