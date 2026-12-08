import React from 'react';
import { ProfileConfig } from '../../types/vexra';

const CARD_LAYOUT_MARKERS = {
  poster: '/* VEXRA_CARD_LAYOUT_POSTER */',
  split: '/* VEXRA_CARD_LAYOUT_SPLIT */',
  centered: '/* VEXRA_CARD_LAYOUT_CENTERED */',
  address: '/* VEXRA_CARD_LAYOUT_ADDRESS */',
} as const;

type CardLayout = keyof typeof CARD_LAYOUT_MARKERS;

function selectedCardLayout(css: string | undefined): CardLayout {
  return (Object.keys(CARD_LAYOUT_MARKERS) as CardLayout[]).find((key) => css?.includes(CARD_LAYOUT_MARKERS[key])) || 'poster';
}

function updateCardLayout(currentCss: string | undefined, layout: CardLayout): string {
  const markerPattern = /\/\* VEXRA_CARD_LAYOUT_(?:POSTER|SPLIT|CENTERED|ADDRESS) \*\//g;
  const otherCss = (currentCss || '').replace(markerPattern, '').trim();
  return [CARD_LAYOUT_MARKERS[layout], otherCss].filter(Boolean).join('\n');
}

const layouts: { id: CardLayout; title: string; description: string }[] = [
  { id: 'poster', title: 'Poster', description: 'Classic card with avatar and profile details side by side.' },
  { id: 'split', title: 'Split', description: 'A larger image beside your profile information.' },
  { id: 'centered', title: 'Centered', description: 'Avatar, name and details arranged in the center.' },
  { id: 'address', title: 'Address', description: 'A minimal card that emphasizes your profile address.' },
];

export function CardsPanel({ profile, onChange }: { profile: ProfileConfig; onChange: (patch: Partial<ProfileConfig>) => void }) {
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
          return (
            <button key={id} type="button" onClick={() => onChange({ customCss: updateCardLayout(profile.customCss, id) })} aria-pressed={active} className={'rounded-2xl border p-4 text-left transition ' + (active ? 'border-emerald-300/60 bg-emerald-400/[0.08] shadow-[0_0_24px_rgba(52,211,153,0.07)]' : 'border-white/10 bg-[#0F1116] hover:border-white/25')}>
              <div className={'mb-4 flex h-28 items-center gap-3 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#252a33] to-[#090b10] p-4 ' + (id === 'centered' ? 'flex-col justify-center' : '')}>
                {id === 'split' ? (
                  <><div className="h-full w-1/3 shrink-0 rounded-lg bg-slate-400/50" /><div className="min-w-0 flex-1 space-y-3"><div className="h-2.5 w-3/4 rounded-full bg-white/70" /><div className="h-2 w-full rounded-full bg-white/20" /><div className="h-2 w-2/3 rounded-full bg-white/20" /></div></>
                ) : id === 'address' ? (
                  <div className="w-full space-y-3"><div className="h-3 w-2/3 rounded-full bg-white/70" /><div className="h-2.5 w-full rounded-full bg-sky-300/50" /></div>
                ) : (
                  <><div className="h-12 w-12 shrink-0 rounded-full bg-slate-300/60" /><div className="space-y-3"><div className="h-2.5 w-20 rounded-full bg-white/70" /><div className="h-2 w-28 rounded-full bg-white/20" /></div></>
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-white">{title}</span>
                {active && <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-200">Selected</span>}
              </div>
              <p className="mt-1.5 text-xs leading-5 text-[#9EA6B5]">{description}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
