import React, { useEffect, useState } from 'react';
import { Coins, Users, ShieldPlus, History } from 'lucide-react';
import { api } from '../../lib/api';

type ShopData = Awaited<ReturnType<typeof api.getTokenShop>>;
type ClanData = Awaited<ReturnType<typeof api.getClans>>;
type ProductsData = Awaited<ReturnType<typeof api.getShopProducts>>;

export function ShopPanel({ section }: { section: 'shop' | 'clans' }) {
  const [shop, setShop] = useState<ShopData | null>(null);
  const [clans, setClans] = useState<ClanData | null>(null);
  const [products, setProducts] = useState<ProductsData | null>(null);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    const [wallet, clanData, productData] = await Promise.all([api.getTokenShop(), api.getClans(), api.getShopProducts()]);
    setShop(wallet);
    setClans(clanData);
    setProducts(productData);
  };
  useEffect(() => {
    let alive = true;
    Promise.all([api.getTokenShop(), api.getClans(), api.getShopProducts()])
      .then(([wallet, clanData, productData]) => { if (alive) { setShop(wallet); setClans(clanData); setProducts(productData); } })
      .catch(e => { if (alive) setNotice(e instanceof Error ? e.message : 'Could not load Shop.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const buy = async (id: string) => {
    setBusy(id); setNotice('');
    try { const result = await api.buyTokenPack(id); window.location.assign(result.url); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Checkout could not be started.'); setBusy(''); }
  };
  const buyProduct = async (id: string, method: 'stripe' | 'tokens') => {
    const key = method + ':' + id; setBusy(key); setNotice('');
    try {
      if (method === 'stripe') { const result = await api.checkoutShopProduct(id); window.location.assign(result.url); return; }
      const result = await api.purchaseShopProduct(id);
      setNotice(result.status === 'pending_delivery' ? 'Payment complete. Your order is awaiting manual delivery.' : 'Purchase complete. Your reward has been added.');
      await refresh();
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Purchase could not be completed.'); }
    finally { setBusy(''); }
  };

  const create = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy('clan'); setNotice('');
    try {
      const result = await api.createClan({ name, tag, description });
      setNotice(result.message); setName(''); setTag(''); setDescription('');
      await refresh();
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Could not create clan.'); }
    finally { setBusy(''); }
  };

  if (loading) return <div className="p-6 text-white/60">Loading VEXRA Shop…</div>;
  if (!shop || !clans || !products) return <div className="p-6 text-rose-300">{notice || 'Shop is unavailable.'}</div>;

  return <div className="space-y-6 p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-[.2em] text-sky-300">VEXRA ECONOMY</p><h2 className="mt-1 text-2xl font-bold text-white">{section === 'shop' ? 'Tokens Shop' : 'VEXRA Clans'}</h2><p className="mt-1 text-sm text-white/50">{section === 'shop' ? 'Top up your wallet and use Tokens across VEXRA.' : 'Create a clan, gather members and build your community.'}</p></div>
      <div className="rounded-2xl border border-sky-400/20 bg-sky-400/[.07] px-5 py-3"><p className="flex items-center gap-2 text-xs text-sky-200/70"><Coins size={14}/> Token balance</p><strong className="mt-1 block text-2xl text-white">{shop.balance.toLocaleString()} <span className="text-sm font-medium text-sky-200">VEXRA</span></strong></div>
    </div>
    {notice && <div className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-sm text-white/75">{notice}</div>}
    {section === 'shop' ? <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shop.packs.map((pack, index) => <article key={pack.id} className="rounded-2xl border border-sky-300/15 bg-[#111923] p-5">
          <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wider text-sky-200/60">TOKEN PACK {index + 1}</span><Coins className="text-sky-300" size={19}/></div>
          <p className="mt-4 text-3xl font-bold text-white">{pack.tokens.toLocaleString()}</p><p className="text-sm text-white/45">VEXRA Tokens</p>
          <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[.08] pt-4"><strong className="text-xl text-white">€{pack.priceEur.toFixed(2)}</strong><button disabled={!!busy} onClick={() => void buy(pack.id)} className="rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50">{busy === pack.id ? 'Opening…' : 'Buy Tokens'}</button></div>
        </article>)}
      </div>
      {products.products.length > 0 && <section><div className="mb-3"><h3 className="text-xl font-bold text-white">VEXRA Products</h3><p className="mt-1 text-sm text-white/45">Digital perks, subscriptions and rewards.</p></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{products.products.map(product => <article key={product.id} className="rounded-2xl border border-white/10 bg-[#111923] p-5">{product.imageUrl && <img src={product.imageUrl} alt="" className="mb-4 h-32 w-full rounded-xl object-cover"/>}<p className="text-xs font-semibold uppercase tracking-wider text-sky-200/60">{product.category} · {product.rewardType}</p><h4 className="mt-2 text-lg font-bold text-white">{product.name}</h4>{product.description && <p className="mt-1 text-sm text-white/45">{product.description}</p>}<div className="mt-4 flex flex-wrap gap-2">{product.stripeEnabled === 1 && <button disabled={!!busy} onClick={() => void buyProduct(product.id,'stripe')} className="rounded-xl bg-sky-500 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">{busy === 'stripe:'+product.id ? 'Opening…' : '€'+(product.stripePriceCents/100).toFixed(2)}</button>}{product.tokenEnabled === 1 && <button disabled={!!busy || shop.balance < product.tokenPrice} onClick={() => void buyProduct(product.id,'tokens')} className="rounded-xl border border-sky-300/25 bg-sky-300/10 px-3 py-2 text-sm font-semibold text-sky-100 disabled:opacity-40">{busy === 'tokens:'+product.id ? 'Processing…' : product.tokenPrice.toLocaleString()+' Tokens'}</button>}</div></article>)}</div></section>}
      <section className="rounded-2xl border border-white/10 bg-white/[.025] p-5"><h3 className="flex items-center gap-2 font-semibold text-white"><History size={17}/> Recent transactions</h3><div className="mt-3 space-y-2">{shop.transactions.length ? shop.transactions.map(tx => <div key={tx.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[.06] py-2 text-sm"><div><p className="text-white">{tx.description}</p><p className="text-xs text-white/40">{new Date(tx.created_at).toLocaleString()}</p></div><div className="text-right"><p className={tx.amount >= 0 ? 'font-semibold text-emerald-300' : 'font-semibold text-rose-300'}>{tx.amount > 0 ? '+' : ''}{tx.amount.toLocaleString()}</p><p className="text-xs text-white/40">Balance: {tx.balance_after.toLocaleString()}</p></div></div>) : <p className="text-sm text-white/40">No transactions yet.</p>}</div></section>
    </> : <>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <form onSubmit={create} className="space-y-4 rounded-2xl border border-white/10 bg-[#111923] p-5">
          <div><h3 className="flex items-center gap-2 font-semibold text-white"><ShieldPlus size={18}/> Create a clan</h3><p className="mt-1 text-sm text-white/45">One-time creation cost: 2,000 Tokens.</p></div>
          <label className="block text-xs text-white/60">Clan name<input required minLength={3} maxLength={32} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-sky-400" placeholder="Your clan name"/></label>
          <label className="block text-xs text-white/60">Guild Tag (3–5 letters/numbers)<input required minLength={3} maxLength={5} value={tag} onChange={e => setTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 font-mono text-sm uppercase text-white outline-none focus:border-sky-400" placeholder="VXR"/></label>
          <label className="block text-xs text-white/60">Description<textarea maxLength={500} value={description} onChange={e => setDescription(e.target.value)} className="mt-1 min-h-24 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none focus:border-sky-400" placeholder="What is your clan about?"/></label>
          <button disabled={busy === 'clan' || !!clans.membership || shop.balance < 2000} className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 disabled:opacity-40">{busy === 'clan' ? 'Creating…' : clans.membership ? 'Already in a clan' : 'Create clan · 2,000 Tokens'}</button>
          {shop.balance < 2000 && <p className="text-xs text-amber-300">You need { (2000 - shop.balance).toLocaleString() } more Tokens. Visit Shop to top up.</p>}
        </form>
        <section className="rounded-2xl border border-white/10 bg-[#111923] p-5"><h3 className="flex items-center gap-2 font-semibold text-white"><Users size={18}/> Community clans</h3><div className="mt-4 space-y-3">{clans.clans.length ? clans.clans.map(clan => <article key={clan.id} className="rounded-xl border border-white/[.08] bg-black/15 p-4"><div className="flex items-center justify-between gap-3"><div><h4 className="font-semibold text-white">{clan.name}</h4><p className="mt-1 text-xs text-sky-200">[{clan.tag}] · {clan.memberCount} members</p></div><span className="rounded-lg border border-white/10 px-2 py-1 text-xs text-white/50">VEXRA Clan</span></div>{clan.description && <p className="mt-2 text-sm text-white/50">{clan.description}</p>}</article>) : <p className="text-sm text-white/40">No clans have been created yet. Be the first.</p>}</div></section>
      </div>
    </>}
  </div>;
}
