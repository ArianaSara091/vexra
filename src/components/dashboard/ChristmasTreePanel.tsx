import React, { useEffect, useMemo, useState } from 'react';
import { Gift, Sparkles, TreePine } from 'lucide-react';
import { api } from '../../lib/api';

type Ornament = { id: string; username: string; color: string; createdAt: string };
type TreeData = {
  ornaments: Ornament[];
  decoratedToday: boolean;
  balance: number;
  totalOrnaments: number;
  roleEarned: boolean;
};

const ORNAMENT_COLORS = [
  { color: '#F87171', label: 'Ruby' },
  { color: '#FBBF24', label: 'Gold' },
  { color: '#60A5FA', label: 'Ice' },
  { color: '#34D399', label: 'Mint' },
  { color: '#C084FC', label: 'Lilac' },
  { color: '#F9A8D4', label: 'Pink' },
  { color: '#DCEBFA', label: 'Frost' },
  { color: '#B91C3A', label: 'Cranberry' },
  { color: '#263B73', label: 'Midnight' },
];

// 42 distinct positions keep the latest community ornaments visible without
// stacking several baubles on the same spot.
const TREE_SLOTS = Array.from({ length: 63 }, (_, index) => {
  const row = Math.floor(index / 9);
  const column = index % 9;
  const columnsInRow = row + 3;
  const centeredColumn = column - (columnsInRow - 1) / 2;
  return {
    left: 50 + centeredColumn * (row < 2 ? 7.2 : row < 4 ? 6.2 : 5.5),
    top: 17 + row * 8.5,
    visible: column < columnsInRow,
  };
}).filter((slot) => slot.visible);

export function ChristmasTreePanel() {
  const [tree, setTree] = useState<TreeData | null>(null);
  const [selectedColor, setSelectedColor] = useState(ORNAMENT_COLORS[0].color);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadTree = async () => {
    try {
      const result = await api.getChristmasTree();
      setTree(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the Christmas tree.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTree();
    const refreshInterval = window.setInterval(() => {
      void loadTree();
    }, 30000);
    return () => window.clearInterval(refreshInterval);
  }, []);

  const positionedOrnaments = useMemo(() => {
    if (!tree) return [];
    return tree.ornaments.map((ornament, index) => {
      const slot = TREE_SLOTS[index % TREE_SLOTS.length];
      return { ...ornament, left: slot.left, top: slot.top };
    });
  }, [tree]);

  const addOrnament = async () => {
    setAdding(true);
    setError('');
    setSuccess('');
    try {
      const result = await api.addChristmasOrnament(selectedColor);
      setSuccess(result.firstTime
        ? 'Your first ornament is on the tree! You earned 300 tokens and the Christmas Spirit badge.'
        : 'Your ornament is on the tree! You earned 300 tokens.');
      await loadTree();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add your ornament.');
      await loadTree();
    } finally {
      setAdding(false);
    }
  };

  if (loading) {
    return <div className="rounded-3xl border border-emerald-300/15 bg-[#0B1713] p-8 text-sm text-emerald-100/70">Loading the community tree…</div>;
  }

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-3xl border border-emerald-300/20 bg-[radial-gradient(ellipse_at_top,rgba(16,120,75,.22),transparent_58%),linear-gradient(145deg,#101C19,#090D0D_70%)] p-5 shadow-[0_20px_70px_rgba(0,0,0,.25)] sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-12 h-48 w-48 rounded-full bg-amber-300/[0.06] blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-emerald-300/75">VEXRA COMMUNITY EVENT</p>
            <h2 className="mt-2 flex items-center gap-2 text-2xl font-bold tracking-tight text-white sm:text-3xl"><TreePine className="h-7 w-7 text-emerald-300" /> Christmas Tree</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-emerald-50/65">One community tree, decorated by everyone. Add a bauble each day and leave your mark for the whole community to see.</p>
          </div>
          <div className="flex gap-2">
            <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
              <p className="text-[10px] uppercase tracking-wider text-white/45">On the tree</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-white">{tree?.totalOrnaments ?? 0}</p>
            </div>
            <div className="rounded-2xl border border-amber-200/15 bg-amber-200/[0.06] px-4 py-3">
              <p className="text-[10px] uppercase tracking-wider text-amber-100/55">Your tokens</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-amber-200">{tree?.balance ?? 0}</p>
            </div>
          </div>
        </div>

        <div className="relative mx-auto mt-5 flex min-h-[390px] max-w-[540px] items-center justify-center overflow-hidden rounded-3xl border border-emerald-200/10 bg-black/15 px-3 py-5">
          <div className="absolute inset-x-8 bottom-7 h-8 rounded-[50%] bg-emerald-300/[0.08] blur-xl" />
          <div className="relative h-[340px] w-[300px] max-w-full">
            <svg viewBox="0 0 300 340" className="absolute inset-0 h-full w-full drop-shadow-[0_16px_30px_rgba(0,0,0,.45)]" aria-label="VEXRA handcrafted community Christmas tree">
              <defs>
                <linearGradient id="vexraTreeMain" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#082D22"/><stop offset=".38" stopColor="#176B45"/><stop offset=".68" stopColor="#238456"/><stop offset="1" stopColor="#071F19"/></linearGradient>
                <linearGradient id="vexraTreeEdge" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#68C99A"/><stop offset="1" stopColor="#0B4934"/></linearGradient>
                <linearGradient id="vexraTrunk" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#4A2A19"/><stop offset=".5" stopColor="#A66D3E"/><stop offset="1" stopColor="#422617"/></linearGradient>
                <radialGradient id="vexraSnow"><stop stopColor="#F4FFF9" stopOpacity=".9"/><stop offset="1" stopColor="#B9E6D0" stopOpacity="0"/></radialGradient>
              </defs>
              <ellipse cx="150" cy="312" rx="96" ry="12" fill="#B7E9D1" opacity=".10"/>
              <path d="M132 235h36v70h-36z" fill="url(#vexraTrunk)"/>
              <path d="M150 14 91 103h31L66 174h45l-58 82h194l-58-82h45l-56-71h31L150 14Z" fill="url(#vexraTreeMain)" stroke="url(#vexraTreeEdge)" strokeWidth="2"/>
              <path d="M150 20 112 102l26-2-45 72 39-2-61 80 79-2V20Z" fill="#58B985" opacity=".16"/>
              <path d="M95 105c29 17 81 19 111 0M72 176c43 24 111 26 156 0M58 249c51 25 133 26 184 0" fill="none" stroke="#8ED6AF" strokeOpacity=".42" strokeWidth="5" strokeLinecap="round"/>
              <path d="M101 111c28 17 70 17 98 0M79 183c40 23 102 23 142 0M64 255c48 22 124 22 172 0" fill="none" stroke="#F6D98A" strokeOpacity=".8" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 9"/>
              <path d="M150 23 146 12l4-8 4 8Z" fill="#F6D98A" stroke="#FFF1B8" strokeWidth="1.5"/>
              <circle cx="150" cy="4" r="13" fill="url(#vexraSnow)" opacity=".5"/>
              <path d="M122 305h56" stroke="#D5B48B" strokeOpacity=".65" strokeWidth="3" strokeLinecap="round"/>
              <g fill="#DDF7E9" opacity=".55"><circle cx="89" cy="130" r="2"/><circle cx="205" cy="148" r="2.5"/><circle cx="115" cy="211" r="2"/><circle cx="184" cy="226" r="2.5"/><circle cx="78" cy="238" r="2"/></g>
            </svg>
            {positionedOrnaments.map((ornament, index) => (
              <span
                key={ornament.id}
                title={`${ornament.username}'s ornament`}
                className={`absolute z-10 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 border border-white/70 sm:h-4 sm:w-4 ${index % 5 === 0 ? 'rounded-[42%_42%_50%_50%]' : index % 4 === 0 ? 'rotate-45 rounded-[3px]' : 'rounded-full'}`}
                style={{
                  left: `${ornament.left}%`,
                  top: `${ornament.top}%`,
                  background: `radial-gradient(circle at 30% 24%, #FFFFFF 0%, ${ornament.color} 34%, ${ornament.color} 72%, #101820 145%)`,
                  boxShadow: `0 2px 5px rgba(0,0,0,.45), 0 0 12px ${ornament.color}88, inset -2px -2px 3px rgba(0,0,0,.25), inset 1px 1px 2px rgba(255,255,255,.65)`,
                }}
              >
                <span className="absolute left-1/2 top-[-4px] h-1.5 w-1.5 -translate-x-1/2 rounded-t-[2px] border border-white/50 bg-gradient-to-r from-[#9CA3AF] via-[#F8FAFC] to-[#64748B]" />
                <span className="absolute left-1/2 top-[-6px] h-[3px] w-[5px] -translate-x-1/2 rounded-t-full border border-amber-100/70" />
              </span>
            ))}
          </div>
          <div className="absolute bottom-3 left-0 right-0 text-center text-[10px] tracking-[0.2em] text-emerald-100/35">MADE TOGETHER ON VEXRA</div>
        </div>

        <div className="relative mx-auto mt-5 max-w-xl rounded-2xl border border-white/10 bg-black/20 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-white">Add your daily ornament</p>
              <p className="mt-1 text-xs text-white/50">Choose a color · one ornament per day</p>
            </div>
            <span className="rounded-full border border-amber-200/20 bg-amber-200/10 px-3 py-1.5 text-xs font-bold text-amber-200">+300 tokens</span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {ORNAMENT_COLORS.map((item) => (
              <button
                key={item.color}
                type="button"
                title={item.label}
                aria-label={item.label}
                aria-pressed={selectedColor === item.color}
                onClick={() => setSelectedColor(item.color)}
                className={`h-9 w-9 rounded-full border-2 transition ${selectedColor === item.color ? 'scale-110 border-white ring-2 ring-white/25' : 'border-white/20 hover:scale-105'}`}
                style={{ backgroundColor: item.color }}
              />
            ))}
            <button
              type="button"
              disabled={adding || Boolean(tree?.decoratedToday)}
              onClick={() => void addOrnament()}
              className="ml-auto inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-[#06130D] shadow-lg shadow-emerald-950/30 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Gift className="h-4 w-4" />
              {adding ? 'Adding…' : tree?.decoratedToday ? 'Come back tomorrow' : 'Place my ornament'}
            </button>
          </div>
          {tree?.decoratedToday && <p className="mt-3 text-xs text-emerald-200/75">You have decorated today. Your ornament will stay on the tree, and you can add another one tomorrow.</p>}
          {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
          {success && <p role="status" className="mt-3 text-xs text-emerald-300">{success}</p>}
        </div>
      </section>

      <section className="rounded-3xl border border-white/10 bg-[#0E1115] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-semibold text-white"><Sparkles className="h-5 w-5 text-amber-300" /> Christmas stream</h3>
            <p className="mt-1 text-xs text-[#8F9AA8]">A live-style feed of ornaments added by the community.</p>
          </div>
          <span className="rounded-full border border-emerald-300/15 bg-emerald-300/[0.07] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">Community feed</span>
        </div>
        <div className="mt-4 space-y-2">
          {tree?.ornaments.length ? [...tree.ornaments].slice(-12).reverse().map((ornament) => (
            <div key={ornament.id} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-3">
              <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/50 shadow-[0_0_10px_rgba(255,255,255,.12)]" style={{ backgroundColor: ornament.color }} />
              <p className="min-w-0 flex-1 truncate text-sm text-white"><span className="font-semibold">{ornament.username}</span><span className="text-white/55"> added a Christmas ornament</span></p>
              <time className="shrink-0 text-[10px] text-white/35">{new Date(ornament.createdAt).toLocaleDateString()}</time>
            </div>
          )) : (
            <div className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-white/45">The tree is waiting for its first ornament. Be the first!</div>
          )}
        </div>
      </section>

      <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-300/15 bg-emerald-400/[0.05] p-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-300/10 text-emerald-200"><Sparkles className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">Christmas Spirit</p>
          <p className="mt-0.5 text-xs text-white/55">A special event badge awarded automatically with your very first ornament.</p>
        </div>
        <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${tree?.roleEarned ? 'bg-emerald-300/15 text-emerald-200' : 'bg-white/[0.06] text-white/45'}`}>{tree?.roleEarned ? 'Unlocked' : 'Not unlocked yet'}</span>
      </section>
    </div>
  );
}
