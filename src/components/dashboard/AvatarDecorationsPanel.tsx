import React, { useEffect, useMemo, useState } from 'react';
import { Check, Coins, Crown, Search, Sparkles, Upload, X, Ticket, Flower2, Snowflake, Ghost, Heart, MoonStar, Leaf, Gift, Gamepad2, Music, PawPrint, Flame, Cherry, Star, Cat } from 'lucide-react';
import { api, resolveMediaUrl } from '../../lib/api';

type DecorationItem = {
  id: string; name: string; description: string; imageUrl: string; category: string; collectionName: string; collectionDescription: string; collectionBadge: string; collectionBackground: string;
  priceTokens: number; sortOrder: number; owned: number; equipped: number;
};
type ShopData = { balance: number; equippedUrl: string; items: DecorationItem[] };

const CATEGORY_ORDER = [
  'Seasonal & Holidays',
  'Gaming',
  'Anime & TV',
  'Characters & Mascots',
  'Fantasy & Magic',
  'Sci-Fi & Tech',
  'Animals & Creatures',
  'Nature & Floral',
  'Food & Drink',
  'Aesthetic & Vibe',
];

export function AvatarDecorationsPanel({ avatarUrl, displayName, isOwner, onEquipped }: {
  avatarUrl: string; displayName: string; isOwner: boolean; onEquipped: (url: string) => void;
}) {
  const [data, setData] = useState<ShopData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [showOwned, setShowOwned] = useState(false);
  const [importText, setImportText] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);

  const refresh = async () => setData(await api.getAvatarDecorations());
  useEffect(() => {
    let active = true;
    api.getAvatarDecorations().then(result => { if (active) setData(result); })
      .catch(error => { if (active) setNotice(error instanceof Error ? error.message : 'Unable to load decorations.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const categories = useMemo(() => {
    const available = new Set((data?.items || []).map(item => item.category).filter(Boolean));
    const ordered = CATEGORY_ORDER.filter(item => available.has(item));
    const additional = Array.from(available).filter(item => !CATEGORY_ORDER.includes(item)).sort();
    return ['all', ...ordered, ...additional];
  }, [data]);
  const filtered = useMemo(() => (data?.items || []).filter(item =>
    (!showOwned || Boolean(item.owned)) &&
    (category === 'all' || item.category === category) &&
    `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase())
  ), [data, showOwned, category, query]);
  const collectionGroups = useMemo(() => {
    const groups = new Map<string, { name: string; description: string; badge: string; background: string; items: DecorationItem[] }>();
    for (const item of filtered) {
      const name = item.collectionName?.trim() || 'Other';
      const current = groups.get(name) || { name, description: item.collectionDescription || '', badge: item.collectionBadge || '', background: item.collectionBackground || '', items: [] };
      current.items.push(item);
      groups.set(name, current);
    }
    return Array.from(groups.values());
  }, [filtered]);

  const purchase = async (item: DecorationItem) => {
    setBusy(item.id); setNotice('');
    try {
      await api.buyAvatarDecoration(item.id);
      setNotice(`You purchased ${item.name}.`);
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Purchase failed.'); }
    finally { setBusy(''); }
  };
  const equip = async (item: DecorationItem) => {
    setBusy('equip:' + item.id); setNotice('');
    try {
      const result = await api.equipAvatarDecoration(item.id);
      onEquipped(result.avatarDecorationUrl);
      setNotice(`${item.name} equipped on your VEXRA avatar.`);
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not equip decoration.'); }
    finally { setBusy(''); }
  };
  const unequip = async () => {
    setBusy('unequip'); setNotice('');
    try {
      const result = await api.unequipAvatarDecoration();
      onEquipped(result.avatarDecorationUrl);
      setNotice('Avatar decoration removed.');
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not remove decoration.'); }
    finally { setBusy(''); }
  };
  const syncSourceCatalog = async () => {
    if (!rightsConfirmed) { setNotice('Confirm that you have permission to use and commercially redistribute the source assets.'); return; }
    setBusy('sync'); setNotice('');
    try {
      const result = await api.syncAvatarDecorationSource();
      setNotice(`Synced ${result.imported} decorations. Default price: ${result.defaultPriceTokens.toLocaleString()} Tokens.`);
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Source catalog sync failed.'); }
    finally { setBusy(''); }
  };
  const importCatalog = async () => {
    setNotice('');
    try {
      const parsed = JSON.parse(importText);
      const items = Array.isArray(parsed) ? parsed : parsed.items;
      if (!Array.isArray(items)) throw new Error('JSON must be an array or an object with an items array.');
      setBusy('import');
      const result = await api.importAvatarDecorations(items);
      setNotice(`Imported or updated ${result.imported} decorations.`);
      setImportText('');
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Catalog import failed.'); }
    finally { setBusy(''); }
  };
  const readImportFile = async (file?: File) => {
    if (!file) return;
    try { setImportText(await file.text()); setNotice(`Loaded ${file.name}. Review it, then import.`); }
    catch { setNotice('Could not read that JSON file.'); }
  };

  if (loading) return <div className="p-6 text-white/60">Loading avatar decorations…</div>;
  if (!data) return <div className="p-6 text-rose-300">{notice || 'Avatar Decorations are unavailable.'}</div>;

  return <div className="space-y-6 p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-[.2em] text-sky-300">VEXRA CUSTOMIZATION</p>
        <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold text-white"><Sparkles className="h-6 w-6 text-sky-300"/> Avatar Decorations</h2>
        <p className="mt-1 max-w-xl text-sm text-white/50">Collect decorations with VEXRA Tokens and equip them around your avatar.</p>
      </div>
      <div className="rounded-2xl border border-sky-400/20 bg-sky-400/[.07] px-5 py-3">
        <p className="flex items-center gap-2 text-xs text-sky-200/70"><Coins size={14}/> Token balance</p>
        <strong className="mt-1 block text-2xl text-white">{data.balance.toLocaleString()} <span className="text-sm font-medium text-sky-200">VEXRA</span></strong>
      </div>
    </div>

    <section className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/[.025] p-6">
      <div className="relative h-28 w-28 overflow-visible">
        <div className="absolute inset-0 overflow-hidden rounded-full border border-white/15 bg-[#151b26]">
          {avatarUrl ? <img src={resolveMediaUrl(avatarUrl)} alt="" className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center text-3xl font-bold text-white">{displayName.slice(0,1).toUpperCase()}</div>}
        </div>
        {data.equippedUrl && <img src={resolveMediaUrl(data.equippedUrl)} alt="" className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-[106%] w-[106%] -translate-x-1/2 -translate-y-1/2 object-contain object-center drop-shadow-[0_3px_5px_rgba(0,0,0,0.42)]"/>}
      </div>
      <div className="text-center"><p className="font-semibold text-white">{displayName || 'Your avatar'}</p><p className="text-xs text-white/45">{data.equippedUrl ? 'Decoration equipped' : 'No decoration equipped'}</p></div>
      {data.equippedUrl && <button onClick={() => void unequip()} disabled={!!busy} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/70 hover:bg-white/10 disabled:opacity-50">{busy === 'unequip' ? 'Removing…' : 'Remove decoration'}</button>}
    </section>

    {notice && <div className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-sm text-white/75">{notice}</div>}
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/35" size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search decorations…" className="h-11 w-full rounded-xl border border-white/10 bg-white/[.035] pl-9 pr-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-sky-300/50"/></div>
      <select value={category} onChange={e => setCategory(e.target.value)} className="h-11 rounded-xl border border-white/10 bg-[#111923] px-3 text-sm text-white">{categories.map(item => <option key={item} value={item}>{item === 'all' ? 'All categories' : item}</option>)}</select>
      <button onClick={() => setShowOwned(v => !v)} className={`h-11 rounded-xl border px-4 text-sm ${showOwned ? 'border-sky-300/40 bg-sky-300/10 text-sky-100' : 'border-white/10 text-white/65'}`}>{showOwned ? 'Showing owned' : 'My collection'}</button>
    </div>

    {collectionGroups.length ? <div className="space-y-8">
      {collectionGroups.map(group => <section key={group.name} className="space-y-3">
        <header className="relative isolate flex min-h-[190px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border border-white/15 px-5 py-8 text-center shadow-[0_18px_55px_rgba(0,0,0,0.22)] sm:min-h-[230px] sm:rounded-[2.5rem] sm:px-10"
          style={{ background: group.background || 'linear-gradient(110deg, #303fda 0%, #9140ed 100%)' }}>
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_78%_18%,rgba(255,255,255,.18),transparent_30%),linear-gradient(110deg,rgba(16,25,70,.12),rgba(255,255,255,.04))]"/>
          <div className="pointer-events-none absolute inset-0 -z-10 opacity-60" aria-hidden="true">
            <span className="absolute left-[8%] top-[24%] h-3 w-3 rotate-45 bg-white/45"/>
            <span className="absolute left-[18%] bottom-[20%] h-2 w-2 rotate-45 bg-white/60"/>
            <span className="absolute left-[42%] top-[12%] h-2 w-2 rotate-45 bg-white/50"/>
            <span className="absolute right-[34%] bottom-[14%] h-2 w-2 rotate-45 bg-white/70"/>
            <span className="absolute right-[18%] top-[22%] h-3 w-3 rotate-45 bg-white/45"/>
            <span className="absolute right-[43%] top-[48%] h-1.5 w-1.5 rounded-full bg-white/75"/>
            <span className="absolute left-[30%] top-[62%] h-1.5 w-1.5 rounded-full bg-white/55"/>
          </div>
          <Ticket className="absolute left-7 top-7 h-8 w-8 -rotate-12 text-white/80 drop-shadow sm:left-10 sm:top-9 sm:h-10 sm:w-10" strokeWidth={2.5}/>
          {group.badge && <span className="absolute left-16 top-7 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm sm:left-24 sm:top-9">{group.badge}</span>}
          <div className="pointer-events-none absolute -right-4 -top-4 -z-10 flex h-full w-[42%] items-center justify-center sm:w-[38%]" aria-hidden="true">
            {/halloween|spooky|hallow/i.test(group.name) ? <Ghost className="h-[78%] w-[78%] -rotate-12 text-orange-100/80 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/> :
             /nitro|valentine|love|heart/i.test(group.name) ? <Heart className="h-[72%] w-[72%] rotate-12 fill-pink-100/60 text-pink-100/80 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/> :
             /quest|spring|sakura|floral|flower/i.test(group.name) ? <Flower2 className="h-[82%] w-[82%] -rotate-12 text-pink-100/85 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/> :
             /snow|winter|holiday|christmas/i.test(group.name) ? <Snowflake className="h-[78%] w-[78%] rotate-12 text-sky-100/85 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/> :
             /lunar|moon|eclipse|astro|star/i.test(group.name) ? <MoonStar className="h-[78%] w-[78%] -rotate-12 text-violet-100/85 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/> :
             /animal|cat|pet|paw/i.test(group.name) ? <PawPrint className="h-[76%] w-[76%] rotate-12 text-amber-100/85 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/> :
             /game|gaming|valorant|fortnite|minecraft|pokemon/i.test(group.name) ? <Gamepad2 className="h-[76%] w-[76%] -rotate-12 text-cyan-100/85 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/> :
             /music|aespa|concert/i.test(group.name) ? <Music className="h-[76%] w-[76%] rotate-12 text-fuchsia-100/85 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/> :
             /gift|box|snowsgiving|present/i.test(group.name) ? <Gift className="h-[76%] w-[76%] -rotate-12 text-rose-100/85 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/> :
             /fire|flame|summer/i.test(group.name) ? <Flame className="h-[76%] w-[76%] rotate-12 text-orange-100/85 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/> :
             /cherry|fruit|food/i.test(group.name) ? <Cherry className="h-[76%] w-[76%] -rotate-12 text-red-100/85 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/> :
             /cat|kitty/i.test(group.name) ? <Cat className="h-[76%]] w-[76%] text-pink-100/85" strokeWidth={1.1}/> :
             <Star className="h-[76%] w-[76%] rotate-12 text-white/75 drop-shadow-[0_8px_18px_rgba(0,0,0,.18)]" strokeWidth={1.1}/>}
          </div>
          <div className="relative z-10 max-w-3xl px-2">
            <h3 className="text-4xl font-black tracking-tight text-white drop-shadow-[0_3px_8px_rgba(0,0,0,.2)] sm:text-6xl">{group.name}</h3>
            {group.description && <p className="mt-2 text-base font-medium text-white/95 drop-shadow sm:text-2xl">{group.description}</p>}
          </div>
        </header>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {group.items.map(item => <article key={item.id} className={`overflow-hidden rounded-2xl border bg-[#111923] ${item.equipped ? 'border-sky-300/50' : 'border-white/10'}`}>
        <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_45%,rgba(70,110,160,.18),transparent_65%)] p-4">
          <div className="relative h-24 w-24 overflow-visible">
            <div className="absolute inset-0 overflow-hidden rounded-full border border-white/10 bg-[#1a2230]">
              {avatarUrl ? <img src={resolveMediaUrl(avatarUrl)} alt="" className="h-full w-full object-cover"/> : <div className="h-full w-full bg-[#1a2230]"/>}
            </div>
            <img src={resolveMediaUrl(item.imageUrl)} alt={item.name} className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-[106%] w-[106%] -translate-x-1/2 -translate-y-1/2 object-contain object-center drop-shadow-[0_3px_5px_rgba(0,0,0,0.42)]"/>
          </div>
          {item.equipped ? <span className="absolute right-2 top-2 rounded-full bg-sky-400/15 px-2 py-1 text-[10px] font-semibold text-sky-100">Equipped</span> : null}
          {item.owned ? <span className="absolute left-2 top-2 rounded-full bg-emerald-400/15 px-2 py-1 text-[10px] font-semibold text-emerald-200">Owned</span> : null}
        </div>
        <div className="space-y-2 p-3">
          <div className="min-h-12 flex items-center"><h3 className="line-clamp-2 text-sm font-semibold text-white">{item.name}</h3></div>
          {item.owned ? <button onClick={() => void equip(item)} disabled={!!busy || Boolean(item.equipped)} className="w-full rounded-lg border border-sky-300/25 bg-sky-300/10 px-2 py-2 text-xs font-semibold text-sky-100 disabled:opacity-45">{item.equipped ? <><Check className="mr-1 inline h-3 w-3"/> Equipped</> : busy === 'equip:' + item.id ? 'Equipping…' : 'Equip'}</button>
          : <button onClick={() => void purchase(item)} disabled={!!busy || data.balance < item.priceTokens} className="w-full rounded-lg bg-sky-400 px-2 py-2 text-xs font-bold text-slate-950 disabled:opacity-45">{busy === item.id ? 'Buying…' : <><Coins className="mr-1 inline h-3 w-3"/>{item.priceTokens.toLocaleString()} Tokens</>}</button>}
        </div>
      </article>)}
        </div>
      </section>)}
    </div> : <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-white/45">No decorations match this filter yet.</div>}

    {isOwner && <section className="rounded-2xl border border-white/10 bg-white/[.025] p-4">
      <button onClick={() => setImportOpen(v => !v)} className="flex w-full items-center justify-between text-left text-sm font-semibold text-white"><span className="flex items-center gap-2"><Crown size={16} className="text-amber-300"/> Owner · Import catalog</span>{importOpen ? <X size={16}/> : <Upload size={16}/>}</button>
      {importOpen && <div className="mt-4 space-y-3">
        <p className="text-xs leading-relaxed text-white/45">Sync the public source catalog into VEXRA. This imports decoration names and image references; each item starts at 500 Tokens. Existing purchases are preserved.</p>
        <label className="flex items-start gap-2 text-xs text-white/60"><input type="checkbox" checked={rightsConfirmed} onChange={e => setRightsConfirmed(e.target.checked)} className="mt-0.5 accent-sky-400"/><span>I confirm I have permission to use and commercially redistribute these decoration assets.</span></label>
        <button onClick={() => void syncSourceCatalog()} disabled={!!busy || !rightsConfirmed} className="rounded-xl bg-sky-400 px-4 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-40">{busy === 'sync' ? 'Syncing source catalog…' : 'Sync source catalog'}</button>
        <div className="border-t border-white/10 pt-3"/><p className="text-xs leading-relaxed text-white/45">Or import a custom JSON array of licensed records. Required fields: id, name, imageUrl, priceTokens. Optional: description, category, sortOrder, active, sourceUrl.</p>
        <input type="file" accept=".json,application/json" onChange={e => void readImportFile(e.target.files?.[0])} className="block w-full text-xs text-white/55 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-white"/>
        <textarea value={importText} onChange={e => setImportText(e.target.value)} rows={5} placeholder='[{"id":"decoration-id","name":"Decoration","imageUrl":"https://…","priceTokens":500}]' className="w-full rounded-xl border border-white/10 bg-black/20 p-3 font-mono text-xs text-white outline-none focus:border-sky-300/40"/>
        <button onClick={() => void importCatalog()} disabled={!!busy || !importText.trim()} className="rounded-xl bg-sky-400 px-4 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-40">{busy === 'import' ? 'Importing…' : 'Import decorations'}</button>
      </div>}
    </section>}
  </div>;
}
