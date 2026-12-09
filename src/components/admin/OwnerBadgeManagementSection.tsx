import React, { useEffect, useMemo, useState } from 'react';
import { Award, Search, ShieldCheck, UserRound, X } from 'lucide-react';
import { api } from '../../lib/api';
import type { AdminUserBadgeEntry, BadgeDefinition } from '../../types';

export function OwnerBadgeManagementSection() {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<AdminUserBadgeEntry[]>([]);
  const [selected, setSelected] = useState<AdminUserBadgeEntry | null>(null);
  const [badges, setBadges] = useState<BadgeDefinition[]>([]);
  const [badgeId, setBadgeId] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api.getAdminBadges().then((r) => { if (active) setBadges(r.badges); })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : 'Could not load badges.'); });
    return () => { active = false; };
  }, []);

  const earnedIds = useMemo(() => new Set((selected?.badges || []).map((b) => b.id)), [selected]);

  const search = async () => {
    setLoading(true); setError(''); setNotice('');
    try {
      const r = await api.searchAdminUsers(query.trim());
      setUsers(r.users);
      if (selected) {
        const updated = r.users.find((u) => u.id === selected.id);
        if (updated) setSelected(updated);
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'User search failed.'); }
    finally { setLoading(false); }
  };

  const refreshSelected = async () => {
    const r = await api.searchAdminUsers(selected?.username || '');
    const updated = r.users.find((u) => u.id === selected?.id);
    if (updated) setSelected(updated);
  };

  const changeBadge = async (action: 'add' | 'remove', id: string) => {
    if (!selected || !reason.trim()) { setError('Enter a reason before changing a badge.'); return; }
    const badge = badges.find((b) => b.id === id);
    if (!badge) return;
    const confirmed = window.confirm(`${action === 'add' ? 'Award' : 'Remove'} "${badge.name}" ${action === 'add' ? 'to' : 'from'} @${selected.username}?\n\nReason: ${reason.trim()}`);
    if (!confirmed) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (action === 'add') await api.awardBadge(selected.id, id, reason.trim());
      else await api.revokeBadge(selected.id, id, reason.trim());
      await refreshSelected();
      setNotice(action === 'add' ? `"${badge.name}" awarded to @${selected.username}.` : `"${badge.name}" removed from @${selected.username}.`);
      setReason('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Badge update failed.'); }
    finally { setBusy(false); }
  };

  return <section className="space-y-5">
    <div>
      <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-[#168BFF]" /><h1 className="font-display text-2xl font-semibold text-white">Badge Management</h1></div>
      <p className="mt-1 text-sm text-[#9EA6B5]">Owner-only manual badge assignments. Every change requires a reason and is recorded in Audit Logs.</p>
    </div>
    {error && <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</div>}
    {notice && <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</div>}
    <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-4">
      <label className="mb-2 block text-xs font-medium text-[#C4C9D4]">Find user by username</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7D8596]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void search(); }} placeholder="Search @username" className="w-full rounded-lg border border-white/10 bg-[#090B10] py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-[#168BFF]" />
        </div>
        <button type="button" disabled={loading || !query.trim()} onClick={() => void search()} className="rounded-lg bg-[#168BFF] px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">{loading ? 'Searching…' : 'Search users'}</button>
      </div>
      {users.length > 0 && <div className="mt-3 divide-y divide-white/[0.06] rounded-lg border border-white/[0.08]">
        {users.map((u) => <button key={u.id} type="button" onClick={() => { setSelected(u); setUsers([]); setQuery(u.username); setNotice(''); }} className={`flex w-full items-center justify-between gap-3 p-3 text-left hover:bg-white/[0.04] ${selected?.id === u.id ? 'bg-white/[0.04]' : ''}`}>
          <span className="flex min-w-0 items-center gap-2"><UserRound className="h-4 w-4 shrink-0 text-[#7D8596]" /><span className="truncate text-sm font-medium text-white">@{u.username}</span><span className="text-xs text-[#7D8596]">{u.role}</span></span>
          <span className="text-xs text-[#9EA6B5]">{u.badges.length} badges</span>
        </button>)}
      </div>}
      {!loading && query.trim() && users.length === 0 && !selected && <p className="mt-3 text-xs text-[#7D8596]">No users found. Search uses usernames only.</p>}
    </div>
    {selected && <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-xs text-[#7D8596]">Selected account</p><h2 className="mt-1 text-lg font-semibold text-white">@{selected.username}</h2><p className="text-xs capitalize text-[#9EA6B5]">{selected.role} · {selected.accountStatus}</p></div>
        <button type="button" onClick={() => { setSelected(null); setUsers([]); setQuery(''); }} aria-label="Clear selected user" className="rounded-lg p-2 text-[#9EA6B5] hover:bg-white/[0.06]"><X className="h-4 w-4" /></button>
      </div>
      <div className="mt-4"><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#9EA6B5]">Current badges</p>
        <div className="flex flex-wrap gap-2">{selected.badges.length ? selected.badges.map((b) => <span key={b.id} className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs text-white">{b.name}</span>) : <span className="text-xs text-[#7D8596]">No badges assigned.</span>}</div>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_1fr]">
        <div><label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">Reason (required)</label><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="e.g. Community event winner" className="w-full rounded-lg border border-white/10 bg-[#090B10] px-3 py-2.5 text-sm text-white outline-none focus:border-[#168BFF]" /></div>
        <div><label className="mb-1.5 block text-xs font-medium text-[#C4C9D4]">Available badge</label><select value={badgeId} onChange={(e) => setBadgeId(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#090B10] px-3 py-2.5 text-sm text-white outline-none focus:border-[#168BFF]"><option value="">Select a badge</option>{badges.filter((b) => b.id !== 'owner').map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy || !badgeId || !reason.trim() || earnedIds.has(badgeId)} onClick={() => void changeBadge('add', badgeId)} className="inline-flex items-center gap-2 rounded-lg bg-[#168BFF] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40"><Award className="h-4 w-4" />{busy ? 'Saving…' : 'Award badge'}</button>
        <button type="button" disabled={busy || !badgeId || !reason.trim() || !earnedIds.has(badgeId)} onClick={() => void changeBadge('remove', badgeId)} className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-200 disabled:opacity-40">Remove badge</button>
      </div>
      {badgeId === 'premium' && <p className="mt-3 text-xs text-amber-200">Removing or awarding the Premium badge here does not change the user's Premium subscription or Stripe records.</p>}
    </div>}
  </section>;
}
