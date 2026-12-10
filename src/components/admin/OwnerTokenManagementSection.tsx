import React, { useState } from 'react';
import { Coins, Search, Plus, Minus, RefreshCw, History, Users } from 'lucide-react';
import { api } from '../../lib/api';

type TokenUser = { id: string; username: string; email: string; balance: number };
type TokenTransaction = { id: string; amount: number; balanceAfter: number; type: string; description: string; createdAt: string };

export function OwnerTokenManagementSection() {
  const [query, setQuery] = useState('');
  const [user, setUser] = useState<TokenUser | null>(null);
  const [transactions, setTransactions] = useState<TokenTransaction[]>([]);
  const [amount, setAmount] = useState('1000');
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [allAmount, setAllAmount] = useState('100');
  const [allReason, setAllReason] = useState('');
  const [allBusy, setAllBusy] = useState(false);

  const searchUser = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!query.trim()) return;
    setLoading(true); setFeedback(null);
    try {
      const result = await api.getAdminTokenUser(query.trim());
      setUser(result.user); setTransactions(result.transactions);
    } catch (error) {
      setUser(null); setTransactions([]);
      setFeedback({ ok: false, text: error instanceof Error ? error.message : 'Unable to find user.' });
    } finally { setLoading(false); }
  };

  const submitAllTokens = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = Number(allAmount);
    if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed > 1000000000) {
      setFeedback({ ok: false, text: 'Enter a whole number between 1 and 1,000,000,000.' }); return;
    }
    if (!allReason.trim()) {
      setFeedback({ ok: false, text: 'Add a reason before confirming this bulk adjustment.' }); return;
    }
    const confirmed = window.confirm(`Add ${parsed.toLocaleString()} Tokens to EVERY registered account? This cannot be undone automatically.`);
    if (!confirmed) return;
    setAllBusy(true); setFeedback(null);
    try {
      const result = await api.addAdminTokensToAllUsers(parsed, allReason.trim());
      setAllReason('');
      setFeedback({ ok: true, text: `Successfully added ${parsed.toLocaleString()} Tokens to ${result.updatedUsers.toLocaleString()} users.` });
    } catch (error) {
      setFeedback({ ok: false, text: error instanceof Error ? error.message : 'Unable to add Tokens to all users.' });
    } finally { setAllBusy(false); }
  };

  const submitAdjustment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    const parsed = Number(amount);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      setFeedback({ ok: false, text: 'Enter a positive whole number of Tokens.' }); return;
    }
    if (!reason.trim()) {
      setFeedback({ ok: false, text: 'Add a reason before confirming this adjustment.' }); return;
    }
    setBusy(true); setFeedback(null);
    try {
      await api.adjustAdminUserTokens(user.id, mode === 'add' ? parsed : -parsed, reason.trim());
      setReason('');
      setFeedback({ ok: true, text: 'Token balance updated successfully.' });
      await searchUser();
    } catch (error) {
      setFeedback({ ok: false, text: error instanceof Error ? error.message : 'Unable to update balance.' });
    } finally { setBusy(false); }
  };

  return (
    <section className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-[#168BFF]"><Coins className="h-5 w-5" /><span className="text-xs font-semibold uppercase tracking-[0.18em]">Economy control</span></div>
        <h2 className="mt-2 text-2xl font-bold text-white">Token Management</h2>
        <p className="mt-1 text-sm text-[#8D96A8]">Search a member and manually adjust their VEXRA Tokens balance.</p>
      </div>
      <form onSubmit={submitAllTokens} className="space-y-4 rounded-2xl border border-[#168BFF]/20 bg-[#0D1420] p-5">
        <div className="flex items-center gap-2 text-white"><Users className="h-4 w-4 text-[#168BFF]" /><h3 className="text-sm font-semibold">Add Tokens to All Users</h3></div>
        <p className="text-xs text-[#8D96A8]">Adds the specified amount to every registered account, including existing balances. Each account receives a transaction record.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-2 text-xs font-medium text-[#9BA5B5]">Tokens per user<input type="number" min="1" max="1000000000" step="1" value={allAmount} onChange={e => setAllAmount(e.target.value)} className="w-full rounded-xl border border-white/10 bg-[#080B10] px-3 py-3 text-sm text-white outline-none focus:border-[#168BFF]/60" /></label>
          <label className="space-y-2 text-xs font-medium text-[#9BA5B5]">Reason (required)<input value={allReason} onChange={e => setAllReason(e.target.value)} maxLength={300} placeholder="e.g. Community-wide bonus" className="w-full rounded-xl border border-white/10 bg-[#080B10] px-3 py-3 text-sm text-white outline-none focus:border-[#168BFF]/60" /></label>
        </div>
        <button disabled={allBusy || !allReason.trim()} className="inline-flex items-center gap-2 rounded-xl bg-[#168BFF] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{allBusy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}{allBusy ? 'Applying to all users…' : 'Add Tokens to All Users'}</button>
      </form>
      <form onSubmit={searchUser} className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#0D1016] p-4 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687386]" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Username or email address" className="w-full rounded-xl border border-white/10 bg-[#080B10] py-3 pl-10 pr-3 text-sm text-white outline-none focus:border-[#168BFF]/60" />
        </div>
        <button disabled={loading || !query.trim()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#168BFF] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"><Search className="h-4 w-4" />{loading ? 'Searching…' : 'Find user'}</button>
      </form>
      {feedback && <div className={`rounded-xl border px-4 py-3 text-sm ${feedback.ok ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300' : 'border-rose-500/20 bg-rose-500/10 text-rose-300'}`}>{feedback.text}</div>}
      {user && <>
        <div className="rounded-2xl border border-[#168BFF]/20 bg-gradient-to-br from-[#101B2A] to-[#0D1016] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><p className="text-xs uppercase tracking-wider text-[#8190A5]">Selected account</p><h3 className="mt-1 text-lg font-bold text-white">@{user.username}</h3><p className="text-sm text-[#8792A5]">{user.email}</p></div>
            <div className="text-right"><p className="text-xs text-[#8792A5]">Current balance</p><p className="mt-1 text-3xl font-bold tabular-nums text-white">{user.balance.toLocaleString()} <span className="text-sm text-[#168BFF]">VEXRA</span></p></div>
          </div>
        </div>
        <form onSubmit={submitAdjustment} className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0D1016] p-5">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setMode('add')} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${mode === 'add' ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30' : 'bg-white/[0.04] text-[#9BA5B5]'}`}><Plus className="h-4 w-4" />Add Tokens</button>
            <button type="button" onClick={() => setMode('remove')} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${mode === 'remove' ? 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30' : 'bg-white/[0.04] text-[#9BA5B5]'}`}><Minus className="h-4 w-4" />Remove Tokens</button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-xs font-medium text-[#9BA5B5]">Amount<input type="number" min="1" step="1" value={amount} onChange={e => setAmount(e.target.value)} className="w-full rounded-xl border border-white/10 bg-[#080B10] px-3 py-3 text-sm text-white outline-none focus:border-[#168BFF]/60" /></label>
            <label className="space-y-2 text-xs font-medium text-[#9BA5B5]">Reason (required)<input value={reason} onChange={e => setReason(e.target.value)} maxLength={300} placeholder="e.g. Community event reward" className="w-full rounded-xl border border-white/10 bg-[#080B10] px-3 py-3 text-sm text-white outline-none focus:border-[#168BFF]/60" /></label>
          </div>
          <button disabled={busy || !reason.trim()} className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 ${mode === 'add' ? 'bg-emerald-600' : 'bg-rose-600'}`}>{busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : mode === 'add' ? <Plus className="h-4 w-4" /> : <Minus className="h-4 w-4" />}{busy ? 'Saving…' : mode === 'add' ? 'Add Tokens' : 'Remove Tokens'}</button>
        </form>
        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0D1016]">
          <div className="flex items-center gap-2 border-b border-white/[0.06] px-5 py-4"><History className="h-4 w-4 text-[#168BFF]" /><h3 className="text-sm font-semibold text-white">Recent token transactions</h3></div>
          {transactions.length === 0 ? <p className="p-5 text-sm text-[#8490A2]">No transactions recorded yet.</p> : <div className="divide-y divide-white/[0.05]">{transactions.map(tx => <div key={tx.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"><div className="min-w-0"><p className="truncate text-sm text-white">{tx.description || tx.type}</p><p className="text-xs text-[#758196]">{new Date(tx.createdAt).toLocaleString()}</p></div><div className="text-right"><p className={`text-sm font-semibold tabular-nums ${tx.amount >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{tx.amount > 0 ? '+' : ''}{tx.amount.toLocaleString()}</p><p className="text-xs text-[#758196]">Balance: {tx.balanceAfter.toLocaleString()}</p></div></div>)}</div>}
        </div>
      </>}
    </section>
  );
}
