import React, { useCallback, useEffect, useState } from 'react';
import { Globe2, Mail, MapPin, RefreshCw, Search, ShieldCheck, UserRound } from 'lucide-react';
import { api } from '../../lib/api';
import { AdminDirectoryUser } from '../../types';

function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function UserDirectorySection() {
  const [users, setUsers] = useState<AdminDirectoryUser[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.getAdminUserDirectory(query);
      setUsers(result.users);
      setTotal(result.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load account directory.');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-400">Owner tools</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">User Directory</h1>
          <p className="mt-1 text-sm text-[#9EA6B5]">Registration records and privacy-limited network metadata.</p>
        </div>
        <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-200">{total.toLocaleString()} accounts</span>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#0F1116] p-4 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7D8596]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void load(); }} placeholder="Search username, email, or country..." className="w-full rounded-lg border border-white/10 bg-[#090B0E] py-2.5 pl-9 pr-3 text-sm text-white placeholder-[#687181] outline-none focus:border-emerald-400/40" />
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white hover:bg-white/[0.08] disabled:opacity-50"><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh</button>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-amber-400/15 bg-amber-400/[0.05] p-3 text-[11px] leading-relaxed text-amber-100/80">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        Only masked registration IP addresses are stored and shown. Country is taken from the hosting edge's country header when available. Older accounts may show “Not recorded”; no historical location is inferred.
      </div>

      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1116]">
        {loading ? <div className="p-10 text-center text-sm text-[#9EA6B5]">Loading registered accounts...</div>
          : error ? <div className="p-8 text-center text-sm text-rose-300">{error}</div>
          : users.length === 0 ? <div className="p-8 text-center text-sm text-[#7D8596]">No accounts match this search.</div>
          : <>
            <div className="hidden grid-cols-[1.1fr_1.5fr_1fr_1fr_1fr] gap-3 border-b border-white/[0.07] px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-[#7D8798] lg:grid">
              <span>Username</span><span>Email</span><span>Registered IP</span><span>Region</span><span>Created</span>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {users.map((u) => <div key={u.id} className="grid grid-cols-1 gap-3 px-4 py-4 lg:grid-cols-[1.1fr_1.5fr_1fr_1fr_1fr] lg:items-center">
                <div className="min-w-0"><span className="mb-1 block text-[9px] uppercase tracking-wider text-[#687181] lg:hidden">Username</span><p className="flex items-center gap-2 truncate text-sm font-semibold text-white"><UserRound className="h-3.5 w-3.5 shrink-0 text-emerald-300"/>@{u.username}</p><p className="mt-1 text-[10px] text-[#7D8798]">{u.emailVerified ? 'Email verified' : 'Email not verified'}</p></div>
                <div className="min-w-0"><span className="mb-1 block text-[9px] uppercase tracking-wider text-[#687181] lg:hidden">Email</span><p className="flex min-w-0 items-center gap-2 truncate text-xs text-[#CDD4DE]"><Mail className="h-3.5 w-3.5 shrink-0 text-[#8792A2]"/><span className="truncate">{u.email}</span></p></div>
                <div><span className="mb-1 block text-[9px] uppercase tracking-wider text-[#687181] lg:hidden">Registration IP (masked)</span><p className="font-mono text-xs text-[#C2CBD6]">{u.registrationIpMasked || 'Not recorded'}</p></div>
                <div><span className="mb-1 block text-[9px] uppercase tracking-wider text-[#687181] lg:hidden">Region</span><p className="flex items-center gap-2 text-xs text-[#C2CBD6]"><Globe2 className="h-3.5 w-3.5 text-[#8792A2]"/>{u.countryCode || 'Not recorded'}</p></div>
                <div><span className="mb-1 block text-[9px] uppercase tracking-wider text-[#687181] lg:hidden">Created</span><p className="text-xs text-[#AEB8C5]">{dateLabel(u.createdAt)}</p></div>
              </div>)}
            </div>
          </>}
      </div>
      <p className="text-[10px] text-[#697483]">Showing up to 5,000 newest accounts. IP addresses are masked at collection and the full address is never saved by this feature.</p>
    </div>
  );
}
