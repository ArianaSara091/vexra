import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck, Users, UserPlus, Crown, Trash2, RefreshCw, Coins, Eye, ArrowLeft, Search, Plus } from 'lucide-react';
import { api } from '../../lib/api';

type ClanList = Awaited<ReturnType<typeof api.getClans>>;
type ClanDetails = Awaited<ReturnType<typeof api.getClanDetails>>;

const RANKS = [
  { rank: 6, name: 'Owner', color: '#F5B942' },
  { rank: 5, name: 'Co-Leader', color: '#F87171' },
  { rank: 4, name: 'Officer', color: '#C084FC' },
  { rank: 3, name: 'Veteran', color: '#60A5FA' },
  { rank: 2, name: 'Member', color: '#4ADE80' },
  { rank: 1, name: 'Recruit', color: '#94A3B8' },
];

export function ClansPanel() {
  const [data, setData] = useState<ClanList | null>(null);
  const [details, setDetails] = useState<ClanDetails | null>(null);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [description, setDescription] = useState('');
  const [memberUsername, setMemberUsername] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const searchRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    const next = await api.getClans();
    setData(next);
    if (details) {
      try { setDetails(await api.getClanDetails(details.clan.id)); }
      catch { setDetails(null); }
    }
  };

  useEffect(() => {
    let alive = true;
    api.getClans()
      .then(next => { if (alive) setData(next); })
      .catch(e => { if (alive) setNotice(e instanceof Error ? e.message : 'Could not load clans.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const run = async (key: string, action: () => Promise<void>) => {
    setBusy(key); setNotice('');
    try { await action(); await refresh(); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Action failed.'); }
    finally { setBusy(''); }
  };

  const createClan = (event: React.FormEvent) => {
    event.preventDefault();
    void run('create', async () => {
      const result = await api.createClan({ name, tag, description });
      setNotice(result.message || 'Clan created successfully.');
      setName(''); setTag(''); setDescription(''); setShowCreate(false);
    });
  };

  const openClan = async (clanId: string) => {
    setBusy('view:' + clanId); setNotice('');
    try { setDetails(await api.getClanDetails(clanId)); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Could not load clan.'); }
    finally { setBusy(''); }
  };

  const filteredClans = useMemo(() => (data?.clans || []).filter(clan => {
    const q = search.trim().toLowerCase();
    return !q || clan.name.toLowerCase().includes(q) || clan.tag.toLowerCase().includes(q);
  }), [data, search]);

  if (loading) return <div className="p-6 text-white/60">Loading VEXRA Clans…</div>;
  if (!data) return <div className="p-6 text-rose-300">{notice || 'Clans are unavailable.'}</div>;

  if (details) return <div className="space-y-5 p-4 sm:p-6">
    <button type="button" onClick={() => setDetails(null)} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-4 py-2.5 text-sm font-semibold text-white/75 transition hover:bg-white/[.08]"><ArrowLeft size={16}/> Back to clans</button>
    {notice && <div className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-sm text-white/75">{notice}</div>}
    <div className="rounded-3xl border border-violet-400/30 bg-gradient-to-br from-violet-500/15 via-[#111118] to-[#0b0b0d] p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><span className="inline-flex rounded-xl border border-violet-400/40 bg-violet-500/10 px-4 py-2 text-xl font-black tracking-widest text-violet-300">{details.clan.tag}</span><h3 className="mt-5 text-3xl font-bold text-white">{details.clan.name}</h3><p className="mt-2 text-sm text-white/50">{details.clan.description || 'No clan description yet.'}</p></div>
        <div className="rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white/70">{details.clan.memberCount}/50 members</div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-white/60">
        <span className="rounded-full border border-white/10 bg-white/[.05] px-3 py-2">👁 {details.clan.memberCount} members</span>
        {details.myRank > 0 && <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-amber-300"><Crown size={13} className="mr-1 inline"/> You: {RANKS.find(r => r.rank === details.myRank)?.name || 'Member'}</span>}
      </div>
    </div>
    <section className="rounded-3xl border border-white/10 bg-[#0e0e10] p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3"><div><h3 className="text-xl font-bold text-white">Members</h3><p className="mt-1 text-sm text-white/45">Manage your clan roster and ranks.</p></div><button type="button" onClick={() => void run('refresh', async () => {})} className="rounded-xl border border-white/10 p-2 text-white/60"><RefreshCw size={17}/></button></div>
      {details.canManage && <form onSubmit={e => { e.preventDefault(); void run('add', async () => { const result = await api.addClanMember(details.clan.id, memberUsername); setMemberUsername(''); setNotice(result.username + ' added to the clan.'); }); }} className="mb-5 flex flex-col gap-2 sm:flex-row">
        <input required minLength={2} maxLength={32} value={memberUsername} onChange={e => setMemberUsername(e.target.value)} placeholder="Enter VEXRA username" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none focus:border-violet-400"/>
        <button disabled={!!busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><UserPlus size={16}/> Add member</button>
      </form>}
      <div className="space-y-3">
        {details.members.map(member => {
          const rank = RANKS.find(r => r.rank === member.rank) || RANKS[4];
          return <article key={member.userId} className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[.08] bg-[#151517] p-3 sm:p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-sm font-black" style={{ color: rank.color, borderColor: rank.color + '55', backgroundColor: rank.color + '18' }}>{member.rank}</div>
            <div className="min-w-0 flex-1"><p className="truncate font-semibold text-white">{member.username}</p><p className="mt-0.5 text-xs" style={{ color: rank.color }}>{rank.name}</p></div>
            {details.canManage && member.rank !== 6 && <div className="flex items-center gap-2">
              <select aria-label={'Rank for ' + member.username} value={member.rank} onChange={e => void run('rank:' + member.userId, async () => { await api.setClanMemberRank(details.clan.id, member.userId, Number(e.target.value)); })} className="max-w-[135px] rounded-lg border border-white/10 bg-[#09090b] px-2 py-2 text-xs text-white">
                {RANKS.filter(r => r.rank < 6).map(r => <option key={r.rank} value={r.rank}>{r.rank}. {r.name}</option>)}
              </select>
              <button type="button" title={'Remove ' + member.username} onClick={() => { if (window.confirm('Remove ' + member.username + ' from this clan?')) void run('remove:' + member.userId, async () => { await api.removeClanMember(details.clan.id, member.userId); }); }} className="rounded-lg border border-rose-400/20 p-2 text-rose-300 hover:bg-rose-400/10"><Trash2 size={15}/></button>
            </div>}
          </article>;
        })}
      </div>
    </section>
    <section className="rounded-3xl border border-white/10 bg-[#0e0e10] p-5 sm:p-6"><h3 className="text-xl font-bold text-white">Ranks</h3><div className="mt-4 space-y-2">{RANKS.map(r => <div key={r.rank} className="flex items-center gap-3 rounded-xl border border-white/[.07] bg-[#151517] p-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl border text-sm font-bold" style={{ color: r.color, borderColor: r.color + '55', backgroundColor: r.color + '18' }}>{r.rank}</span><strong style={{ color: r.color }}>{r.name}</strong><span className="ml-auto text-sm text-white/40">{details.members.filter(m => m.rank === r.rank).length}</span></div>)}</div></section>
  </div>;

  return <div className="space-y-5 p-4 sm:p-6">
    <h2 className="text-2xl font-bold text-white">Clans</h2>
    {notice && <div className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-sm text-white/75">{notice}</div>}

    <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-[#111318] p-5 sm:p-6">
      <div className="flex min-w-0 items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-sky-400/25 bg-sky-400/[.08] text-sky-300"><ShieldCheck size={30}/></div>
        <div><h3 className="text-2xl font-bold text-white">Clans</h3><p className="mt-1 text-sm text-white/50">Build a crew, set targets, rep your tag.</p></div>
      </div>
      <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/[.08] px-4 py-3 font-bold text-sky-200"><Coins size={19}/>{data.balance.toLocaleString()}</div>
    </section>

    <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-[#111318] p-3">
      <button type="button" onClick={() => searchRef.current?.focus()} className="inline-flex items-center gap-2 rounded-xl border border-sky-400/30 bg-sky-400/[.08] px-5 py-3 text-sm font-bold text-sky-200 transition hover:bg-sky-400/[.14]"><Search size={16}/> Search clan</button>
      <button type="button" onClick={() => setShowCreate(v => !v)} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-5 py-3 text-sm font-semibold text-white/75 transition hover:bg-white/[.08]"><Plus size={16}/>{showCreate ? 'Close' : 'Create clan'}</button>
    </section>

    {showCreate && <form onSubmit={createClan} className="space-y-4 rounded-2xl border border-white/10 bg-[#111318] p-5">
      <div><h3 className="flex items-center gap-2 font-semibold text-white"><ShieldCheck size={18}/> Create a clan</h3><p className="mt-1 text-sm text-white/45">One-time creation cost: {data.createCost.toLocaleString()} Tokens.</p></div>
      <label className="block text-xs text-white/60">Clan name<input required minLength={3} maxLength={32} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-sky-400" placeholder="Your clan name"/></label>
      <label className="block text-xs text-white/60">Clan Tag (3–5 letters/numbers)<input required minLength={3} maxLength={5} value={tag} onChange={e => setTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 font-mono text-sm uppercase text-white outline-none focus:border-sky-400" placeholder="VXR"/></label>
      <label className="block text-xs text-white/60">Description<textarea maxLength={500} value={description} onChange={e => setDescription(e.target.value)} className="mt-1 min-h-24 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-sky-400" placeholder="What is your clan about?"/></label>
      <button disabled={!!busy || !!data.membership || data.balance < data.createCost} className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 disabled:opacity-40">{busy === 'create' ? 'Creating…' : data.membership ? 'Already in a clan' : 'Create clan · ' + data.createCost.toLocaleString() + ' Tokens'}</button>
      {data.balance < data.createCost && <p className="text-xs text-amber-300">You need {(data.createCost - data.balance).toLocaleString()} more Tokens. Visit Shop to top up.</p>}
    </form>}

    <section className="space-y-4 rounded-3xl border border-white/10 bg-[#0e0e10] p-5 sm:p-6">
      <div><h3 className="text-xl font-bold text-white">Browse clans</h3><p className="mt-1 text-sm text-white/45">Find a community by its name or tag.</p></div>
      <div className="relative"><Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/35"/><input ref={searchRef} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or tag" className="w-full rounded-2xl border border-white/10 bg-[#171719] py-3.5 pl-11 pr-4 text-sm text-white outline-none transition focus:border-sky-400/50"/></div>
      <div className="space-y-3">
        {filteredClans.length ? filteredClans.map(clan => <article key={clan.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[.08] bg-[#151517] p-3 sm:p-4">
          {clan.iconUrl ? <img src={clan.iconUrl} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover"/> : <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-sky-400/20 bg-sky-400/[.08] text-sky-200"><ShieldCheck size={22}/></div>}
          <span className="rounded-xl border border-sky-400/30 bg-sky-400/[.08] px-3 py-2 text-sm font-bold tracking-wide text-sky-200">{clan.tag}</span>
          <div className="min-w-0 flex-1"><h4 className="truncate font-semibold text-white">{clan.name}</h4>{clan.description && <p className="mt-0.5 truncate text-xs text-white/40">{clan.description}</p>}</div>
          <span className="whitespace-nowrap text-sm font-semibold text-white/45">{clan.memberCount}/50</span>
          <button type="button" disabled={!!busy} onClick={() => void openClan(clan.id)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"><Eye size={15}/>{busy === 'view:' + clan.id ? 'Loading…' : 'View clan'}</button>
        </article>) : <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-white/40">{search ? 'No clans match your search.' : 'No clans have been created yet. Be the first.'}</div>}
      </div>
    </section>
  </div>;
}
