import React from 'react';
import { Crown, Lock } from 'lucide-react';
import { ACCENT_SWATCHES, PROFILE_EFFECTS, PROFILE_FONTS, ProfileConfig } from '../../types/vexra';

const WINTER_THEME_MARKER = '/* VEXRA_WINTER_WONDERLAND */';
const LOOK_MARKERS = { rain: '/* VEXRA_LOOK_RAIN_OFF */', badges: '/* VEXRA_LOOK_BADGES_OFF */', music: '/* VEXRA_LOOK_MUSIC_OFF */', crimson: '/* VEXRA_LOOK_CRIMSON */' } as const;
function toggleLookMarker(css: string | undefined, marker: string, enabled: boolean): string { const clean = (css || '').split(marker).join('').trim(); return enabled ? clean : [clean, marker].filter(Boolean).join('\n'); }

const INTRO_WARNING_MARKER = '/* VEXRA_INTRO_WARNING */';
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
const PREMIUM_LAYOUTS = new Set<CardLayout>(['neon', 'glass', 'luxury', 'sunset', 'holographic', 'ruby']);
const CARD_LAYOUT_PATTERN = /\/\* VEXRA_CARD_LAYOUT_(?:POSTER|SPLIT|CENTERED|ADDRESS|MINIMAL|NEON|GLASS|WIDE|FOCUS|LUXURY|AURORA|SUNSET|MIDNIGHT|CARBON|HOLOGRAPHIC|RUBY) \*\//g;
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
function selectedCardLayout(css: string | undefined): CardLayout {
  return (Object.keys(CARD_LAYOUT_MARKERS) as CardLayout[]).find((key) => css?.includes(CARD_LAYOUT_MARKERS[key])) || 'poster';
}
function selectCardLayout(css: string | undefined, layout: CardLayout): string {
  const withoutThemes = (css || '').replace(CARD_LAYOUT_PATTERN, '').split(WINTER_THEME_MARKER).join('').trim();
  return [CARD_LAYOUT_MARKERS[layout], withoutThemes].filter(Boolean).join('\n');
}
function selectWinterTheme(css: string | undefined, winter: boolean): string {
  const withoutCard = (css || '').replace(CARD_LAYOUT_PATTERN, '').split(WINTER_THEME_MARKER).join('').trim();
  return [winter ? WINTER_THEME_MARKER : '', withoutCard].filter(Boolean).join('\n');
}
function updateAppearanceMarkers(
  customCss: string | undefined,
  updates: { winter?: boolean; intro?: boolean }
): string {
  let next = customCss || '';
  const apply = (marker: string, enabled: boolean) => {
    const present = next.includes(marker);
    if (enabled && !present) {
      next = `${next.trimEnd()}${next.trim() ? '\n' : ''}${marker}`;
    } else if (!enabled && present) {
      next = next.split(marker).join('').replace(/\n{3,}/g, '\n\n').trim();
    }
  };
  if (typeof updates.winter === 'boolean') apply(WINTER_THEME_MARKER, updates.winter);
  if (typeof updates.intro === 'boolean') apply(INTRO_WARNING_MARKER, updates.intro);
  return next;
}

interface Props {
  profile: ProfileConfig;
  onChange: (patch: Partial<ProfileConfig>) => void;
  hasPremium: boolean;
}

export function AppearancePanel({ profile, onChange, hasPremium }: Props) {
  return (
    <div className="space-y-6">
      {/* Profile Experience */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <div><h2 className="text-sm font-semibold text-white">Profile Experience</h2><p className="mt-1 text-xs text-[#9EA6B5]">Choose which visual elements appear on your public profile.</p></div>
        {([{ key: 'rain', title: 'Rain Effect', desc: 'Animated rain overlay across your profile.' }, { key: 'badges', title: 'Badge Showcase', desc: 'Display earned badges beside your profile name.' }, { key: 'music', title: 'Premium Music Player Style', desc: 'Enhanced music player layout and controls.' }] as const).map((item) => {
          const marker = LOOK_MARKERS[item.key];
          const enabled = !(profile.customCss || '').includes(marker);
          return (
            <button key={item.key} type="button" aria-pressed={enabled} onClick={() => onChange({ customCss: toggleLookMarker(profile.customCss, marker, !enabled) })} className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-lg border border-white/[0.08] bg-black/20 p-4 text-left transition-colors hover:border-[#8bdcff]/50 active:bg-white/[0.06]">
              <span><span className="block text-base font-medium text-white">{item.title}</span><span className="mt-1 block text-sm text-[#9EA6B5]">{item.desc}</span></span>
              <span aria-hidden="true" className={'relative h-7 w-12 shrink-0 rounded-full transition-colors ' + (enabled ? 'bg-[#168BFF]' : 'bg-[#3A3D45]')}><span className={'absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ' + (enabled ? 'translate-x-6' : 'translate-x-1')} /></span>
            </button>
          );
        })}
        <div className="rounded-lg border border-rose-400/20 bg-rose-500/[0.04] p-3">
          {(() => {
            const enabled = (profile.customCss || '').includes(LOOK_MARKERS.crimson);
            const locked = !hasPremium;
            return <>
              <button type="button" aria-pressed={enabled} disabled={locked} onClick={() => onChange({ customCss: toggleLookMarker(profile.customCss, LOOK_MARKERS.crimson, !enabled) })} className="flex w-full items-center justify-between gap-4 text-left disabled:cursor-not-allowed disabled:opacity-60">
                <span><span className="flex items-center gap-2 text-base font-semibold text-white">Crimson Glow <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/25 bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold text-amber-200"><Crown size={10}/> PREMIUM</span></span><span className="mt-1 block text-sm text-[#9EA6B5]">Animated crimson lighting and glass styling.</span></span>
                <span aria-hidden="true" className={'relative h-7 w-12 shrink-0 rounded-full transition-colors ' + (enabled ? 'bg-rose-500' : 'bg-[#3A3D45]')}><span className={'absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ' + (enabled ? 'translate-x-6' : 'translate-x-1')} /></span>
              </button>
              {locked && <p className="mt-2 text-[11px] text-amber-200/80">Premium subscription required to enable Crimson Glow.</p>}
            </>;
          })()}
        </div>
      </section>
      {/* Profile Themes */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <div><h2 className="text-sm font-semibold text-white">Profile Themes</h2><p className="mt-1 text-xs text-[#9EA6B5]">Color themes for your public profile card. Choose the card layout separately below.</p></div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {([
            { id: 'original', title: 'Original', desc: 'Keep your current profile colors.', swatch: 'from-[#171b22] to-[#08090d]', colors: ['#171B22', '#08090D'] },
            { id: 'winter', title: 'Winter Wonderland', desc: 'Icy blue glass and frosted highlights.', swatch: 'from-[#071522] via-[#17415b] to-[#8bdcff]', colors: ['#071522', '#17415B', '#8BDCFF'] },
            { id: 'aurora', title: 'Aurora Gradient', desc: 'Teal and violet atmospheric colors.', swatch: 'from-teal-500/60 via-cyan-500/40 to-violet-600/70', colors: ['#14B8A6', '#06B6D4', '#7C3AED'] },
            { id: 'sunset', title: 'Sunset Gradient', desc: 'Warm coral, rose and amber colors.', swatch: 'from-rose-500/70 via-orange-400/60 to-amber-300/70', colors: ['#F43F5E', '#FB923C', '#FCD34D'], premium: true },
            { id: 'midnight', title: 'Midnight', desc: 'Deep navy with cool blue highlights.', swatch: 'from-[#071426] to-[#183c68]', colors: ['#071426', '#183C68'] },
            { id: 'carbon', title: 'Carbon', desc: 'Graphite surfaces and monochrome details.', swatch: 'from-[#111318] to-[#555b66]', colors: ['#111318', '#555B66'] },
            { id: 'holographic', title: 'Holographic', desc: 'Iridescent violet, cyan and gold.', swatch: 'from-fuchsia-500/70 via-cyan-400/60 to-amber-300/70', colors: ['#D946EF', '#22D3EE', '#FCD34D'], premium: true },
            { id: 'ruby', title: 'Ruby', desc: 'Deep crimson with polished red highlights.', swatch: 'from-red-800/80 via-rose-600/50 to-black', colors: ['#991B1B', '#E11D48', '#000000'], premium: true },
          ] as const).map((theme) => {
            const marker = theme.id === 'winter' ? WINTER_THEME_MARKER : theme.id === 'original' ? '' : `/* VEXRA_PROFILE_THEME_${theme.id.toUpperCase()} */`;
            const active = marker ? profile.customCss?.includes(marker) : !profile.customCss?.includes(WINTER_THEME_MARKER) && !/VEXRA_PROFILE_THEME_(AURORA|SUNSET|MIDNIGHT|CARBON|HOLOGRAPHIC|RUBY)/.test(profile.customCss || '');
            const locked = Boolean('premium' in theme && theme.premium && !hasPremium);
            return <button key={theme.id} type="button" disabled={locked} onClick={() => { const clean = (profile.customCss || '').replace(/\/\* VEXRA_PROFILE_THEME_(?:AURORA|SUNSET|MIDNIGHT|CARBON|HOLOGRAPHIC|RUBY) \*\//g, '').split(WINTER_THEME_MARKER).join('').trim(); onChange({ customCss: [marker, clean].filter(Boolean).join('\n') }); }} aria-pressed={active} className={'rounded-xl border p-4 text-left transition ' + (active ? 'border-[#8bdcff] bg-[#8bdcff]/10' : locked ? 'border-amber-300/20 bg-[#080808] opacity-70 cursor-not-allowed' : 'border-white/10 bg-[#080808] hover:border-white/25')}>
              <div
                aria-hidden="true"
                className="mb-3 h-12 w-full rounded-lg border border-white/15"
                style={{
                  background: `linear-gradient(110deg, ${theme.colors.join(', ')})`,
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,.12)',
                }}
              />
              <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium text-white">{theme.title}</span>{'premium' in theme && theme.premium && <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/25 bg-amber-300/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200">{locked ? <Lock size={10} /> : <Crown size={10} />} PREMIUM</span>}</div>
              <div className="mt-1 text-xs text-[#9EA6B5]">{theme.desc}</div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {theme.colors.map((color) => (
                  <span key={color} className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-1">
                    <span className="h-3 w-3 rounded-full border border-white/20" style={{ backgroundColor: color }} />
                    <span className="font-mono text-[10px] text-[#AEB7C5]">{color}</span>
                  </span>
                ))}
              </div>
            </button>;
          })}
        </div>
      </section>
      {/* Profile Backgrounds */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-white">Profile Backgrounds</h2>
          <p className="mt-1 text-xs text-[#9EA6B5]">Choose an aesthetic image background for your public profile. This works independently from your Profile Theme and Card layout.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {([
            { id: 'none', title: 'No Background', desc: 'Keep it clean', url: '' },
            { id: 'night-city', title: 'Night City', desc: 'Moody city lights', url: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1400&q=85' },
            { id: 'pink-dream', title: 'Pink Dream', desc: 'Soft-focus pink flower close-up', url: 'https://images.unsplash.com/photo-1769867360185-0f91f999d571?auto=format&fit=crop&w=1400&q=85' },
            { id: 'blue-ocean', title: 'Blue Ocean', desc: 'Calm deep blue', url: 'https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1400&q=85' },
            { id: 'dark-forest', title: 'Dark Forest', desc: 'Quiet nature mood', url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1400&q=85' },
            { id: 'lavender', title: 'Lavender Sky', desc: 'Blooming lavender fields', url: 'https://images.unsplash.com/photo-1757022028863-bd01b16aadf2?auto=format&fit=crop&w=1400&q=85' },
            { id: 'mountains', title: 'Mountain Haze', desc: 'Soft scenic landscape', url: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1400&q=85' },
            { id: 'minimal', title: 'Minimal Beige', desc: 'Minimal beige paper texture', url: 'https://images.unsplash.com/photo-1757358678423-32b41ada97ad?auto=format&fit=crop&w=1400&q=85' },
            { id: 'winter-night', title: 'Winter Night', desc: 'Snowy blue atmosphere', url: 'https://images.unsplash.com/photo-1418985991508-e47386d96a71?auto=format&fit=crop&w=1400&q=85' },
            { id: 'luxury-auto', title: 'Luxury Auto', desc: 'Clean automotive aesthetic', url: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1400&q=85' },
            { id: 'night-drive', title: 'Night Drive', desc: 'Cinematic car photography', url: 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1400&q=85' },
            { id: 'city-lifestyle', title: 'City Lifestyle', desc: 'Modern downtown atmosphere', url: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1400&q=85' },
            { id: 'urban-noir', title: 'Urban Noir', desc: 'Dark cinematic city aesthetic', url: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1400&q=85' },
          ] as const).map((background) => {
            const active = background.id === 'none'
              ? profile.backgroundType === 'none' || !profile.backgroundUrl
              : profile.backgroundType === 'image' && profile.backgroundUrl === background.url;
            return (
              <button
                key={background.id}
                type="button"
                onClick={() => onChange({
                  backgroundType: background.id === 'none' ? 'none' : 'image',
                  backgroundUrl: background.url,
                  backgroundBlur: background.id === 'none' ? profile.backgroundBlur : 0,
                })}
                aria-pressed={active}
                className={'group overflow-hidden rounded-xl border text-left transition ' + (active ? 'border-[#8bdcff] bg-[#8bdcff]/10 ring-1 ring-[#8bdcff]/40' : 'border-white/10 bg-[#080808] hover:border-white/30')}
              >
                <div className="relative h-24 overflow-hidden bg-gradient-to-br from-slate-800 to-slate-950 sm:h-28">
                  {background.url ? (
                    <img src={background.url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                  ) : (
                    <div className="h-full w-full bg-[radial-gradient(ellipse_at_top_left,#26384b,#08090d_70%)]" />
                  )}
                  {active && <span className="absolute right-2 top-2 rounded-full bg-[#8bdcff] px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-[#071522]">Selected</span>}
                </div>
                <div className="p-2.5">
                  <div className="text-xs font-semibold text-white">{background.title}</div>
                  <div className="mt-0.5 text-[10px] text-[#9EA6B5]">{background.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
          <div>
            <div className="text-xs font-medium text-[#C4C9D4]">Background Blur</div>
            <div className="text-[11px] text-[#9EA6B5]">Adjust how soft the image appears.</div>
          </div>
          <span className="font-mono-tabular text-xs text-white">{profile.backgroundBlur}px</span>
        </div>
        <input type="range" min={0} max={24} value={profile.backgroundBlur} onChange={(e) => onChange({ backgroundBlur: Number(e.target.value) })} className="w-full accent-[#8bdcff]" />
      </section>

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

      {/* Profile Typography */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-white">Profile Fonts</h2>
          <p className="mt-1 text-xs text-[#9EA6B5]">Every font is loaded and can be previewed before you select it. Your choice applies across the entire public profile.</p>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {PROFILE_FONTS.map((font) => {
            const active = (profile.fontFamily || 'Outfit') === font.name;
            return (
              <button
                key={font.name}
                type="button"
                onClick={() => onChange({ fontFamily: font.name })}
                aria-pressed={active}
                className={'rounded-xl border p-3 text-left transition-colors ' + (active ? 'border-[#8bdcff] bg-[#8bdcff]/10 ring-1 ring-[#8bdcff]/30' : 'border-white/[0.08] bg-[#080808] hover:border-white/20')}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">{font.label}</span>
                  {active && <span className="rounded-full bg-[#8bdcff] px-2 py-0.5 text-[9px] font-bold uppercase text-[#071522]">Selected</span>}
                </div>
                <div className="mt-2 truncate text-xl text-white" style={{ fontFamily: "'"+font.name+"', sans-serif" }}>
                  Aa Bb Cc 123
                </div>
                <div className="mt-1 text-[10px] text-[#9EA6B5]">{font.style}</div>
              </button>
            );
          })}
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
