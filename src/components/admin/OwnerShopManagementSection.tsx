import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api';

type Product = Awaited<ReturnType<typeof api.getAdminShopProducts>>['products'][number];
type Order = Awaited<ReturnType<typeof api.getAdminShopOrders>>['orders'][number];
const empty = {
  name: '', description: '', imageUrl: '', category: 'general',
  rewardType: 'manual', rewardConfig: '{}',
  stripeEnabled: true, stripePriceEur: '4.99',
  tokenEnabled: false, tokenPrice: '500', active: true,
};

export function OwnerShopManagementSection() {
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try { const [result, orderResult] = await Promise.all([api.getAdminShopProducts(), api.getAdminShopOrders()]); setProducts(result.products); setOrders(orderResult.orders); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to load the shop catalog.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const reset = () => { setEditing(null); setForm(empty); setError(''); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const rewardConfig = JSON.parse(form.rewardConfig || '{}');
      if (!rewardConfig || typeof rewardConfig !== 'object' || Array.isArray(rewardConfig)) {
        throw new Error('Reward configuration must be a JSON object.');
      }
      const payload = {
        name: form.name.trim(), description: form.description.trim(), imageUrl: form.imageUrl.trim(),
        category: form.category.trim(), rewardType: form.rewardType, rewardConfig,
        stripeEnabled: form.stripeEnabled, stripePriceCents: Math.round(Number(form.stripePriceEur) * 100),
        tokenEnabled: form.tokenEnabled, tokenPrice: Number(form.tokenPrice), active: form.active,
      };
      if (editing) await api.updateAdminShopProduct(editing, payload);
      else await api.createAdminShopProduct(payload);
      reset();
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save product.'); }
    finally { setBusy(false); }
  };

  const edit = (p: Product) => {
    setEditing(p.id);
    setForm({
      name: p.name, description: p.description, imageUrl: p.imageUrl, category: p.category,
      rewardType: p.rewardType, rewardConfig: JSON.stringify(JSON.parse(p.rewardConfigJson || '{}'), null, 2),
      stripeEnabled: Boolean(p.stripeEnabled), stripePriceEur: (p.stripePriceCents / 100).toFixed(2),
      tokenEnabled: Boolean(p.tokenEnabled), tokenPrice: String(p.tokenPrice), active: Boolean(p.active),
    });
    setError('');
  };

  const updateOrder = async (id: string, status: 'pending_delivery' | 'completed' | 'failed') => {
    try { await api.updateAdminShopOrderStatus(id, status); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to update order status.'); }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this VEXRA Shop product? Existing order records will be retained.')) return;
    try { await api.deleteAdminShopProduct(id); if (editing === id) reset(); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to delete product.'); }
  };

  return <div className="space-y-7">
    <section className="rounded-2xl border border-white/10 bg-white/[.025] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-xl font-bold text-white">{editing ? 'Edit shop product' : 'Create shop product'}</h2>
          <p className="mt-1 text-sm text-white/45">Configure the product, payment methods and automatic or manual reward delivery.</p></div>
        {editing && <button type="button" onClick={reset} className="rounded-lg border border-white/10 px-3 py-2 text-sm text-white">Cancel edit</button>}
      </div>
      <form onSubmit={save} className="mt-5 grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-xs text-white/60">Product name
          <input required maxLength={80} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="VEXRA Premium" className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white"/>
        </label>
        <label className="space-y-1 text-xs text-white/60">Category
          <input maxLength={40} value={form.category} onChange={e=>setForm({...form,category:e.target.value})} placeholder="general" className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white"/>
        </label>
        <label className="space-y-1 text-xs text-white/60">Reward type
          <select value={form.rewardType} onChange={e=>setForm({...form,rewardType:e.target.value})} className="w-full rounded-xl border border-white/10 bg-[#15171d] px-4 py-3 text-sm text-white">
            <option value="premium">Premium Subscription</option><option value="tokens">VEXRA Tokens</option>
            <option value="image-host">Image Hosting</option><option value="badge">Badge</option>
            <option value="custom">Custom Reward</option><option value="manual">Manual Delivery</option>
          </select>
        </label>
        <label className="space-y-1 text-xs text-white/60">Image URL
          <input value={form.imageUrl} onChange={e=>setForm({...form,imageUrl:e.target.value})} placeholder="https://…" className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white"/>
        </label>
        <label className="space-y-1 text-xs text-white/60 md:col-span-2">Description
          <textarea maxLength={1000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Describe this product…" className="min-h-20 w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white"/>
        </label>
        <label className="space-y-1 text-xs text-white/60 md:col-span-2">Reward configuration (JSON)
          <textarea value={form.rewardConfig} onChange={e=>setForm({...form,rewardConfig:e.target.value})} spellCheck={false} placeholder={'{}'} className="min-h-24 w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 font-mono text-xs text-white"/>
          <span className="block text-[11px] text-white/35">Tokens: {"{ \"tokens\": 1000 }"} · Premium: {"{ \"durationDays\": 30 }"} (0 = permanent) · Badge: {"{ \"badgeId\": \"badge-id\" }"}</span>
        </label>
        <div className="rounded-xl border border-white/10 bg-black/15 p-4">
          <label className="flex items-center gap-2 text-sm font-medium text-white"><input type="checkbox" checked={form.stripeEnabled} onChange={e=>setForm({...form,stripeEnabled:e.target.checked})} className="accent-[#168BFF]"/> Stripe payment</label>
          <label className="mt-3 block space-y-1 text-xs text-white/60">Price (EUR)
            <input type="number" min="0.01" step="0.01" value={form.stripePriceEur} onChange={e=>setForm({...form,stripePriceEur:e.target.value})} disabled={!form.stripeEnabled} className="w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white disabled:opacity-40"/>
          </label>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/15 p-4">
          <label className="flex items-center gap-2 text-sm font-medium text-white"><input type="checkbox" checked={form.tokenEnabled} onChange={e=>setForm({...form,tokenEnabled:e.target.checked})} className="accent-[#168BFF]"/> VEXRA Tokens payment</label>
          <label className="mt-3 block space-y-1 text-xs text-white/60">Token price
            <input type="number" min="1" step="1" value={form.tokenPrice} onChange={e=>setForm({...form,tokenPrice:e.target.value})} disabled={!form.tokenEnabled} className="w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white disabled:opacity-40"/>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm text-white/70 md:col-span-2"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})} className="accent-[#168BFF]"/> Product is active and visible in the shop</label>
        {error && <p className="text-sm text-rose-300 md:col-span-2">{error}</p>}
        <div className="md:col-span-2"><button disabled={busy} className="rounded-xl bg-[#168BFF] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : editing ? 'Save product changes' : 'Create product'}</button></div>
      </form>
    </section>

    <section>
      <div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-bold text-white">Product catalog</h2><span className="text-xs text-white/40">{products.length} products</span></div>
      {loading ? <p className="text-sm text-white/45">Loading products…</p> : products.length === 0 ? <p className="rounded-xl border border-white/10 p-6 text-sm text-white/45">No products yet. Create your first VEXRA Shop product above.</p> :
        <div className="space-y-2">{products.map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.025] p-4">
          <div className="min-w-0"><p className="font-semibold text-white">{p.name}</p><p className="mt-1 text-xs text-white/45">{p.rewardType} · {p.category}</p>
            <p className="mt-1 text-xs text-white/50">{p.stripeEnabled ? `Stripe €${(p.stripePriceCents/100).toFixed(2)}` : ''}{p.stripeEnabled && p.tokenEnabled ? ' · ' : ''}{p.tokenEnabled ? `${p.tokenPrice} Tokens` : ''}</p>
            <p className="mt-1 text-[11px] text-white/35">{p.active ? 'Active' : 'Inactive'}</p></div>
          <div className="flex gap-2"><button type="button" onClick={()=>edit(p)} className="rounded-lg border border-white/10 px-3 py-2 text-sm text-white">Edit</button><button type="button" onClick={()=>void remove(p.id)} className="rounded-lg border border-rose-400/20 px-3 py-2 text-sm text-rose-300">Delete</button></div>
        </div>)}</div>}
    </section>
    <section>
      <div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-bold text-white">Shop orders & delivery</h2><span className="text-xs text-white/40">{orders.length} recent orders</span></div>
      {orders.length === 0 ? <p className="rounded-xl border border-white/10 p-6 text-sm text-white/45">No shop orders yet.</p> :
        <div className="space-y-2">{orders.map(order => <div key={order.id} className="grid gap-3 rounded-xl border border-white/10 bg-white/[.025] p-4 md:grid-cols-[1fr_auto] md:items-center">
          <div><p className="font-semibold text-white">{order.productName} · @{order.username}</p><p className="mt-1 text-xs text-white/45">{order.paymentMethod === 'stripe' ? 'Stripe' : 'VEXRA Tokens'} · {order.currency === 'eur' ? '€'+(order.amountPaid/100).toFixed(2) : order.amountPaid.toLocaleString()+' Tokens'} · {new Date(order.createdAt).toLocaleString()}</p><p className="mt-1 text-[11px] text-white/35">{order.rewardType} · Order {order.id}</p></div>
          <select value={order.status} onChange={e=>void updateOrder(order.id,e.target.value as 'pending_delivery'|'completed'|'failed')} className="rounded-lg border border-white/10 bg-[#15171d] px-3 py-2 text-sm text-white">{(order.status === 'pending' || order.status === 'paid') && <option value={order.status} disabled>{order.status === 'paid' ? 'Paid' : 'Pending'}</option>}<option value="pending_delivery">Pending delivery</option><option value="completed">Completed</option><option value="failed">Failed</option></select>
        </div>)}</div>}
    </section>
  </div>;
}
