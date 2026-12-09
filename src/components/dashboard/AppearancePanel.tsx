import React from 'react';

const WINTER_THEME_MARKER = '/* VEXRA_WINTER_WONDERLAND */';
const INTRO_WARNING_MARKER = '/* VEXRA_INTRO_WARNING */';
function updateAppearanceMarkers(
  customCss: string | undefined,
  updates: { winter?: boolean; intro?: boolean }
): string {
  let next = customCss || '';
  const apply = (marker: string, enabled: boolean) => {
    const present = next.includes(marker);
    if (enabled && !present) {
      next = `${next.trimEnd()}${next.trim() ? '\\n' : ''}${marker}`;
    } else if (!enabled && present) {
      next = next.split(marker).join('').replace(/\\n{3,}/g, '\\n\\n').trim();
    }
  };
  if (typeof updates.winter === 'boolean') apply(WINTER_THEME_MARKER, updates.winter);
  if (typeof updates.intro === 'boolean') apply(INTRO_WARNING_MARKER, updates.intro);
  return next;
}

import { ACCENT_SWATCHES, PROFILE_EFFECTS, ProfileConfig } from '../../types/vexra';

interface Props {
  profile: ProfileConfig;
  onChange: (patch: Partial<ProfileConfig>) => void;
}

export function AppearancePanel({ profile, onChange }: Props) {
  return (
    <div className="space-y-6">
      {/* Selectable profile themes */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-white">Profile Theme</h2>
          <p className="mt-1 text-xs text-[#9EA6B5]">Choose a complete visual style for your public profile. This is separate from particle effects and the site's global colors.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => onChange({ customCss: updateAppearanceMarkers(profile.customCss, { winter: false }) })} aria-pressed={!profile.customCss?.includes(WINTER_THEME_MARKER)} className={'rounded-xl border p-4 text-left transition ' + (!profile.customCss?.includes(WINTER_THEME_MARKER) ? 'border-[#8bdcff] bg-[#8bdcff]/10' : 'border-white/10 bg-[#080808] hover:border-white/25')}>
            <div className="mb-3 h-12 rounded-lg border border-white/10 bg-gradient-to-br from-[#171b22] to-[#08090d]" />
            <div className="text-sm font-medium text-white">Original</div>
            <div className="mt-1 text-xs text-[#9EA6B5]">Keep your current profile styling.</div>
          </button>
          <button type="button" onClick={() => onChange({ customCss: updateAppearanceMarkers(profile.customCss, { winter: true }) })} aria-pressed={Boolean(profile.customCss?.includes(WINTER_THEME_MARKER))} className={'rounded-xl border p-4 text-left transition ' + (profile.customCss?.includes(WINTER_THEME_MARKER) ? 'border-[#8bdcff] bg-[#8bdcff]/10' : 'border-white/10 bg-[#080808] hover:border-white/25')}>
            <div className="mb-3 h-12 rounded-lg border border-sky-200/30 bg-[radial-gradient(ellipse_at_20%_20%,#8bdcff55,transparent_45%),linear-gradient(135deg,#071522,#17415b)]" />
            <div className="text-sm font-medium text-white">Winter Wonderland</div>
            <div className="mt-1 text-xs text-[#9EA6B5]">Icy glass card, snowy night backdrop and frosted buttons.</div>
          </button>
        </div>
      </div>


      {/* Intro Warning */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-3">
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-white">Intro Warning</div>
            <div className="text-xs text-[#9EA6B5]">Show a brief animated 18+ notice when visitors open your public profile.</div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(profile.customCss?.includes(INTRO_WARNING_MARKER))}
            onChange={(e) => {
              onChange({ customCss: updateAppearanceMarkers(profile.customCss, { intro: e.target.checked }) });
            }}
            className="h-4 w-4 accent-[#168BFF]"
          />
        </label>
        <div className="rounded-lg border border-rose-500/20 bg-black/50 px-4 py-5 text-center">
          <div className="text-3xl font-black tracking-[0.3em] text-rose-400 [text-shadow:0_0_18px_rgba(248,113,113,.75)]">18+</div>
          <p className="mt-1 text-[10px] uppercase tracking-[0.22em] text-slate-400">Content notice preview</p>
        </div>
      </div>

      {/* Accent Color & Layout */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-5">
        <h2 className="text-sm font-semibold text-white">Color & Alignment</h2>

        <div>
          <label className="block text-xs font-medium text-[#C4C9D4]">Accent Color</label>
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            {ACCENT_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => onChange({ accentColor: hex })}
                aria-label={`Select accent color ${hex}`}
                style={{ backgroundColor: hex }}
                className={`h-8 w-8 rounded-lg transition-transform ${
                  profile.accentColor.toLowerCase() === hex.toLowerCase()
                    ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#0F1116]'
                    : 'opacity-80 hover:opacity-100'
                }`}
              />
            ))}
            <div className="flex items-center gap-2 rounded-lg border border-white/12 bg-[#080808] px-2.5 py-1.5">
              <input
                type="color"
                value={profile.accentColor}
                onChange={(e) => onChange({ accentColor: e.target.value })}
                aria-label="Custom accent color picker"
                className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
              />
              <span className="font-mono-tabular text-xs uppercase text-[#D0D5DF]">
                {profile.accentColor}
              </span>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#C4C9D4]">Profile Alignment</label>
          <div className="mt-2 inline-flex rounded-lg border border-white/10 bg-[#080808] p-1">
            {(['center', 'left'] as const).map((align) => (
              <button
                key={align}
                type="button"
                onClick={() => onChange({ layoutAlign: align })}
                className={`rounded-md px-4 py-1.5 text-xs font-medium capitalize transition-colors ${
                  profile.layoutAlign === align
                    ? 'bg-[#168BFF] text-white'
                    : 'text-[#9EA6B5] hover:text-white'
                }`}
              >
                {align}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Card Surface Sliders */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-5">
        <h2 className="text-sm font-semibold text-white">Card Surface</h2>

        <div>
          <div className="flex justify-between text-xs">
            <span className="text-[#C4C9D4]">Card Opacity</span>
            <span className="font-mono-tabular text-white">{profile.cardOpacity}%</span>
          </div>
          <input
            type="range"
            min={20}
            max={98}
            value={profile.cardOpacity}
            onChange={(e) => onChange({ cardOpacity: Number(e.target.value) })}
            className="mt-2 w-full accent-[#168BFF]"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs">
            <span className="text-[#C4C9D4]">Backdrop Blur</span>
            <span className="font-mono-tabular text-white">{profile.cardBlur}px</span>
          </div>
          <input
            type="range"
            min={0}
            max={32}
            value={profile.cardBlur}
            onChange={(e) => onChange({ cardBlur: Number(e.target.value) })}
            className="mt-2 w-full accent-[#168BFF]"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs">
            <span className="text-[#C4C9D4]">Corner Radius</span>
            <span className="font-mono-tabular text-white">{profile.cardRadius}px</span>
          </div>
          <input
            type="range"
            min={0}
            max={28}
            value={profile.cardRadius}
            onChange={(e) => onChange({ cardRadius: Number(e.target.value) })}
            className="mt-2 w-full accent-[#168BFF]"
          />
        </div>

        <label className="flex cursor-pointer items-center justify-between border-t border-white/[0.06] pt-4">
          <div>
            <div className="text-sm font-medium text-white">Accent Border Glow</div>
            <div className="text-xs text-[#9EA6B5]">
              Tint card border and ambient shadow with your accent color
            </div>
          </div>
          <input
            type="checkbox"
            checked={profile.cardBorderGlow}
            onChange={(e) => onChange({ cardBorderGlow: e.target.checked })}
            className="h-4 w-4 accent-[#168BFF]"
          />
        </label>
      </div>

      {/* Atmospheric Profile Effects */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
        <h2 className="text-sm font-semibold text-white">Profile Effects</h2>
        <p className="mt-1 text-xs text-[#9EA6B5]">
          Real-time atmospheric particle and texture overlays rendered across your profile.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {PROFILE_EFFECTS.map((ef) => {
            const active = profile.profileEffect === ef.id;
            return (
              <button
                key={ef.id}
                type="button"
                onClick={() => onChange({ profileEffect: ef.id })}
                className={`rounded-lg border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-[#168BFF] bg-[#168BFF]/10'
                    : 'border-white/[0.08] bg-[#080808] hover:border-white/20'
                }`}
              >
                <div className="text-sm font-medium text-white">{ef.name}</div>
                <div className="mt-1 text-xs text-[#9EA6B5]">{ef.description}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Click-to-Enter Screen */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-white">Click-to-Enter Screen</div>
            <div className="text-xs text-[#9EA6B5]">
              Show an atmospheric splash overlay before revealing your profile and starting music
            </div>
          </div>
          <input
            type="checkbox"
            checked={profile.clickToEnter}
            onChange={(e) => onChange({ clickToEnter: e.target.checked })}
            className="h-4 w-4 accent-[#168BFF]"
          />
        </label>

        {profile.clickToEnter && (
          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Enter Prompt Text</label>
            <input
              type="text"
              maxLength={64}
              value={profile.enterText}
              onChange={(e) => onChange({ enterText: e.target.value })}
              placeholder="Click to enter"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#168BFF] focus:outline-none"
            />
          </div>
        )}
      </div>
    </div>
  );
}
