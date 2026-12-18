import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck, Users, UserPlus, Crown, Trash2, RefreshCw, Coins, Eye, ArrowLeft, Search, Plus, ClipboardList, Check, X, Settings2 } from 'lucide-react';
import { api } from '../../lib/api';

type ClanList = Awaited<ReturnType<typeof api.getClans>>;
type ClanDetails = Awaited<ReturnType<typeof api.getClanDetails>>;

const RANKS = [
  { rank: 6, name: 'Owner', color: '#F5B942' },
  { rank: 5, name: 'Co-Owner', color: '#F87171' },
  { rank: 3, name: 'Admin', color: '#60A5FA' },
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
  const [applicationMessage, setApplicationMessage] = useState('');
  const [applications, setApplications] = useState<Array<{ id: string; userId: string; username: string; message: string; status: 'pending'; createdAt: string; reviewedAt: string | null }>>([]);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [activeClanTab, setActiveClanTab] = useState('overview');
  const [clanNameDraft, setClanNameDraft] = useState('');
  const [clanTagDraft, setClanTagDraft] = useState('');
  const [clanDescriptionDraft, setClanDescriptionDraft] = useState('');
  const [clanIconDraft, setClanIconDraft] = useState('');
  const [clanBannerDraft, setClanBannerDraft] = useState('');
  const [guildTagIconDraft, setGuildTagIconDraft] = useState('');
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
    try {
      const loaded = await api.getClanDetails(clanId);
      setDetails(loaded);
      setApplications([]);
      setApplicationMessage('');
      setClanNameDraft(loaded.clan.name);
      setClanTagDraft(loaded.clan.tag);
      setClanDescriptionDraft(loaded.clan.description || '');
      setClanIconDraft(loaded.clan.iconUrl || '');
      setClanBannerDraft(loaded.clan.bannerUrl || '');
      setGuildTagIconDraft(loaded.clan.guildTagIcon || '');
    }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Could not load clan.'); }
    finally { setBusy(''); }
  };

  const loadApplications = async (clanId: string) => {
    const result = await api.getClanApplications(clanId);
    setApplications(result.applications);
  };

  const filteredClans = useMemo(() => (data?.clans || []).filter(clan => {
    const q = search.trim().toLowerCase();
    return !q || clan.name.toLowerCase().includes(q) || clan.tag.toLowerCase().includes(q);
  }), [data, search]);

  if (loading) return <div className="p-6 text-white/60">Loading VEXRA Clans…</div>;
  if (!data) return <div className="p-6 text-rose-300">{notice || 'Clans are unavailable.'}</div>;

  if (details) {
    const clanColor = /^#[0-9a-fA-F]{6}$/.test(details.clan.color || '') ? details.clan.color : '#8b5cf6';
    const rankCounts = RANKS.map(rank => ({ ...rank, count: details.members.filter(member => member.rank === rank.rank).length }));
    const can = (key: 'manageApplications' | 'manageMembers' | 'manageRoles' | 'manageClanSettings') => details.myRank === 6 || ([5, 3].includes(details.myRank) && details.clanPermissions[details.myRank as 5 | 3]?.[key] === true);
    const tabs = ['overview', 'members', 'rules', 'roles', 'applications', 'targets', ...(can('manageClanSettings') ? ['settings'] : [])];
    const tabLabels: Record<string, string> = { overview: 'Overview', members: 'Members', rules: 'Rules', roles: 'Roles', applications: 'Applications', targets: 'Targets', settings: 'Clan Settings' };
    const permissions = [
      ['Review clan applications', [6, ...(details.clanPermissions[5].manageApplications ? [5] : []), ...(details.clanPermissions[3].manageApplications ? [3] : [])]],
      ['Add and remove members', [6, ...(details.clanPermissions[5].manageMembers ? [5] : []), ...(details.clanPermissions[3].manageMembers ? [3] : [])]],
      ['Change member roles', [6, ...(details.clanPermissions[5].manageRoles ? [5] : []), ...(details.clanPermissions[3].manageRoles ? [3] : [])]],
      ['Edit clan settings', [6, ...(details.clanPermissions[5].manageClanSettings ? [5] : []), ...(details.clanPermissions[3].manageClanSettings ? [3] : [])]],
    ];
    return <div className="w-full space-y-7 p-5 sm:space-y-8 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => { setDetails(null); setActiveClanTab('overview'); }} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-4 py-2.5 text-sm font-semibold text-white/75 transition hover:bg-white/[.08]"><ArrowLeft size={16}/> All clans</button>
        <div className="flex items-center gap-2">
          {details.myRank === 6
            ? <span className="hidden text-xs text-white/40 sm:inline">Transfer ownership before leaving</span>
            : <button type="button" disabled={!!busy} onClick={() => { if (window.confirm('Leave ' + details.clan.name + '? You will need to request to join again.')) void run('leave-clan', async () => { await api.leaveClan(details.clan.id); setDetails(null); setActiveClanTab('overview'); setNotice('You left the clan.'); }); }} className="inline-flex items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-400/10 px-3 py-2.5 text-sm font-semibold text-rose-300 transition hover:bg-rose-400/15 disabled:opacity-50">Leave Clan</button>}
          <button type="button" onClick={() => void run('refresh', async () => {})} className="rounded-xl border border-white/10 bg-white/[.04] p-2.5 text-white/60"><RefreshCw size={17}/></button>
        </div>
      </div>
      {notice && <div className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-sm text-white/75">{notice}</div>}

      <section className="relative isolate -mx-5 overflow-hidden border-y border-white/10 sm:mx-0 sm:rounded-[2rem] sm:border" style={{ borderColor: clanColor + '65', background: `radial-gradient(ellipse at 18% 0%, ${clanColor}55, transparent 48%), radial-gradient(ellipse at 100% 100%, ${clanColor}20, transparent 50%), linear-gradient(135deg,#101923 0%,#080a0e 72%)` }}>
        {details.clan.bannerUrl && <img src={details.clan.bannerUrl} alt="" aria-hidden="true" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.style.display = 'none'; }} className="absolute inset-0 z-0 h-full w-full object-cover object-center"/>}
        <div className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-b from-black/10 via-black/25 to-[#05080d]/95"/>
        <div className="relative z-10 flex min-h-[310px] flex-col justify-end p-5 pt-20 sm:min-h-[350px] sm:p-8">
          <div className="absolute right-5 top-5 flex items-center gap-2 rounded-full border border-white/20 bg-black/45 px-3 py-2 text-xs font-bold text-white backdrop-blur-md sm:right-8 sm:top-8">
            <Crown size={14} style={{ color: clanColor }}/> {RANKS.find(r => r.rank === details.myRank)?.name || 'Visitor'}
          </div>
          <div className="mb-5 flex h-[76px] w-[76px] items-center justify-center overflow-hidden rounded-[22px] border-2 bg-black/45 shadow-2xl backdrop-blur" style={{ borderColor: clanColor }}>
            {details.clan.iconUrl ? <img src={details.clan.iconUrl} alt="" className="h-full w-full object-cover"/> : <ShieldCheck size={36} style={{ color: clanColor }}/>}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-black uppercase tracking-[.28em]" style={{ color: clanColor }}>
            {details.clan.guildTagIcon && <span>{details.clan.guildTagIcon}</span>}{details.clan.tag}<span className="h-1 w-1 rounded-full bg-white/40"/>VEXRA CLAN
          </div>
          <h1 className="mt-2 max-w-3xl break-words text-4xl font-black tracking-tight text-white sm:text-5xl">{details.clan.name}</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-white/65">{details.clan.description || 'A VEXRA community. Build your crew and reach goals together.'}</p>
          <div className="mt-6 grid max-w-xl grid-cols-3 gap-2">
            <div className="rounded-xl border border-white/15 bg-black/40 px-3 py-3 backdrop-blur"><strong className="block text-lg text-white">{details.clan.memberCount}<span className="text-xs text-white/40">/50</span></strong><span className="text-[11px] text-white/50">Members</span></div>
            <div className="rounded-xl border border-white/15 bg-black/40 px-3 py-3 backdrop-blur"><strong className="block text-lg text-white">{rankCounts.filter(r => r.count > 0).length}</strong><span className="text-[11px] text-white/50">Ranks active</span></div>
            <div className="rounded-xl border border-white/15 bg-black/40 px-3 py-3 backdrop-blur"><strong className="block truncate text-lg text-white">{details.clan.createdAt ? new Date(details.clan.createdAt).toLocaleDateString(undefined,{month:'short',year:'2-digit'}) : '—'}</strong><span className="text-[11px] text-white/50">Created</span></div>
          </div>
        </div>
      </section>

      <nav className="sticky top-[76px] z-20 flex gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-[#090b0f]/95 p-2 shadow-xl backdrop-blur-xl" aria-label="Clan sections">
        {tabs.map(tab => <button key={tab} type="button" onClick={() => { setActiveClanTab(tab); if (tab === 'applications' && details.myRank >= 5) void run('applications', async () => { await loadApplications(details.clan.id); }); }} className="shrink-0 rounded-xl px-4 py-3 text-sm font-bold transition" style={activeClanTab === tab ? { color: clanColor, backgroundColor: clanColor + '20', boxShadow: `inset 0 0 0 1px ${clanColor}55` } : { color: 'rgba(255,255,255,.55)' }}>
          {tabLabels[tab]}{tab === 'members' && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-xs">{details.members.length}</span>}
        </button>)}
      </nav>

      {activeClanTab === 'overview' && <div className="space-y-5">
        {details.myRank === 0 && <section className="rounded-3xl border p-6 sm:p-8" style={{ borderColor: clanColor + '55', backgroundColor: clanColor + '0D' }}>
          <div className="flex items-center gap-3"><ClipboardList size={22} style={{ color: clanColor }}/><div><h2 className="text-xl font-bold text-white">Join this clan</h2><p className="mt-1 text-sm text-white/50">Send an application to the clan leadership.</p></div></div>
          {details.ownApplication?.status === 'pending' ? <p className="mt-5 rounded-xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm text-amber-200">Your application is pending review.</p>
          : details.ownApplication?.status === 'accepted' ? <p className="mt-5 rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-4 text-sm text-emerald-200">Your application was accepted.</p>
          : <form onSubmit={e => { e.preventDefault(); void run('apply', async () => { const result = await api.applyToClan(details.clan.id, applicationMessage); setApplicationMessage(''); setNotice(result.message); setDetails(await api.getClanDetails(details.clan.id)); }); }} className="mt-5 space-y-3">
            {details.ownApplication?.status === 'rejected' && <p className="text-sm text-white/50">Your previous application was declined. You can submit a new one.</p>}
            <label className="block text-sm text-white/65">Application message <span className="text-white/35">(optional)</span><textarea maxLength={500} rows={4} value={applicationMessage} onChange={e => setApplicationMessage(e.target.value)} placeholder="Tell the clan why you'd like to join…" className="mt-2 w-full rounded-xl border border-white/10 bg-black/25 px-4 py-3 text-sm text-white outline-none focus:border-white/30"/></label>
            <button type="submit" disabled={!!busy || !!data.membership} className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white disabled:opacity-50" style={{ backgroundColor: clanColor }}><ClipboardList size={16}/>{busy === 'apply' ? 'Sending…' : 'Submit application'}</button>
            {data.membership && <p className="text-xs text-amber-300">You are already in another clan and cannot apply.</p>}
          </form>}
        </section>}

        <section className="rounded-3xl border border-white/10 bg-[#0e0e10] p-6 sm:p-8">
          <h2 className="text-xl font-bold text-white">Info</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border p-4 text-left" style={{ borderColor: clanColor + '40', backgroundColor: clanColor + '10' }}><strong className="block text-3xl text-white">{details.clan.memberCount}<span className="text-base text-white/40">/50</span></strong><span className="mt-1 block text-sm text-white/55">Members</span></div>
            <div className="rounded-2xl border p-5 text-center" style={{ borderColor: clanColor + '40', backgroundColor: clanColor + '10' }}><strong className="block text-3xl text-white">{rankCounts.filter(r => r.count > 0).length}</strong><span className="mt-1 block text-sm text-white/55">Ranks in use</span></div>
            <div className="rounded-2xl border p-5 text-center" style={{ borderColor: clanColor + '40', backgroundColor: clanColor + '10' }}><strong className="block text-3xl text-white">{details.members.filter(m => m.rank >= 5).length}</strong><span className="mt-1 block text-sm text-white/55">Leadership</span></div>
            <div className="rounded-2xl border p-5 text-center" style={{ borderColor: clanColor + '40', backgroundColor: clanColor + '10' }}><strong className="block text-3xl text-white">{details.clan.tag}</strong><span className="mt-1 block text-sm text-white/55">Clan tag</span></div>
          </div>
          <div className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-4 rounded-xl border border-white/[.07] bg-black/20 px-4 py-3"><span className="text-white/45">Created</span><strong className="text-right text-white">{details.clan.createdAt ? new Date(details.clan.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}</strong></div>
            <div className="flex justify-between gap-4 py-4"><span className="text-white/45">Name</span><strong className="text-right text-white">{details.clan.name}</strong></div>
            <div className="flex justify-between gap-4 py-4"><span className="text-white/45">Tag</span><strong className="rounded-lg border px-3 py-1 font-mono" style={{ color: clanColor, borderColor: clanColor + '66', backgroundColor: clanColor + '14' }}>{details.clan.tag}</strong></div>
            <div className="flex justify-between gap-4 py-4"><span className="text-white/45">Members</span><strong className="text-white">{details.members.length}</strong></div>
          </div>
        </section>
        <section className="rounded-3xl border border-white/10 bg-[#0e0e10] p-6 sm:p-8"><h2 className="text-xl font-bold text-white">Ranks</h2><div className="mt-4 space-y-2">{rankCounts.map(r => <div key={r.rank} className="flex items-center gap-3 rounded-2xl border border-white/[.07] bg-[#151517] p-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl border text-base font-bold" style={{ color: r.color, borderColor: r.color + '66', backgroundColor: r.color + '18' }}>{r.rank}</span><strong style={{ color: r.color }}>{r.name}</strong><span className="ml-auto text-sm text-white/40">{r.count}</span></div>)}</div></section>
      </div>}

      {activeClanTab === 'members' && <section className="rounded-3xl border border-white/10 bg-[#0e0e10] p-6 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold text-white">Members</h2><p className="mt-1 text-sm text-white/45">Owner and Co-Owner can manage the clan roster and ranks.</p></div><span className="text-sm text-white/45">{details.members.length}/50</span></div>
        {can('manageMembers') && <form onSubmit={e => { e.preventDefault(); void run('add', async () => { const result = await api.addClanMember(details.clan.id, memberUsername); setMemberUsername(''); setNotice(result.username + ' added to the clan.'); }); }} className="mb-5 flex flex-col gap-2 sm:flex-row">
          <input required minLength={2} maxLength={32} value={memberUsername} onChange={e => setMemberUsername(e.target.value)} placeholder="Enter VEXRA username" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none focus:border-white/30"/>
          <button disabled={!!busy} className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white disabled:opacity-50" style={{ backgroundColor: clanColor }}><UserPlus size={16}/> Add member</button>
        </form>}
        <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead><tr className="border-b border-white/10 text-white/40"><th className="px-3 py-4">Name</th><th className="px-3 py-4">Role</th><th className="px-3 py-4">Rank</th><th className="px-3 py-4">Joined</th><th className="px-3 py-4 text-right">Actions</th></tr></thead><tbody>
          {details.members.map(member => { const rank = RANKS.find(r => r.rank === member.rank) || RANKS[RANKS.length - 1]; return <tr key={member.userId} className="border-b border-white/[.08] last:border-0"><td className="px-3 py-4"><span className="font-bold text-white">{member.username}</span><span className="mt-1 block text-xs text-white/35">{member.rank === 6 ? 'Clan owner' : 'Clan member'}</span></td><td className="px-3 py-4"><span className="inline-flex rounded-full border px-3 py-1.5 text-xs font-bold" style={{ color: rank.color, borderColor: rank.color + '66', backgroundColor: rank.color + '18' }}><Users size={13} className="mr-1 inline"/> {rank.name}</span></td><td className="px-3 py-4 font-bold text-white">{member.rank}</td><td className="px-3 py-4 text-white/45">{member.joinedAt ? new Date(member.joinedAt).toLocaleDateString() : '—'}</td><td className="px-3 py-4"><div className="flex justify-end gap-2">{member.rank !== 6 && <>
            {can('manageRoles') && <select aria-label={'Rank for ' + member.username} value={member.rank} onChange={e => void run('rank:' + member.userId, async () => { await api.setClanMemberRank(details.clan.id, member.userId, Number(e.target.value)); })} className="max-w-[145px] rounded-lg border border-white/10 bg-[#09090b] px-2 py-2 text-xs text-white">{RANKS.filter(r => r.rank < details.myRank && (details.myRank === 6 || r.rank !== 5)).map(r => <option key={r.rank} value={r.rank}>{r.rank}. {r.name}</option>)}</select>}
            {can('manageMembers') && <button type="button" title={'Remove ' + member.username} onClick={() => { if (window.confirm('Remove ' + member.username + ' from this clan?')) void run('remove:' + member.userId, async () => { await api.removeClanMember(details.clan.id, member.userId); }); }} className="rounded-lg border border-rose-400/20 p-2 text-rose-300 hover:bg-rose-400/10"><Trash2 size={15}/></button>}
          </>}</div></td></tr>; })}
        </tbody></table></div>
      </section>}

      {activeClanTab === 'settings' && can('manageClanSettings') && <form onSubmit={e => { e.preventDefault(); void run('clan-settings', async () => { await api.updateClanSettings(details.clan.id, { name: clanNameDraft, tag: clanTagDraft, description: clanDescriptionDraft, iconUrl: clanIconDraft, bannerUrl: clanBannerDraft, guildTagIcon: guildTagIconDraft }); setNotice('Clan settings saved.'); setDetails(await api.getClanDetails(details.clan.id)); }); }} className="space-y-5 rounded-3xl border border-white/10 bg-[#0e0e10] p-6 sm:p-8">
        <div><h2 className="text-xl font-bold text-white">Clan Settings</h2><p className="mt-1 text-sm text-white/45">Clan Owner, Co-Owner and Admin can customize this clan.</p></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs text-white/60">Clan name<input required minLength={3} maxLength={32} value={clanNameDraft} onChange={e => setClanNameDraft(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-sky-400"/></label>
          <label className="block text-xs text-white/60">Guild Tag — exactly 4 letters or 4 digits<input required minLength={4} maxLength={4} pattern="([A-Za-z]{4}|[0-9]{4})" value={clanTagDraft} onChange={e => setClanTagDraft(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 font-mono text-sm uppercase text-white outline-none focus:border-sky-400"/></label>
        </div>
        <label className="block text-xs text-white/60">Description<textarea maxLength={500} value={clanDescriptionDraft} onChange={e => setClanDescriptionDraft(e.target.value)} className="mt-1 min-h-24 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-sky-400"/></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs text-white/60">Clan Icon image URL<input type="url" maxLength={500} value={clanIconDraft} onChange={e => setClanIconDraft(e.target.value)} placeholder="https://..." className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-sky-400"/></label>
          <label className="block text-xs text-white/60">Clan Banner image URL<input type="url" maxLength={500} value={clanBannerDraft} onChange={e => setClanBannerDraft(e.target.value)} placeholder="https://..." className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-sky-400"/></label>
        {clanBannerDraft && <div className="sm:col-span-2"><p className="mb-2 text-xs text-white/45">Banner preview</p><img src={clanBannerDraft} alt="Clan banner preview" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.style.display = 'none'; }} className="h-36 w-full rounded-xl border border-white/10 object-cover object-center"/></div>}
        </div>
        <label className="block max-w-sm text-xs text-white/60">Guild Tag Icon<select value={guildTagIconDraft} onChange={e => setGuildTagIconDraft(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-[#09090b] px-3 py-3 text-lg text-white"><option value="">No icon</option>{['⚔️','🛡️','👑','💎','🔥','⭐','🌙','☀️','🐉','🦅','🌊','❄️','☠️','🎯','🚀','❤️'].map(icon => <option key={icon} value={icon}>{icon}</option>)}</select></label>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[.08] bg-black/20 p-4"><div><p className="text-xs text-white/45">Guild Tag Preview</p><div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 py-2 font-mono font-bold text-sky-200">{guildTagIconDraft} {clanTagDraft || 'TAG4'}</div></div><button type="submit" disabled={!!busy} className="rounded-xl bg-sky-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50">{busy === 'clan-settings' ? 'Saving…' : 'Save Clan Settings'}</button></div>
      </form>}
      {activeClanTab === 'settings' && details.myRank === 6 && <section className="space-y-5 rounded-3xl border border-sky-400/20 bg-[#0e0e10] p-6 sm:p-8">
        <div className="flex items-center gap-3"><Settings2 size={20} className="text-sky-300"/><div><h2 className="text-xl font-bold text-white">Role Permissions</h2><p className="mt-1 text-sm text-white/45">Choose what Co-Owner and Admin roles can manage. The Owner always keeps full control.</p></div></div>
        {([5, 3] as const).map(rank => <div key={rank} className="rounded-2xl border border-white/10 bg-black/20 p-4">
          <h3 className="mb-3 font-bold text-white">{rank === 5 ? 'Co-Owner' : 'Admin'}</h3>
          {([
            ['manageApplications', 'Review clan applications'],
            ['manageMembers', 'Add and remove members'],
            ['manageRoles', 'Change member roles'],
            ['manageClanSettings', 'Edit clan settings'],
          ] as const).map(([key, label]) => <label key={key} className="flex items-center justify-between gap-3 border-t border-white/[.07] py-3 text-sm text-white/75">
            <span>{label}</span><input type="checkbox" checked={details.clanPermissions[rank][key]} disabled={!!busy} onChange={e => { const next = { 5: { ...details.clanPermissions[5] }, 3: { ...details.clanPermissions[3] } }; next[rank][key] = e.target.checked; void run('permissions', async () => { await api.updateClanPermissions(details.clan.id, next); setDetails(await api.getClanDetails(details.clan.id)); setNotice('Role permissions saved.'); }); }} className="h-5 w-5 accent-sky-400"/>
          </label>)}
        </div>)}
      </section>}

      {activeClanTab === 'rules' && <section className="rounded-3xl border border-white/10 bg-[#0e0e10] p-6 sm:p-8"><h2 className="text-xl font-bold text-white">Clan rules</h2><p className="mt-3 text-sm text-white/45">This clan has no rules yet.</p></section>}

      {activeClanTab === 'roles' && <div className="space-y-5">
        <section className="rounded-3xl border border-white/10 bg-[#0e0e10] p-6 sm:p-8"><h2 className="text-xl font-bold text-white">Roles</h2><p className="mt-3 text-sm leading-7 text-white/50">Role 6 is Owner, role 5 is Co-Owner, role 3 is Admin, followed by Member and Recruit.</p><div className="mt-5 space-y-2">{RANKS.map(r => <div key={r.rank} className="flex items-center gap-3 rounded-2xl border border-white/[.07] bg-[#151517] p-4"><span className="flex h-11 w-11 items-center justify-center rounded-xl border font-bold" style={{ color: r.color, borderColor: r.color + '66', backgroundColor: r.color + '18' }}>{r.rank}</span><span className="rounded-full border px-4 py-2 text-sm font-bold" style={{ color: r.color, borderColor: r.color + '66', backgroundColor: r.color + '18' }}>{r.name}</span></div>)}</div></section>
        <section className="rounded-3xl border border-white/10 bg-[#0e0e10] p-6 sm:p-8"><h2 className="text-xl font-bold text-white">What each role can do</h2><div className="mt-5 overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><thead><tr className="border-b border-white/10 text-center">{[6,5,3].map(rank => <th key={rank} className="px-3 py-3" style={{ color: RANKS.find(r => r.rank === rank)?.color }}>{rank}</th>)}</tr></thead><tbody>{permissions.map(([label, allowed]) => <tr key={String(label)} className="border-b border-white/[.08]"><td className="px-3 py-3 text-white/55">{label}</td>{[6,5,3].map(rank => <td key={rank} className="px-3 py-3 text-center font-bold">{(allowed as number[]).includes(rank) ? <span className="text-emerald-400">✓</span> : <span className="text-white/20">–</span>}</td>)}</tr>)}</tbody></table></div></section>
      </div>}

      {activeClanTab === 'applications' && <section className="rounded-3xl border border-white/10 bg-[#0e0e10] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold text-white">Clan Applications</h2><p className="mt-1 text-sm text-white/45">Review requests from players who want to join.</p></div>
          {can('manageApplications') && <button type="button" onClick={() => void run('applications', async () => { await loadApplications(details.clan.id); })} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-4 py-2.5 text-sm font-semibold text-white/75"><RefreshCw size={15}/> Refresh</button>}
        </div>
        {!can('manageApplications') ? <p className="mt-4 text-sm text-white/45">The Clan Owner has not granted you permission to review applications.</p>
        : applications.length === 0 ? <p className="mt-5 rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-white/40">No pending applications. Tap Refresh to check for new requests.</p>
        : <div className="mt-5 space-y-3">{applications.map(application => <article key={application.id} className="rounded-2xl border border-white/[.08] bg-[#151517] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-white">{application.username}</strong><span className="text-xs text-white/40">{new Date(application.createdAt).toLocaleString()}</span></div>
          <p className="mt-3 whitespace-pre-wrap text-sm text-white/60">{application.message || 'No message provided.'}</p>
          {can('manageApplications') && <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => void run('accept:' + application.id, async () => { await api.reviewClanApplication(details.clan.id, application.id, 'accepted'); await loadApplications(details.clan.id); })} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50" style={{ backgroundColor: clanColor }}><Check size={15}/> Accept</button>
            <button type="button" disabled={!!busy} onClick={() => void run('reject:' + application.id, async () => { await api.reviewClanApplication(details.clan.id, application.id, 'rejected'); await loadApplications(details.clan.id); })} className="inline-flex items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-2.5 text-sm font-bold text-rose-300 disabled:opacity-50"><X size={15}/> Reject</button>
          </div>}
        </article>)}</div>}
      </section>}
      {activeClanTab === 'targets' && <section className="rounded-3xl border border-white/10 bg-[#0e0e10] p-6 sm:p-8"><h2 className="text-xl font-bold text-white">Targets</h2><p className="mt-3 text-sm text-white/45">No clan targets have been created yet.</p></section>}
    </div>;
  }

  return <div className="w-full space-y-7 p-5 sm:space-y-8 sm:p-8">
    <h2 className="text-3xl font-bold tracking-tight text-white">Clans</h2>
    {notice && <div className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-sm text-white/75">{notice}</div>}

    <section className="flex flex-wrap items-center justify-between gap-5 rounded-3xl border border-white/10 bg-[#111318] p-6 sm:gap-6 sm:p-8">
      <div className="flex min-w-0 items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-sky-400/25 bg-sky-400/[.08] text-sky-300"><ShieldCheck size={30}/></div>
        <div><h3 className="text-2xl font-bold text-white">Clans</h3><p className="mt-1 text-sm text-white/50">Build a crew, set targets, rep your tag.</p></div>
      </div>
      <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/[.08] px-4 py-3 font-bold text-sky-200"><Coins size={19}/>{data.balance.toLocaleString()}</div>
    </section>

    <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-white/10 bg-[#111318] p-4 sm:p-5">
      <button type="button" onClick={() => searchRef.current?.focus()} className="inline-flex items-center gap-2 rounded-xl border border-sky-400/30 bg-sky-400/[.08] px-5 py-3 text-sm font-bold text-sky-200 transition hover:bg-sky-400/[.14]"><Search size={16}/> Search clan</button>
      <button type="button" onClick={() => setShowCreate(v => !v)} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-5 py-3 text-sm font-semibold text-white/75 transition hover:bg-white/[.08]"><Plus size={16}/>{showCreate ? 'Close' : 'Create clan'}</button>
    </section>

    {showCreate && <form onSubmit={createClan} className="space-y-4 rounded-2xl border border-white/10 bg-[#111318] p-5">
      <div><h3 className="flex items-center gap-2 font-semibold text-white"><ShieldCheck size={18}/> Create a clan</h3><p className="mt-1 text-sm text-white/45">One-time creation cost: {data.createCost.toLocaleString()} Tokens.</p></div>
      <label className="block text-xs text-white/60">Clan name<input required minLength={3} maxLength={32} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-sky-400" placeholder="Your clan name"/></label>
      <label className="block text-xs text-white/60">Guild Tag (4 letters OR 4 digits)<input required minLength={4} maxLength={4} pattern="([A-Za-z]{4}|[0-9]{4})" value={tag} onChange={e => setTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 font-mono text-sm uppercase text-white outline-none focus:border-sky-400" placeholder="VEXR"/></label>
      <label className="block text-xs text-white/60">Description<textarea maxLength={500} value={description} onChange={e => setDescription(e.target.value)} className="mt-1 min-h-24 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-sky-400" placeholder="What is your clan about?"/></label>
      <button disabled={!!busy || !!data.membership || data.balance < data.createCost} className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 disabled:opacity-40">{busy === 'create' ? 'Creating…' : data.membership ? 'Already in a clan' : 'Create clan · ' + data.createCost.toLocaleString() + ' Tokens'}</button>
      {data.balance < data.createCost && <p className="text-xs text-amber-300">You need {(data.createCost - data.balance).toLocaleString()} more Tokens. Visit Shop to top up.</p>}
    </form>}

    <section className="space-y-6 rounded-3xl border border-white/10 bg-[#0e0e10] p-6 sm:p-8">
      <div><h3 className="text-xl font-bold text-white">Browse clans</h3><p className="mt-1 text-sm text-white/45">Find a community by its name or tag.</p></div>
      <div className="relative"><Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/35"/><input ref={searchRef} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or tag" className="w-full rounded-2xl border border-white/10 bg-[#171719] py-3.5 pl-11 pr-4 text-sm text-white outline-none transition focus:border-sky-400/50"/></div>
      <div className="space-y-3">
        {filteredClans.length ? filteredClans.map(clan => <article key={clan.id} className="relative isolate overflow-hidden rounded-2xl border border-white/[.08] bg-[#151517]">
          {clan.bannerUrl && <img src={clan.bannerUrl} alt="" aria-hidden="true" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.style.display = 'none'; }} className="absolute inset-0 z-0 h-full w-full object-cover object-center opacity-40"/>}
          <div className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-r from-[#101115]/95 via-[#151517]/85 to-[#151517]/70"/>
          <div className="relative z-10 grid grid-cols-[40px_minmax(0,1fr)] items-center gap-3 p-3 sm:grid-cols-[48px_auto_minmax(0,1fr)_auto_auto] sm:gap-4 sm:p-4">
          {clan.iconUrl ? <img src={clan.iconUrl} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover sm:h-12 sm:w-12"/> : <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-sky-400/20 bg-sky-400/[.08] text-sky-200 sm:h-12 sm:w-12"><ShieldCheck size={21}/></div>}
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-400/[.08] px-2 py-1.5 text-[11px] font-bold tracking-wide text-sky-200 sm:px-3 sm:py-2 sm:text-sm">{clan.guildTagIcon && <span>{clan.guildTagIcon}</span>}{clan.tag}</span>
              <h4 className="min-w-0 break-words text-sm font-semibold text-white sm:text-base">{clan.name}</h4>
            </div>
            {clan.description && <p className="mt-1 break-words text-xs text-white/40 sm:truncate">{clan.description}</p>}
            <div className="mt-2 flex items-center justify-between gap-3 sm:hidden">
              <span className="text-xs font-semibold text-white/45">{clan.memberCount}/50</span>
              <button type="button" disabled={!!busy} onClick={() => void openClan(clan.id)} className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"><Eye size={15}/>{busy === 'view:' + clan.id ? 'Loading…' : 'View clan'}</button>
            </div>
          </div>
          <span className="hidden whitespace-nowrap text-xs font-semibold text-white/45 sm:block sm:text-sm">{clan.memberCount}/50</span>
          <button type="button" disabled={!!busy} onClick={() => void openClan(clan.id)} className="hidden items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-sky-500 px-2.5 py-2.5 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50 sm:inline-flex sm:gap-2 sm:px-4 sm:text-sm"><Eye size={15}/>{busy === 'view:' + clan.id ? 'Loading…' : 'View clan'}</button>
          </div>
        </article>) : <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-white/40">{search ? 'No clans match your search.' : 'No clans have been created yet. Be the first.'}</div>}
      </div>
    </section>
  </div>;
}
