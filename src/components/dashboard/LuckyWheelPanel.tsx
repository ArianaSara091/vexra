import React, { useCallback, useEffect, useState } from 'react';
import { Gift, History, Loader2, Sparkles } from 'lucide-react';
import { api } from '../../lib/api';

const SEGMENTS = [
  { label: 'Premium 7 days', chance: 5, color: '#A855F7' },
  { label: 'Custom Badge', chance: 15, color: '#F59E0B' },
  { label: '100 Tokens', chance: 35, color: '#10B981' },
  { label: '400 Tokens', chance: 20, color: '#0EA5E9' },
  { label: '800 Tokens', chance: 15, color: '#6366F1' },
  { label: 'Profile Theme', chance: 7, color: '#EC4899' },
  { label: 'Special Effect', chance: 3, color: '#F97316' },
];

export function LuckyWheelPanel() {
  const [status, setStatus] = useState<Awaited<ReturnType<typeof api.getLuckyWheelStatus>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<{ label: string; status: string } | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try { setStatus(await api.getLuckyWheelStatus()); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to load Lucky Wheel.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const spin = async () => {
    if (spinning || !status?.eligible) return;
    setSpinning(true); setError(''); setResult(null);
    try {
      const response = await api.spinLuckyWheel();
      setRotation((value) => value + 1800 + Math.floor(Math.random() * 360));
      window.setTimeout(() => {
        setResult(response.reward);
        setSpinning(false);
        void load();
      }, 2600);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Spin failed.');
      setSpinning(false);
      void load();
    }
  };

  return <section className="mx-auto max-w-5xl space-y-6">
    <div className="rounded-3xl border border-violet-400/20 bg-gradient-to-br from-[#171126] via-[#10121C] to-[#0B1018] p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-300/20 bg-violet-400/10 text-violet-200"><Sparkles className="h-6 w-6" /></span>
        <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">VEXRA Community</p><h2 className="text-2xl font-bold text-white">Lucky Wheel</h2></div>
      </div>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">Spin once every 24 hours and win Tokens, Premium, badges and exclusive profile rewards.</p>
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-center">
        <div className="relative mx-auto w-full max-w-[390px]">
          <div className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 text-3xl text-white drop-shadow-lg">▼</div>
          <div className="aspect-square rounded-full border-[10px] border-[#242238] p-2 shadow-[0_0_55px_rgba(168,85,247,.22)]">
            <div className="relative h-full w-full rounded-full border-4 border-white/10" style={{ background: 'conic-gradient(#A855F7 0deg 18deg,#F59E0B 18deg 72deg,#10B981 72deg 198deg,#0EA5E9 198deg 270deg,#6366F1 270deg 324deg,#EC4899 324deg 349.2deg,#F97316 349.2deg 360deg)', transform: `rotate(${rotation}deg)`, transition: spinning ? 'transform 2.6s cubic-bezier(.12,.78,.12,1)' : 'none' }}>
              <div className="absolute inset-[34%] flex items-center justify-center rounded-full border border-white/20 bg-[#11111B] shadow-xl"><span className="text-center text-xs font-black tracking-widest text-white">VEXRA<br/>SPIN</span></div>
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Your next spin</p>
            <p className="mt-2 text-lg font-bold text-white">{loading ? 'Loading…' : status?.eligible ? 'Available now' : 'Come back tomorrow'}</p>
            <p className="mt-1 text-xs text-slate-400">One free spin every 24 hours.</p>
          </div>
          <button type="button" onClick={() => void spin()} disabled={loading || spinning || !status?.eligible} className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-violet-950/40 transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50">
            {spinning ? <><Loader2 className="h-4 w-4 animate-spin"/> Spinning…</> : <><Sparkles className="h-4 w-4"/> Spin the Wheel</>}
          </button>
          {result && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/10 p-4"><p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">You won!</p><p className="mt-1 text-lg font-bold text-white">{result.label}</p>{result.status !== 'delivered' && <p className="mt-1 text-xs text-slate-300">Your reward is registered for delivery by the VEXRA team.</p>}</div>}
          {error && <p className="text-sm text-rose-300">{error}</p>}
        </div>
      </div>
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-2xl border border-white/10 bg-[#10131A] p-5"><h3 className="mb-4 flex items-center gap-2 font-semibold text-white"><Gift className="h-4 w-4 text-violet-300"/> Possible rewards</h3><div className="space-y-3">{SEGMENTS.map((item) => <div key={item.label} className="flex items-center justify-between gap-3 text-sm"><span className="flex items-center gap-2 text-slate-200"><span className="h-2.5 w-2.5 rounded-full" style={{ background: item.color }}/>{item.label}</span><strong className="text-white">{item.chance}%</strong></div>)}</div></div>
      <div className="rounded-2xl border border-white/10 bg-[#10131A] p-5"><h3 className="mb-4 flex items-center gap-2 font-semibold text-white"><History className="h-4 w-4 text-violet-300"/> Recent spins</h3>{loading ? <p className="text-sm text-slate-400">Loading history…</p> : status?.history.length ? <div className="space-y-3">{status.history.map((item, index) => <div key={item.createdAt + index} className="flex items-center justify-between gap-3 border-b border-white/5 pb-2 text-sm"><span className="text-slate-200">{item.rewardLabel}</span><span className="text-xs text-slate-500">{new Date(item.createdAt).toLocaleDateString()}</span></div>)}</div> : <p className="text-sm text-slate-400">Your rewards will appear here.</p>}</div>
    </div>
  </section>;
}
