import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ExternalLink, Eye, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/authContext';
import {
  HERO_BACKDROP_IMAGE,
} from '../lib/constants';
import { AwardedBadge, CustomButton, FeaturedProfile, ProfileConfig, SocialLink } from '../types/vexra';
import { ProfileRenderer } from '../components/ProfileRenderer';
import { SiteNoticesBar } from '../components/SiteNoticesBar';

interface Props {
  onNavigate: (path: string) => void;
}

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
  const [ownerProfiles, setOwnerProfiles] = useState<Array<{ username: string; profile: ProfileConfig; socialLinks: SocialLink[]; customButtons: CustomButton[]; badges: AwardedBadge[] }>>([]);
  const [ownersVisible, setOwnersVisible] = useState(false);
  const ownersSectionRef = useRef<HTMLElement | null>(null);


  useEffect(() => {
    api
      .getFeaturedProfiles()
      .then((res) => setFeatured(res.profiles))
      .catch(() => setFeatured([]))
      .finally(() => setLoadingFeatured(false));
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all(['daniceo', 'vexraa'].map(async (username) => {
      const result = await api.getPublicProfile(username);
      return { username, profile: result.profile, socialLinks: result.socialLinks, customButtons: result.customButtons, badges: result.badges || [] };
    })).then((profiles) => { if (active) setOwnerProfiles(profiles); })
      .catch(() => { if (active) setOwnerProfiles([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const node = ownersSectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') { setOwnersVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setOwnersVisible(true); observer.disconnect(); }
    }, { threshold: 0.12 });
    observer.observe(node);
    return () => observer.disconnect();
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
              className="rounded-lg bg-[#8bdcff] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#b7edff] whitespace-nowrap shrink-0 cursor-pointer"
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
          <div className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300/25 bg-[#0b1a26]/80 px-4 py-2 text-xs font-medium text-[#F2DDF8] shadow-[0_0_35px_rgba(216,121,245,.18)] backdrop-blur-xl">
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
            <button type="button" onClick={() => onNavigate(user ? '/dashboard' : '/register')} className="inline-flex min-w-[142px] items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#07121b] shadow-[0_0_35px_rgba(255,255,255,.14)] transition hover:bg-fuchsia-100">
              Get started <ArrowRight className="h-4 w-4" />
            </button>
            <a href="#directory" className="inline-flex min-w-[142px] items-center justify-center gap-2 rounded-full border border-white/30 bg-black/20 px-6 py-3 text-sm font-medium text-white transition hover:border-fuchsia-200/60 hover:bg-white/[0.06]">
              View examples
            </a>
          </div>

          <div className="relative mt-12 w-full max-w-[1000px] sm:mt-16">
            <div className="pointer-events-none absolute -inset-8 rounded-[3rem] bg-gradient-to-r from-fuchsia-500/20 via-violet-500/15 to-fuchsia-300/20 blur-3xl" />
            <div className="relative overflow-hidden rounded-[1.4rem] border border-fuchsia-100/25 bg-[#07121b]/95 text-left shadow-[0_30px_110px_rgba(0,0,0,.7),0_0_65px_rgba(216,121,245,.16)] backdrop-blur-2xl">
              <div className="flex h-10 items-center gap-2 border-b border-white/[0.08] bg-white/[0.025] px-4">
                <span className="h-2.5 w-2.5 rounded-full bg-[#8bdcff]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#d9f5ff]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#8bdcff]" />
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

                <div className="relative flex min-h-[350px] flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_0%,rgba(190,100,220,.25),transparent_60%),linear-gradient(180deg,#102b3b,#0C0A12_75%)] px-5 py-9 sm:px-8">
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
            <div className="absolute -bottom-5 -left-5 hidden rounded-2xl border border-white/[0.10] bg-[#0b1a26]/95 px-4 py-3 shadow-xl backdrop-blur-xl sm:block"><div className="text-[9px] tracking-wide text-[#9A8FA0]">PERSONALISE</div><div className="mt-1 text-[11px] font-medium text-white">Every detail is yours</div></div>
          </div>
        </div>
      </section>
      {/* Christmas owner showcase */}
      <section ref={ownersSectionRef} id="owners" className="relative isolate overflow-hidden border-b border-emerald-100/10 bg-[#06130f] py-20 sm:py-28">
        <div className="pointer-events-none absolute inset-0 -z-10" style={{ backgroundImage: 'radial-gradient(ellipse at 18% 25%,rgba(16,185,129,.20),transparent 42%),radial-gradient(ellipse at 82% 65%,rgba(220,38,38,.17),transparent 42%),linear-gradient(180deg,#071812,#07100e)' }} />
        <div className="pointer-events-none absolute inset-0 -z-10 opacity-35" style={{ backgroundImage: 'radial-gradient(2px 2px at 12% 18%,#fff 50%,transparent 100%),radial-gradient(2px 2px at 72% 32%,#d1fae5 50%,transparent 100%),radial-gradient(2px 2px at 44% 78%,#fff 50%,transparent 100%),radial-gradient(2px 2px at 91% 84%,#fecaca 50%,transparent 100%)', backgroundSize: '190px 190px' }} />
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className={"mx-auto max-w-2xl text-center transition-all duration-1000 " + (ownersVisible ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0')}>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/20 bg-emerald-950/50 px-4 py-2 text-xs font-medium tracking-wide text-emerald-100 shadow-[0_0_30px_rgba(16,185,129,.12)]">
              <Sparkles className="h-3.5 w-3.5 text-red-300" /> VEXRA HOLIDAY EDITION
            </div>
            <h2 className="mt-5 text-4xl font-semibold tracking-tight text-white sm:text-5xl">Meet the <span className="bg-gradient-to-r from-emerald-200 via-white to-red-300 bg-clip-text text-transparent">Owners</span></h2>
            <p className="mt-3 text-sm leading-6 text-emerald-50/65 sm:text-base">Two creators. One VEXRA community. Explore the real owner profiles.</p>
          </div>
          {ownerProfiles.length === 2 ? (
            <div className={"relative mx-auto mt-12 grid max-w-5xl grid-cols-1 items-start justify-items-center gap-8 transition-all duration-1000 sm:grid-cols-2 sm:gap-6 lg:gap-12 " + (ownersVisible ? 'translate-y-0 opacity-100' : 'translate-y-16 opacity-0')}>
              {ownerProfiles.map((owner, index) => (
                <div key={owner.username} className="relative w-full max-w-[330px]">
                  <div className={"pointer-events-none absolute -inset-4 rounded-[3rem] blur-2xl " + (index === 0 ? 'bg-emerald-400/15' : 'bg-red-400/15')} />
                  <div className="relative rounded-[3rem] border-[3px] border-[#9ca3af] bg-gradient-to-br from-[#d1d5db] via-[#374151] to-[#111827] p-[7px] shadow-[0_28px_90px_rgba(0,0,0,.7)]">
                    <div className="relative overflow-hidden rounded-[2.45rem] border border-white/20 bg-[#050807]">
                      <div className="relative z-30 flex h-8 items-center justify-center bg-black px-4"><div className="h-[17px] w-[88px] rounded-full border border-white/10 bg-[#000] shadow-inner" /></div>
                      <div className="max-h-[610px] overflow-y-auto overscroll-contain bg-[#06100d] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        <ProfileRenderer profile={owner.profile} socialLinks={owner.socialLinks} customButtons={owner.customButtons} badges={owner.badges} mobileFrame />
                      </div>
                      <div className="pointer-events-none absolute bottom-2 left-1/2 z-40 h-1 w-24 -translate-x-1/2 rounded-full bg-white/70 shadow-lg" />
                    </div>
                  </div>
                  <a href={"/" + owner.username} className="relative mt-5 flex items-center justify-center gap-2 text-sm font-semibold text-white transition hover:text-emerald-200">
                    @{owner.username} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-12 flex justify-center gap-5">
              {[0, 1].map((item) => <div key={item} className="h-[420px] w-full max-w-[300px] animate-pulse rounded-[3rem] border border-emerald-100/10 bg-white/[0.04]" />)}
            </div>
          )}
          <div className="mt-10 text-center text-xs tracking-[.25em] text-emerald-100/35">✦ SEASON'S GREETINGS FROM VEXRA ✦</div>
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
              <div className="text-xs font-medium text-[#8bdcff]">01. Real-Time Studio Editor</div>
              <h3 className="mt-2 text-lg font-semibold text-white">Desktop & Mobile Live Preview</h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#A1A7B3]">
                Adjust card glass opacity, backdrop blur, border radius, accent color, and layout alignment with instant live preview before publishing to vexra.wtf/username.
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-6">
              <div className="text-xs font-medium text-[#8bdcff]">02. Audio & Video</div>
              <h3 className="mt-2 text-lg font-semibold text-white">Embedded Media Engine</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A7B3]">
                Upload MP3 audio tracks with cover artwork, optional click-to-enter reveal screens, and MP4/WebM background loops.
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-6">
              <div className="text-xs font-medium text-[#8bdcff]">03. Pointer & Particles</div>
              <h3 className="mt-2 text-lg font-semibold text-white">Custom Cursors & Effects</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A7B3]">
                Choose precision reticle cursors or upload your own PNG/CUR cursor, paired with starfield, rain, snowfall, embers, or scanlines.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-white/[0.08] bg-[#0F1116] p-6">
              <div className="text-xs font-medium text-[#8bdcff]">04. Real Traffic Telemetry</div>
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
              className="text-xs font-medium text-[#8bdcff] hover:text-[#55c8f2] cursor-pointer"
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
                  <Sparkles className="h-4 w-4 text-[#8bdcff]" />
                  <span>Be the first profile in the directory</span>
                </div>
                <p className="mt-1 text-xs text-[#9EA6B5]">
                  Register a handle and publish your profile to appear here automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="rounded-lg bg-[#8bdcff] px-4 py-2 text-xs font-medium text-white hover:bg-[#b7edff] whitespace-nowrap cursor-pointer"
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
                  className="group flex items-start gap-3.5 rounded-xl border border-white/[0.08] bg-[#0F1116] p-4 text-left transition-colors hover:border-[#8bdcff]/60 cursor-pointer"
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
                      <span className="truncate text-sm font-semibold text-white group-hover:text-[#8bdcff]">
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
