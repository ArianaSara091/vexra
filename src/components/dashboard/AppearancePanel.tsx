import React from 'react';

const WINTER_WONDERLAND_CSS = "/* VEXRA Winter Wonderland profile theme */\n.vexra-profile-root {\n  background: radial-gradient(ellipse at 18% 12%, rgba(114,204,244,.24), transparent 38%), radial-gradient(ellipse at 82% 78%, rgba(181,226,255,.16), transparent 42%), linear-gradient(145deg,#071522 0%,#102d43 48%,#07121e 100%) !important;\n}\n.vexra-profile-root::after {\n  content:\"\"; position:absolute; inset:0; z-index:15; pointer-events:none; opacity:.46;\n  background-image: radial-gradient(2px 2px at 12% 18%,rgba(255,255,255,.95) 50%,transparent 100%), radial-gradient(3px 3px at 34% 72%,rgba(211,241,255,.85) 50%,transparent 100%), radial-gradient(2px 2px at 68% 28%,rgba(255,255,255,.9) 50%,transparent 100%), radial-gradient(2px 2px at 88% 62%,rgba(211,241,255,.8) 50%,transparent 100%), radial-gradient(1.5px 1.5px at 52% 46%,rgba(255,255,255,.8) 50%,transparent 100%);\n  background-size:260px 260px;\n}\n.vexra-profile-root .relative.z-20 > div > div {\n  border-color:rgba(180,229,255,.38) !important;\n  background:linear-gradient(145deg,rgba(12,35,52,.88),rgba(7,23,36,.90)) !important;\n  box-shadow:0 24px 70px rgba(0,0,0,.48),0 0 38px rgba(104,194,238,.16),inset 0 1px 0 rgba(255,255,255,.12) !important;\n}\n.vexra-profile-root h1 { text-shadow:0 0 24px rgba(125,211,252,.38); }\n.vexra-profile-root a.group.flex.min-h-\\\\[52px\\\\] {\n  border-color:rgba(173,224,255,.34) !important;\n  background:linear-gradient(135deg,rgba(140,207,240,.20),rgba(19,57,79,.58)) !important;\n  box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 8px 24px rgba(0,0,0,.18); backdrop-filter:blur(14px);\n}\n.vexra-profile-root a.rounded-full { border-color:rgba(190,231,255,.4) !important; background:rgba(128,198,232,.13) !important; }\n@media (prefers-reduced-motion:no-preference) {\n .vexra-profile-root::after { animation:vexra-winter-drift 24s linear infinite; }\n @keyframes vexra-winter-drift { from { background-position:0 0; } to { background-position:0 260px; } }\n}";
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
          <button type="button" onClick={() => onChange({ customCss: '' })} aria-pressed={!profile.customCss} className={'rounded-xl border p-4 text-left transition ' + (!profile.customCss ? 'border-[#8bdcff] bg-[#8bdcff]/10' : 'border-white/10 bg-[#080808] hover:border-white/25')}>
            <div className="mb-3 h-12 rounded-lg border border-white/10 bg-gradient-to-br from-[#171b22] to-[#08090d]" />
            <div className="text-sm font-medium text-white">Original</div>
            <div className="mt-1 text-xs text-[#9EA6B5]">Keep your current profile styling.</div>
          </button>
          <button type="button" onClick={() => onChange({ customCss: WINTER_WONDERLAND_CSS })} aria-pressed={profile.customCss === WINTER_WONDERLAND_CSS} className={'rounded-xl border p-4 text-left transition ' + (profile.customCss === WINTER_WONDERLAND_CSS ? 'border-[#8bdcff] bg-[#8bdcff]/10' : 'border-white/10 bg-[#080808] hover:border-white/25')}>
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
            checked={Boolean(profile.customCss?.includes('/* VEXRA_INTRO_WARNING */'))}
            onChange={(e) => {
              const current = profile.customCss || '';
              const next = e.target.checked
                ? (current.includes('/* VEXRA_INTRO_WARNING */') ? current : [current.trim(), '/* VEXRA_INTRO_WARNING */'].filter(Boolean).join('\\n'))
                : current.replace('/* VEXRA_INTRO_WARNING */', '').trim();
              onChange({ customCss: next });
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
