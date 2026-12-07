import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api';

type AdminData = Awaited<ReturnType<typeof api.getAdminRewards>>;
const empty = { name: '', description: '', imageUrl: '', pointsCost: '100' };

export function OwnerRewardsManagementSection() {
  const [data, setData] = useState<AdminData | null>(null);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { setData(await api.getAdminRewards()); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load rewards.'); } }, []);
  useEffect(() => { void load(); }, [load]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const payload = { name: form.name, description: form.description, imageUrl: form.imageUrl, pointsCost: Number(form.pointsCost) };
      if (editing) await api.updateAdminReward(editing, { ...payload, active: true });
      else await api.createAdminReward(payload);
      setForm(empty); setEditing(null); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save reward.'); }
    finally { setBusy(false); }
  };
  const edit = (r: AdminData['rewards'][number]) => { setEditing(r.id); setForm({ name: r.name, description: r.description, imageUrl: r.image_url, pointsCost: String(r.points_cost) }); };
  const remove = async (id: string) => { if (!window.confirm('Delete this reward?')) return; try { await api.deleteAdminReward(id); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not delete reward.'); } };
  const status = async (id: string, value: 'Pending' | 'Pending Delivery' | 'Completed') => { try { await api.updateRewardClaimStatus(id, value); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not update order.'); } };
  return <div className="space-y-8">
    <section className="rounded-2xl border border-white/10 bg-white/[.025] p-5"><h2 className="text-xl font-bold text-white">{editing ? 'Edit reward' : 'Add reward'}</h2>
      <form onSubmit={save} className="mt-4 grid gap-3 md:grid-cols-2">
        <input required maxLength={80} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Reward name" className="rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white"/>
        <input required type="number" min="1" max="1000000" value={form.pointsCost} onChange={e=>setForm({...form,pointsCost:e.target.value})} placeholder="Points cost" className="rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white"/>
        <input value={form.imageUrl} onChange={e=>setForm({...form,imageUrl:e.target.value})} placeholder="Image URL (https://…)" className="rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white md:col-span-2"/>
        <textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} maxLength={1000} placeholder="Description" className="min-h-24 rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white md:col-span-2"/>
        <div className="flex gap-2"><button disabled={busy} className="rounded-xl bg-[#ff4169] px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : editing ? 'Save changes' : 'Add reward'}</button>{editing && <button type="button" onClick={()=>{setEditing(null);setForm(empty);}} className="rounded-xl border border-white/10 px-4 py-3 text-white">Cancel</button>}</div>
      </form>{error && <p className="mt-3 text-sm text-rose-300">{error}</p>}
    </section>
    <section><h2 className="mb-3 text-xl font-bold text-white">Rewards catalog</h2><div className="space-y-2">{data?.rewards.map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.025] p-4"><div><p className="font-semibold text-white">{r.name} · {r.points_cost} points</p><p className="text-sm text-white/45">{r.description}</p><p className="text-xs text-white/35">{r.active ? 'Active' : 'Inactive'}</p></div><div className="flex gap-2"><button onClick={()=>edit(r)} className="rounded-lg border border-white/10 px-3 py-2 text-sm text-white">Edit</button><button onClick={()=>void remove(r.id)} className="rounded-lg border border-rose-400/20 px-3 py-2 text-sm text-rose-300">Delete</button></div></div>)}</div></section>
    <section><h2 className="mb-3 text-xl font-bold text-white">Reward claims & delivery status</h2><div className="space-y-2">{data?.claims.map(c=><div key={c.id} className="grid gap-3 rounded-xl border border-white/10 bg-white/[.025] p-4 md:grid-cols-[1fr_auto] md:items-center"><div><p className="font-semibold text-white">{c.reward_name} · @{c.username}</p><p className="mt-1 text-xs text-white/45">Order {c.order_id} · {c.points_cost} points · {new Date(c.created_at).toLocaleString()}</p></div><select value={c.status} onChange={e=>void status(c.id,e.target.value as 'Pending'|'Pending Delivery'|'Completed')} className="rounded-lg border border-white/10 bg-[#15171d] px-3 py-2 text-sm text-white"><option>Pending</option><option>Pending Delivery</option><option>Completed</option></select></div>)}</div></section>
  </div>;
}
