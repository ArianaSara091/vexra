import React, { useMemo, useState } from 'react';
import { Check, Eye, Heart, Search, Sparkles, Upload } from 'lucide-react';
import { api } from '../../lib/api';
import type { ProfileConfig } from '../../types/vexra';

interface Props {
  onApply: (patch: Partial<ProfileConfig>) => void;
}

const TEMPLATES = [
  { id: 'midnight', name: 'Midnight', creator: 'Vexra Studio', category: 'Dark', tags: ['dark', 'minimal'], accent: '#A855F7', background: 'radial-gradient(circle at 75% 20%, #48215d, transparent 38%), linear-gradient(135deg,#09070d,#17101d)', effect: 'starfield' as const, radius: 24, opacity: 76, blur: 18, font: 'Outfit', description: 'A deep black canvas with violet light and subtle stars.' },
  { id: 'crimson', name: 'Crimson Edge', creator: 'Vexra Studio', category: 'Dark', tags: ['red', 'bold'], accent: '#F0445E', background: 'radial-gradient(circle at 80% 10%, #641b2b, transparent 42%), linear-gradient(135deg,#090809,#1c1014)', effect: 'embers' as const, radius: 18, opacity: 82, blur: 14, font: 'Syne', description: 'Sharp red accents with a dramatic, high-contrast finish.' },
  { id: 'arctic', name: 'Arctic Glass', creator: 'Vexra Studio', category: 'Minimal', tags: ['blue', 'clean'], accent: '#60A5FA', background: 'radial-gradient(circle at 20% 15%, #173d61, transparent 44%), linear-gradient(135deg,#071019,#101a27)', effect: 'snow' as const, radius: 28, opacity: 58, blur: 24, font: 'Plus Jakarta Sans', description: 'Cool blue glass, soft blur and a calm atmosphere.' },
  { id: 'emerald', name: 'Emerald', creator: 'Vexra Studio', category: 'Creator', tags: ['green', 'creator'], accent: '#34D399', background: 'radial-gradient(circle at 80% 20%, #14513f, transparent 42%), linear-gradient(135deg,#07100d,#10221b)', effect: 'none' as const, radius: 20, opacity: 78, blur: 16, font: 'Outfit', description: 'A polished creator look with fresh emerald highlights.' },
  { id: 'mono', name: 'Monochrome', creator: 'Vexra Studio', category: 'Minimal', tags: ['black', 'white'], accent: '#E5E7EB', background: 'radial-gradient(circle at 50% 0%, #3b3b3b, transparent 45%), linear-gradient(135deg,#080808,#171717)', effect: 'scanlines' as const, radius: 14, opacity: 88, blur: 10, font: 'JetBrains Mono', description: 'A restrained grayscale layout with crisp typography.' },
  { id: 'sunset', name: 'Afterglow', creator: 'Vexra Studio', category: 'Creator', tags: ['orange', 'warm'], accent: '#FB923C', background: 'radial-gradient(circle at 80% 15%, #74351d, transparent 42%), linear-gradient(135deg,#120b0a,#24130f)', effect: 'embers' as const, radius: 22, opacity: 72, blur: 20, font: 'Cormorant Garamond', description: 'Warm sunset tones and a softer editorial style.' },
];

const FILTERS = ['All', 'Trending', 'Dark', 'Minimal', 'Creator'] as const;

export function TemplatesPanel({ onApply }: Props) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Trending');
  const [search, setSearch] = useState('');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [applied, setApplied] = useState('');
  const [preview, setPreview] = useState<(typeof TEMPLATES)[number] | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [submitTitle, setSubmitTitle] = useState('');
  const [submitDescription, setSubmitDescription] = useState('');
  const [submitCss, setSubmitCss] = useState('');
  const [myTemplates, setMyTemplates] = useState<Array<{id:string;title:string;description:string;createdAt:string;customCss:string}>>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState('');

  const loadMyTemplates = async () => {
    setTemplatesLoading(true);
    try { const result = await api.getShowcaseTemplates(); setMyTemplates(result.templates || []); }
    catch (error) { setSubmitFeedback(error instanceof Error ? error.message : 'Could not load your templates.'); }
    finally { setTemplatesLoading(false); }
  };

  React.useEffect(() => { void loadMyTemplates(); }, []);

  const visible = useMemo(() => TEMPLATES.filter((template) => {
    const matchesFilter = filter === 'All' || filter === 'Trending' || template.category === filter;
    const matchesSearch = `${template.name} ${template.category} ${template.tags.join(' ')}`.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  }), [filter, search]);

  const applyTemplate = (template: (typeof TEMPLATES)[number]) => {
    onApply({
      accentColor: template.accent,
      backgroundUrl: '',
      backgroundType: 'none',
      backgroundBlur: 0,
      backgroundOpacity: 100,
      profileEffect: template.effect,
      cardOpacity: template.opacity,
      cardBlur: template.blur,
      cardRadius: template.radius,
      cardBorderGlow: true,
      fontFamily: template.font,
      layoutAlign: 'center',
      cursorPreset: 'default',
      cursorTrail: false,
    });
    setApplied(template.id);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-white"><Sparkles className="h-4 w-4 text-[#B78BFF]" /> Template Gallery</div>
          <p className="mt-1 text-xs text-[#929BAD]">Explore ready-made looks and apply one to your profile.</p>
        </div>
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#697386]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search templates..." className="w-full rounded-xl border border-white/10 bg-[#0F1116] py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-[#657084] focus:border-[#168BFF]/50" />
        </div>
      </div>

      <section className="rounded-2xl border border-[#8B45A5]/30 bg-[#48234F]/15 p-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-white"><Upload className="h-4 w-4 text-[#C9A3FF]" /> Share your own template</div>
          <p className="mt-1 text-xs leading-5 text-[#A7AFBE]">Publish your saved profile design to the community Showcase so others can use it.</p>
        </div>
        <button type="button" onClick={() => { setSubmitOpen(v => !v); setSubmitFeedback(''); }} className="mt-3 shrink-0 rounded-full bg-[#8B45A5] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#A45FC0] sm:mt-0">{submitOpen ? 'Close' : 'Submit Template'}</button>
      </section>
      {submitOpen && <form onSubmit={async (e) => {
        e.preventDefault(); setSubmitBusy(true); setSubmitFeedback('');
        try {
          await api.publishShowcaseTemplate(submitTitle, submitDescription, submitCss);
          setSubmitTitle(''); setSubmitDescription(''); setSubmitCss('');
          await loadMyTemplates();
          setSubmitFeedback('Template saved. It is now listed in My Templates.');
        } catch (error) {
          setSubmitFeedback(error instanceof Error ? error.message : 'Could not publish template.');
        } finally { setSubmitBusy(false); }
      }} className="space-y-3 rounded-2xl border border-white/10 bg-[#0F1116] p-4">
        <label className="block text-xs text-[#A7AFBE]">Template name
          <input required maxLength={60} value={submitTitle} onChange={e => setSubmitTitle(e.target.value)} placeholder="My profile design" className="mt-1 w-full rounded-lg border border-white/10 bg-[#080A0F] px-3 py-2.5 text-sm text-white outline-none focus:border-[#8B45A5]" />
        </label>
        <label className="block text-xs text-[#A7AFBE]">Description
          <textarea maxLength={240} value={submitDescription} onChange={e => setSubmitDescription(e.target.value)} placeholder="Describe your template..." rows={3} className="mt-1 w-full resize-y rounded-lg border border-white/10 bg-[#080A0F] px-3 py-2.5 text-sm text-white outline-none focus:border-[#8B45A5]" />
        </label>
        <label className="block text-xs text-[#A7AFBE]">Custom CSS
          <textarea value={submitCss} onChange={e => setSubmitCss(e.target.value)} maxLength={12000} rows={8} spellCheck={false} placeholder={'.profile-card {\n  border-radius: 24px;\n  box-shadow: 0 0 30px #8b45a5;\n}'} className="mt-1 w-full resize-y rounded-lg border border-white/10 bg-[#080A0F] px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-[#8B45A5]" />
        </label>
        <p className="text-[11px] leading-5 text-[#929BAD]">Supports regular CSS, @media and @keyframes. Selectors are scoped to your profile; external imports, URLs and scripts are blocked.</p>
        <button disabled={submitBusy || !submitTitle.trim()} className="rounded-full bg-[#8B45A5] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40">{submitBusy ? 'Publishing…' : 'Publish to Showcase'}</button>
        {submitFeedback && <p role="status" className="text-xs text-[#B9C1CF]">{submitFeedback}</p>}
      </form>}

      <section className="space-y-3">
        <div className="flex items-center justify-between"><div><h3 className="text-sm font-semibold text-white">My Templates</h3><p className="text-xs text-[#929BAD]">Your saved community templates.</p></div><button type="button" onClick={() => void loadMyTemplates()} className="text-xs text-[#C9A3FF]">Refresh</button></div>
        {templatesLoading ? <p className="text-xs text-[#929BAD]">Loading templates…</p> : myTemplates.length === 0 ? <p className="rounded-xl border border-white/10 bg-[#0F1116] p-4 text-xs text-[#929BAD]">You have not saved any templates yet.</p> : <div className="grid gap-3 md:grid-cols-2">{myTemplates.map(item => <article key={item.id} className="rounded-xl border border-white/10 bg-[#0F1116] p-4"><h4 className="text-sm font-semibold text-white">{item.title}</h4><p className="mt-1 text-xs text-[#929BAD]">{item.description || 'No description'}</p><p className="mt-2 text-[10px] text-[#778195]">{item.customCss ? 'Custom CSS included' : 'Profile settings snapshot'}</p><div className="mt-3 flex gap-2"><button type="button" onClick={async()=>{try{await api.useShowcaseTemplate(item.id);setApplied(item.id);setSubmitFeedback('Template applied. Save & Publish to keep the changes.');}catch(e){setSubmitFeedback(e instanceof Error?e.message:'Could not apply template.');}}} className="rounded-full bg-[#48234F] px-3 py-2 text-xs text-white">Use Template</button><button type="button" onClick={async()=>{try{await api.deleteShowcaseTemplate(item.id);await loadMyTemplates();}catch(e){setSubmitFeedback(e instanceof Error?e.message:'Could not delete template.');}}} className="rounded-full border border-red-400/30 px-3 py-2 text-xs text-red-300">Delete</button></div></article>)}</div>}
      </section>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((item) => <button key={item} type="button" onClick={() => setFilter(item)} className={`shrink-0 rounded-full border px-4 py-2 text-xs transition-colors ${filter === item ? 'border-[#8B45A5] bg-[#48234F] text-white' : 'border-white/10 bg-white/[0.03] text-[#A7AFBE] hover:bg-white/[0.07]'}`}>{item}</button>)}
      </div>

      {applied && <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-4 py-3 text-xs text-emerald-300"><Check className="h-4 w-4" /> Template applied. Review your live preview, then select Save &amp; Publish.</div>}

      {visible.length === 0 ? <div className="rounded-2xl border border-white/[0.08] bg-[#0F1116] p-10 text-center text-sm text-[#929BAD]">No templates match your search.</div> : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {visible.map((template) => (
            <article key={template.id} className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0F1116] transition-colors hover:border-white/20">
              <div className="relative flex h-48 items-center justify-center overflow-hidden p-6" style={{ background: template.background }}>
                <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(#ffffff 0.7px, transparent 0.7px)', backgroundSize: '22px 22px' }} />
                <div className="relative w-full max-w-[250px] rounded-2xl border border-white/20 bg-black/35 p-4 text-center shadow-2xl backdrop-blur-md" style={{ borderRadius: template.radius }}>
                  <div className="mx-auto mb-2 h-10 w-10 rounded-full border border-white/30 bg-white/15" />
                  <div className="text-sm font-semibold text-white">Your Name</div>
                  <div className="mt-1 text-[10px] text-white/60">your bio goes here</div>
                  <div className="mt-3 flex justify-center gap-2"><span className="h-2 w-12 rounded-full" style={{ backgroundColor: template.accent }} /><span className="h-2 w-8 rounded-full bg-white/35" /><span className="h-2 w-8 rounded-full bg-white/20" /></div>
                </div>
                <button type="button" aria-label={favorites.includes(template.id) ? 'Remove from favorites' : 'Add to favorites'} onClick={() => setFavorites((current) => current.includes(template.id) ? current.filter((id) => id !== template.id) : [...current, template.id])} className="absolute right-3 top-3 rounded-full border border-white/15 bg-black/35 p-2 text-amber-300 backdrop-blur"><Heart className={`h-4 w-4 ${favorites.includes(template.id) ? 'fill-current' : ''}`} /></button>
              </div>
              <div className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3"><div><h3 className="text-base font-semibold text-white">{template.name}</h3><p className="mt-0.5 text-xs text-[#7F899B]">by {template.creator}</p></div><span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[10px] text-[#B9C1CF]">{template.category}</span></div>
                <p className="text-xs leading-relaxed text-[#A0A9B8]">{template.description}</p>
                <div className="flex flex-wrap gap-1.5">{template.tags.map((tag) => <span key={tag} className="rounded-full bg-[#48234F]/70 px-2.5 py-1 text-[10px] text-[#E8C9F1]">{tag}</span>)}</div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => applyTemplate(template)} className="flex-1 rounded-full border border-[#8B45A5] bg-[#48234F] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#60316A]">{applied === template.id ? 'Applied' : 'Use Template'}</button>
                  <button type="button" aria-label={`Preview ${template.name}`} onClick={() => setPreview(template)} className="rounded-full border border-white/10 p-2.5 text-[#C8CED8] hover:bg-white/[0.06]"><Eye className="h-4 w-4" /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {preview && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" onClick={() => setPreview(null)}><div role="dialog" aria-modal="true" aria-label={`${preview.name} template preview`} className="w-full max-w-md rounded-2xl border border-white/15 bg-[#101116] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}><div className="mb-4 flex items-center justify-between"><div><h3 className="font-semibold text-white">{preview.name}</h3><p className="text-xs text-[#929BAD]">Template preview</p></div><button type="button" onClick={() => setPreview(null)} className="rounded-lg px-3 py-1.5 text-xs text-[#AAB2C0] hover:bg-white/[0.06]">Close</button></div><div className="flex h-56 items-center justify-center rounded-xl p-5" style={{ background: preview.background }}><div className="w-full rounded-2xl border border-white/20 bg-black/40 p-6 text-center backdrop-blur-lg" style={{ borderRadius: preview.radius }}><div className="mx-auto mb-3 h-14 w-14 rounded-full bg-white/20" /><div className="font-semibold text-white">Your Name</div><div className="mt-1 text-xs text-white/65">Your profile, your style.</div><div className="mx-auto mt-4 h-1.5 w-20 rounded-full" style={{ background: preview.accent }} /></div></div><button type="button" onClick={() => { applyTemplate(preview); setPreview(null); }} className="mt-4 w-full rounded-full bg-[#48234F] px-4 py-3 text-sm font-medium text-white hover:bg-[#60316A]">Use this template</button></div></div>}
    </div>
  );
}
