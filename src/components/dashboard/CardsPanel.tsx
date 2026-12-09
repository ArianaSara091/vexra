import React from 'react';
import { Crown, Lock } from 'lucide-react';
import { ProfileConfig } from '../../types/vexra';

const CARD_LAYOUT_MARKERS = {
  poster: '/* VEXRA_CARD_LAYOUT_POSTER */',
  split: '/* VEXRA_CARD_LAYOUT_SPLIT */',
  centered: '/* VEXRA_CARD_LAYOUT_CENTERED */',
  address: '/* VEXRA_CARD_LAYOUT_ADDRESS */',
  minimal: '/* VEXRA_CARD_LAYOUT_MINIMAL */',
  neon: '/* VEXRA_CARD_LAYOUT_NEON */',
  glass: '/* VEXRA_CARD_LAYOUT_GLASS */',
  wide: '/* VEXRA_CARD_LAYOUT_WIDE */',
  focus: '/* VEXRA_CARD_LAYOUT_FOCUS */',
  luxury: '/* VEXRA_CARD_LAYOUT_LUXURY */',
  aurora: '/* VEXRA_CARD_LAYOUT_AURORA */',
  sunset: '/* VEXRA_CARD_LAYOUT_SUNSET */',
  midnight: '/* VEXRA_CARD_LAYOUT_MIDNIGHT */',
  carbon: '/* VEXRA_CARD_LAYOUT_CARBON */',
  holographic: '/* VEXRA_CARD_LAYOUT_HOLOGRAPHIC */',
  ruby: '/* VEXRA_CARD_LAYOUT_RUBY */',
} as const;

type CardLayout = keyof typeof CARD_LAYOUT_MARKERS;

function selectedCardLayout(css: string | undefined): CardLayout {
  return (Object.keys(CARD_LAYOUT_MARKERS) as CardLayout[]).find((key) => css?.includes(CARD_LAYOUT_MARKERS[key])) || 'poster';
}

function updateCardLayout(currentCss: string | undefined, layout: CardLayout): string {
  const markerPattern = /\/\* VEXRA_CARD_LAYOUT_(?:POSTER|SPLIT|CENTERED|ADDRESS|MINIMAL|NEON|GLASS|WIDE|FOCUS|LUXURY|AURORA|SUNSET|MIDNIGHT|CARBON|HOLOGRAPHIC|RUBY) \*\//g;
  const otherCss = (currentCss || '').replace(markerPattern, '').trim();
  return [CARD_LAYOUT_MARKERS[layout], otherCss].filter(Boolean).join('\n');
}

const layouts: { id: CardLayout; title: string; description: string }[] = [
  { id: 'poster', title: 'Poster', description: 'Classic card with avatar and profile details side by side.' },
  { id: 'split', title: 'Split', description: 'A larger image beside your profile information.' },
  { id: 'centered', title: 'Centered', description: 'Avatar, name and details arranged in the center.' },
  { id: 'address', title: 'Address', description: 'A minimal card that emphasizes your profile address.' },
  { id: 'minimal', title: 'Minimal', description: 'A clean, compact layout with only the essential profile details.' },
  { id: 'neon', title: 'Neon', description: 'Glowing neon accents and a vivid illuminated border.' },
  { id: 'glass', title: 'Glass', description: 'A translucent glass surface with a soft blurred finish.' },
  { id: 'wide', title: 'Wide', description: 'A wider horizontal card with a strong banner-like presence.' },
  { id: 'focus', title: 'Focus', description: 'A large avatar takes center stage above your profile details.' },
  { id: 'luxury', title: 'Luxury', description: 'An elegant dark layout with refined gold accents.' },
  { id: 'aurora', title: 'Aurora Gradient', description: 'A flowing teal and violet gradient with a soft atmospheric glow.' },
  { id: 'sunset', title: 'Sunset Gradient', description: 'A vivid coral, rose and amber gradient with warm highlights.' },
  { id: 'midnight', title: 'Midnight', description: 'A deep navy card with crisp blue edges and a quiet glow.' },
  { id: 'carbon', title: 'Carbon', description: 'A textured graphite look with sharp monochrome details.' },
  { id: 'holographic', title: 'Holographic', description: 'Iridescent color shifts and a luminous rainbow edge.' },
  { id: 'ruby', title: 'Ruby', description: 'A rich crimson surface with polished red highlights.' },
];

const PREMIUM_LAYOUTS = new Set<CardLayout>(['neon', 'glass', 'luxury', 'sunset', 'holographic', 'ruby']);

export function CardsPanel({ profile, onChange, hasPremium }: { profile: ProfileConfig; onChange: (patch: Partial<ProfileConfig>) => void; hasPremium: boolean }) {
  const activeLayout = selectedCardLayout(profile.customCss);

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Profile Cards</h2>
        <p className="mt-1 text-sm leading-6 text-[#9EA6B5]">Choose how your profile card appears to visitors. Changes are shown in the live preview and saved with your profile.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {layouts.map(({ id, title, description }) => {
          const active = activeLayout === id;
          const premiumOnly = PREMIUM_LAYOUTS.has(id);
          const locked = premiumOnly && !hasPremium;
          return (
            <button key={id} type="button" onClick={() => { if (!locked) onChange({ customCss: updateCardLayout(profile.customCss, id) }); }} aria-pressed={active} aria-disabled={locked} className={'rounded-2xl border p-4 text-left transition ' + (active ? 'border-emerald-300/60 bg-emerald-400/[0.08] shadow-[0_0_24px_rgba(52,211,153,0.07)]' : locked ? 'border-amber-300/20 bg-[#0F1116]/70 opacity-75 cursor-not-allowed' : 'border-white/10 bg-[#0F1116] hover:border-white/25')}>
              <div className={'mb-4 flex h-28 items-center gap-3 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#252a33] to-[#090b10] p-4 ' + (id === 'centered' || id === 'focus' ? 'flex-col justify-center' : '') + (id === 'neon' ? ' shadow-[inset_0_0_18px_rgba(59,130,246,.35)] border-blue-400/50' : '') + (id === 'glass' ? ' bg-white/[0.08] backdrop-blur-xl' : '') + (id === 'luxury' ? ' border-amber-300/40' : '') + (id === 'aurora' ? ' border-teal-300/50 bg-gradient-to-br from-teal-500/30 via-cyan-500/20 to-violet-600/30' : '') + (id === 'sunset' ? ' border-rose-300/50 bg-gradient-to-br from-rose-500/40 via-orange-400/25 to-amber-300/30' : '') + (id === 'midnight' ? ' border-blue-300/30' : '') + (id === 'carbon' ? ' border-slate-400/30' : '') + (id === 'holographic' ? ' border-fuchsia-300/50 bg-gradient-to-br from-fuchsia-500/30 via-cyan-400/25 to-amber-300/30' : '') + (id === 'ruby' ? ' border-red-400/50 bg-gradient-to-br from-red-700/40 via-rose-600/25 to-black' : '')}>
                {id === 'split' ? (
                  <><div className="h-full w-1/3 shrink-0 rounded-lg bg-slate-400/50" /><div className="min-w-0 flex-1 space-y-3"><div className="h-2.5 w-3/4 rounded-full bg-white/70" /><div className="h-2 w-full rounded-full bg-white/20" /><div className="h-2 w-2/3 rounded-full bg-white/20" /></div></>
                ) : id === 'address' ? (
                  <div className="w-full space-y-3"><div className="h-3 w-2/3 rounded-full bg-white/70" /><div className="h-2.5 w-full rounded-full bg-sky-300/50" /></div>
                ) : id === 'wide' ? (
                  <div className="flex w-full items-center gap-3"><div className="h-14 w-14 shrink-0 rounded-xl bg-slate-300/60" /><div className="flex-1 space-y-3"><div className="h-2.5 w-3/4 rounded-full bg-white/70" /><div className="h-2 w-full rounded-full bg-white/20" /></div></div>
                ) : id === 'focus' ? (
                  <><div className="h-14 w-14 rounded-full border-2 border-white/40 bg-slate-300/60" /><div className="h-2.5 w-24 rounded-full bg-white/70" /><div className="h-2 w-32 rounded-full bg-white/20" /></>
                ) : id === 'minimal' ? (
                  <div className="flex w-full items-center gap-2"><div className="h-8 w-8 rounded-full bg-slate-300/60" /><div className="flex-1 space-y-2"><div className="h-2 w-20 rounded-full bg-white/70" /><div className="h-1.5 w-28 rounded-full bg-white/20" /></div></div>
                ) : (
                  <><div className={'h-12 w-12 shrink-0 rounded-full bg-slate-300/60 ' + (id === 'luxury' ? 'ring-2 ring-amber-300/50' : '') + (id === 'ruby' ? 'ring-2 ring-red-400/60' : '')} /><div className="space-y-3"><div className={'h-2.5 w-20 rounded-full ' + (id === 'luxury' ? 'bg-amber-200/80' : id === 'sunset' ? 'bg-rose-100/90' : id === 'aurora' ? 'bg-teal-100/90' : id === 'holographic' ? 'bg-fuchsia-100/90' : 'bg-white/70')} /><div className="h-2 w-28 rounded-full bg-white/20" /></div></>
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-white">{title}</span>
                <span className="flex items-center gap-1.5">
                  {premiumOnly && <span className="inline-flex items-center gap-1 rounded-full bg-amber-300/10 px-2 py-1 text-[10px] font-semibold text-amber-200"><Crown className="h-3 w-3" /> PREMIUM</span>}
                  {locked && <Lock className="h-3.5 w-3.5 text-amber-200" />}
                  {active && <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-200">Selected</span>}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-5 text-[#9EA6B5]">{locked ? 'Unlock this exclusive layout with VEXRA Premium.' : description}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
