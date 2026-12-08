import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Users, Coins } from 'lucide-react';
import { api } from '../../lib/api';

type RewardData = Awaited<ReturnType<typeof api.getRewards>>;

export function RewardsPanel() {
  const [data, setData] = useState<RewardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const load = useCallback(async () => {
    try { setData(await api.getRewards()); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Could not load rewards.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const copy = async () => {
    if (!data) return;
    try { await navigator.clipboard.writeText(data.referral.code); setNotice('Referral code copied.'); }
    catch { setNotice('Copy is unavailable in this browser.'); }
  };
  const claim = async (id: string) => {
    setBusy(id); setNotice('');
    try {
      const result = await api.claimReward(id);
      setNotice(result.message + ' Order ID: ' + result.claim.orderId);
      await load();
      window.setTimeout(() => window.location.assign(result.discordUrl), 1800);
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Unable to claim reward.'); }
    finally { setBusy(''); }
  };
  if (loading) return <div className="p-6 text-white/60">Loading referral rewards…</div>;
  if (!data) return <div className="p-6 text-rose-300">{notice || 'Rewards are unavailable.'}</div>;
  return <div className="space-y-7 p-4 sm:p-6">
    <div><h2 className="text-2xl font-bold text-white">Referral & Rewards</h2><p className="mt-1 text-sm text-white/50">Invite friends, earn points and redeem rewards.</p></div>
    {notice && <div className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-sm text-white/75">{notice}</div>}
    <div className="grid gap-4 sm:grid-cols-3">
      <div className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><p className="text-xs text-white/45">Your referral code</p><div className="mt-2 flex items-center justify-between gap-2"><strong className="font-mono text-xl tracking-widest text-white">{data.referral.code}</strong><button onClick={copy} className="rounded-lg border border-white/10 p-2 text-white hover:bg-white/10" aria-label="Copy referral code"><Copy size={17}/></button></div></div>
      <div className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><p className="flex items-center gap-2 text-xs text-white/45"><Coins size={15}/> Points balance</p><strong className="mt-2 block text-3xl text-white">{data.referral.points}</strong></div>
      <div className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><p className="flex items-center gap-2 text-xs text-white/45"><Users size={15}/> Invited accounts</p><strong className="mt-2 block text-3xl text-white">{data.referral.invitedCount}</strong><p className="mt-1 text-xs text-white/40">100 points after each email verification</p></div>
    </div>
    <section><h3 className="mb-3 text-lg font-semibold text-white">Rewards catalog</h3>
      {data.rewards.length ? <div className="grid gap-3">{data.rewards.map(reward => <article key={reward.id} className="rounded-2xl border border-white/10 bg-[#111318] p-3 sm:p-4">
        <div className="flex items-center gap-3 sm:gap-4">
          {reward.image_url ? <img src={reward.image_url} alt="" className="h-20 w-20 shrink-0 rounded-xl border border-white/10 object-cover sm:h-24 sm:w-24" loading="lazy"/> : <div className="h-20 w-20 shrink-0 rounded-xl border border-white/10 bg-white/[.04] sm:h-24 sm:w-24"/>}
          <div className="min-w-0 flex-1"><h4 className="font-semibold text-white">{reward.name}</h4><p className="mt-1 line-clamp-3 text-sm text-white/55">{reward.description}</p></div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/[.07] pt-3"><span className="text-sm font-semibold text-[#ff6687]">{reward.points_cost} points</span><button disabled={busy === reward.id || data.referral.points < reward.points_cost} onClick={() => void claim(reward.id)} className="rounded-xl bg-[#ff4169] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy === reward.id ? 'Claiming…' : 'Claim reward'}</button></div>
      </article>)}</div> : <p className="rounded-xl border border-white/10 p-5 text-sm text-white/45">No rewards are available yet.</p>}
    </section>
    <section><h3 className="mb-3 text-lg font-semibold text-white">Reward Status</h3><div className="overflow-x-auto rounded-2xl border border-white/10"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-white/[.04] text-xs text-white/45"><tr><th className="p-3">Order ID</th><th className="p-3">Reward</th><th className="p-3">Points</th><th className="p-3">Status</th></tr></thead><tbody>{data.claims.length ? data.claims.map(c => <tr key={c.id} className="border-t border-white/[.07] text-white/75"><td className="p-3 font-mono">{c.order_id}</td><td className="p-3">{c.reward_name}</td><td className="p-3">{c.points_cost}</td><td className="p-3">{c.status}</td></tr>) : <tr><td colSpan={4} className="p-5 text-center text-white/40">No reward claims yet.</td></tr>}</tbody></table></div></section>
    <section><h3 className="mb-3 text-lg font-semibold text-white">Invitation history</h3><div className="space-y-2">{data.referral.invited.length ? data.referral.invited.map(item => <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.025] p-3"><div><p className="font-medium text-white">@{item.username}</p><p className="text-xs text-white/40">{new Date(item.createdAt).toLocaleDateString()}</p></div><span className={item.verified ? 'text-xs text-emerald-300' : 'text-xs text-amber-300'}>{item.verified ? '+100 points awarded' : 'Awaiting email verification'}</span></div>) : <p className="rounded-xl border border-white/10 p-4 text-sm text-white/45">You have not invited anyone yet.</p>}</div></section>
  </div>;
}
