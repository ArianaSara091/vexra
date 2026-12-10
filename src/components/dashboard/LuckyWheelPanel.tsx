import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Clock3, Coins, Crown, Gift, History, Loader2, Palette, Sparkles, WandSparkles } from 'lucide-react';
import { api } from '../../lib/api';

const SEGMENTS = [
  { key: 'premium', label: 'Premium 7 days', chance: 5, color: '#A855F7', icon: Crown },
  { key: 'custom_badge', label: 'Custom Badge', chance: 15, color: '#F59E0B', icon: BadgeCheck },
  { key: 'tokens_100', label: '100 Tokens', chance: 35, color: '#10B981', icon: Coins },
  { key: 'tokens_400', label: '400 Tokens', chance: 20, color: '#0EA5E9', icon: Coins },
  { key: 'tokens_800', label: '800 Tokens', chance: 15, color: '#6366F1', icon: Coins },
  { key: 'profile_theme', label: 'Profile Theme', chance: 7, color: '#EC4899', icon: Palette },
  { key: 'profile_effect', label: 'Special Effect', chance: 3, color: '#F97316', icon: WandSparkles },
];

const polar = (radius: number, angle: number) => {
  const radians = (angle - 90) * Math.PI / 180;
  return { x: 200 + radius * Math.cos(radians), y: 200 + radius * Math.sin(radians) };
};

const segmentPath = (start: number, end: number) => {
  const a = polar(184, start);
  const b = polar(184, end);
  return `M 200 200 L ${a.x} ${a.y} A 184 184 0 ${end - start > 180 ? 1 : 0} 1 ${b.x} ${b.y} Z`;
};

export function LuckyWheelPanel() {
  const [status, setStatus] = useState<Awaited<ReturnType<typeof api.getLuckyWheelStatus>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<{ label: string; status: string; spinType: 'free' | 'premium' } | null>(null);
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
        setResult({ ...response.reward, spinType: response.spinType });
        setSpinning(false);
        void load();
      }, 3600);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Spin failed.');
      setSpinning(false);
      void load();
    }
  };

  let angle = 0;
  const slices = SEGMENTS.map((item) => {
    const start = angle;
    angle += item.chance * 3.6;
    return { ...item, start, end: angle, middle: start + (item.chance * 1.8) };
  });

  return <section className="mx-auto max-w-5xl space-y-6">
    <div className="overflow-hidden rounded-[30px] border border-violet-300/20 bg-[radial-gradient(ellipse_at_top,rgba(124,58,237,.18),transparent_48%),linear-gradient(145deg,#171526,#0d111b_58%,#090d15)] p-5 shadow-[0_24px_80px_rgba(0,0,0,.28)] sm:p-8">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-300/25 bg-violet-400/10 text-violet-200"><Sparkles className="h-6 w-6" /></span>
        <div><p className="text-[11px] font-bold uppercase tracking-[0.24em] text-violet-300">VEXRA Community</p><h2 className="text-2xl font-black tracking-tight text-white">Lucky Wheel</h2></div>
      </div>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">Free members get one spin every 24 hours. Premium members get one additional spin.</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_290px] lg:items-center">
        <div className="relative mx-auto w-full max-w-[440px] px-2 pt-5">
          <div className="absolute left-1/2 top-0 z-20 -translate-x-1/2 drop-shadow-[0_4px_8px_rgba(0,0,0,.7)]">
            <div className="h-0 w-0 border-x-[17px] border-t-[31px] border-x-transparent border-t-[#F8D477]" />
            <div className="mx-auto -mt-[30px] h-0 w-0 border-x-[11px] border-t-[21px] border-x-transparent border-t-[#fff1bd]" />
          </div>
          <div className="rounded-full bg-[linear-gradient(145deg,#f8e6a8,#8e6b2e_18%,#fff0bd_34%,#654a20_52%,#f3d98c_72%,#735323)] p-[10px] shadow-[0_0_0_2px_rgba(255,255,255,.12),0_0_55px_rgba(168,85,247,.22),inset_0_2px_8px_rgba(255,255,255,.8)]">
            <div className="rounded-full bg-[#15131e] p-[5px] shadow-[inset_0_3px_12px_rgba(0,0,0,.9)]">
              <svg viewBox="0 0 400 400" className="block h-auto w-full overflow-visible" style={{ transform: `rotate(${rotation}deg)`, transition: spinning ? 'transform 3.6s cubic-bezier(.10,.72,.08,1)' : 'none', filter: 'drop-shadow(0 5px 8px rgba(0,0,0,.38))' }} role="img" aria-label="Lucky Wheel with seven rewards and their winning chances">
                <circle cx="200" cy="200" r="190" fill="#17131f" stroke="#f8dfa0" strokeWidth="3" />
                {slices.map((item) => {
                  const point = polar(119, item.middle);
                  const Icon = item.icon;
                  return <g key={item.key}>
                    <path d={segmentPath(item.start, item.end)} fill={item.color} stroke="#fff" strokeOpacity=".58" strokeWidth="2.2" />
                    <path d={`M 200 200 L ${polar(184, item.start).x} ${polar(184, item.start).y}`} stroke="#fff" strokeOpacity=".42" strokeWidth="2" />
                    <text x={point.x} y={point.y - 5} fill="white" textAnchor="middle" fontSize={item.chance <= 5 ? 10 : 12} fontWeight="800" style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,.28)', strokeWidth: 2 }}>{item.chance}%</text>
                    <text x={point.x} y={point.y + 10} fill="white" textAnchor="middle" fontSize="8.5" fontWeight="700">{item.chance <= 7 ? item.label.split(' ')[0] : item.label.split(' ').slice(0, 2).join(' ')}</text>
                  </g>;
                })}
                <circle cx="200" cy="200" r="43" fill="#0d0e17" stroke="#f7df9d" strokeWidth="5" />
                <circle cx="200" cy="200" r="34" fill="url(#hub)" stroke="rgba(255,255,255,.22)" />
                <defs><radialGradient id="hub"><stop offset="0%" stopColor="#383044"/><stop offset="100%" stopColor="#101019"/></radialGradient></defs>
                <text x="200" y="196" fill="#fff2c7" textAnchor="middle" fontSize="12" fontWeight="900" letterSpacing="2">VEXRA</text>
                <text x="200" y="211" fill="#c4b5fd" textAnchor="middle" fontSize="8" fontWeight="800" letterSpacing="2">SPIN</text>
                <circle cx="200" cy="200" r="187" fill="none" stroke="rgba(255,255,255,.32)" strokeWidth="2" />
              </svg>
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-7 bottom-0 flex justify-between px-1 text-[9px] font-bold tracking-[.18em] text-amber-100/60"><span>LUCKY DROP</span><span>VEXRA REWARDS</span></div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-black/25 p-4 shadow-inner">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.18em] text-slate-400"><Clock3 className="h-3.5 w-3.5"/> Your next spin</p>
            <p className="mt-2 text-lg font-black text-white">{loading ? 'Loading…' : status?.eligible ? 'Available now' : 'Come back tomorrow'}</p>
            <p className="mt-1 text-xs text-slate-400">{status?.isPremium ? 'Premium: up to 2 spins every 24 hours.' : 'One free spin every 24 hours.'}</p>
            <div className="mt-3 space-y-1.5 text-xs"><p className={status?.freeSpinAvailable ? 'text-emerald-300' : 'text-slate-500'}>Free spin: {status?.freeSpinAvailable ? 'Available' : 'Used'}</p>{status?.isPremium && <p className={status.premiumSpinAvailable ? 'text-violet-300' : 'text-slate-500'}>Premium extra spin: {status.premiumSpinAvailable ? 'Available' : 'Used'}</p>}</div>
          </div>
          <button type="button" onClick={() => void spin()} disabled={loading || spinning || !status?.eligible} className="flex w-full items-center justify-center gap-2 rounded-xl border border-violet-300/30 bg-gradient-to-b from-violet-500 to-violet-700 px-5 py-4 text-sm font-extrabold text-white shadow-[0_8px_24px_rgba(109,40,217,.3),inset_0_1px_0_rgba(255,255,255,.25)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
            {spinning ? <><Loader2 className="h-4 w-4 animate-spin"/> Spinning…</> : <><Sparkles className="h-4 w-4"/> Spin the Wheel</>}
          </button>
          {result && <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/10 p-4"><p className="text-xs font-bold uppercase tracking-wider text-emerald-300">You won! · {result.spinType === 'premium' ? 'Premium extra spin' : 'Free spin'}</p><p className="mt-1 text-lg font-black text-white">{result.label}</p>{result.status !== 'delivered' && <p className="mt-1 text-xs text-slate-300">Your reward is registered for delivery by the VEXRA team.</p>}</div>}
          {error && <p className="text-sm text-rose-300">{error}</p>}
        </div>
      </div>
    </div>

    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.22em] text-violet-300">The prize pool</p><h3 className="mt-1 text-xl font-black text-white">Rewards you can win</h3></div><span className="rounded-full border border-white/10 bg-white/[.04] px-3 py-1 text-[11px] font-semibold text-slate-400">100% total chance</span></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {SEGMENTS.map((item) => {
          const Icon = item.icon;
          return <div key={item.key} className="group relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#171b28] to-[#0d111a] p-4 transition hover:-translate-y-0.5 hover:border-white/20">
            <div className="absolute -right-5 -top-5 h-20 w-20 rounded-full opacity-[.12] blur-2xl" style={{ background: item.color }} />
            <div className="flex items-start justify-between gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10" style={{ color: item.color, background: item.color + '18' }}><Icon className="h-5 w-5"/></span><span className="rounded-full px-2.5 py-1 text-xs font-black text-white" style={{ background: item.color + '30', border: '1px solid ' + item.color + '66' }}>{item.chance}%</span></div>
            <p className="relative mt-4 text-sm font-bold leading-5 text-white">{item.label}</p>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Chance to win</p>
          </div>;
        })}
      </div>
    </div>

    <div className="rounded-2xl border border-white/10 bg-[#10131A] p-5"><h3 className="mb-4 flex items-center gap-2 font-semibold text-white"><History className="h-4 w-4 text-violet-300"/> Recent spins</h3>{loading ? <p className="text-sm text-slate-400">Loading history…</p> : status?.history.length ? <div className="space-y-3">{status.history.map((item, index) => <div key={item.createdAt + index} className="flex items-center justify-between gap-3 border-b border-white/5 pb-2 text-sm"><span className="text-slate-200">{item.rewardLabel}</span><span className="text-xs text-slate-500">{new Date(item.createdAt).toLocaleDateString()}</span></div>)}</div> : <p className="text-sm text-slate-400">Your rewards will appear here.</p>}</div>
  </section>;
}
