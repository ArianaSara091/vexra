import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { AnalyticsResponse } from '../../types';

export function AnalyticsPanel() {
  const [range, setRange] = useState<'7d' | '30d' | 'all'>('7d');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = async (selectedRange: '7d' | '30d' | 'all') => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAnalytics(selectedRange);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics(range);
  }, [range]);

  const series = data?.series ?? [];
  const maxVal = Math.max(
    1,
    ...series.map((s) => Math.max(s.views, s.clicks))
  );

  // Build crisp SVG area + line paths
  const chartWidth = 640;
  const chartHeight = 180;
  const padX = 8;
  const padY = 12;
  const innerW = chartWidth - padX * 2;
  const innerH = chartHeight - padY * 2;

  const toPoints = (getter: (s: { views: number; clicks: number }) => number) => {
    if (series.length === 0) return [];
    return series.map((pt, i) => {
      const x = series.length === 1 ? padX + innerW / 2 : padX + (i / (series.length - 1)) * innerW;
      const y = padY + innerH - (getter(pt) / maxVal) * innerH;
      return { x, y };
    });
  };

  const viewPts = toPoints((s) => s.views);
  const clickPts = toPoints((s) => s.clicks);
  const viewLine = viewPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const clickLine = clickPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const viewArea =
    viewPts.length > 0
      ? `${viewLine} L${viewPts[viewPts.length - 1].x.toFixed(1)},${chartHeight - padY} L${viewPts[0].x.toFixed(1)},${chartHeight - padY} Z`
      : '';

  return (
    <div className="space-y-6">
      {/* Header + Range Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Real-Time Traffic & Engagement</h2>
          <p className="mt-1 text-xs text-[#9EA6B5]">
            Live database telemetry from actual visitor sessions and outbound link clicks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-white/10 bg-[#080808] p-1">
            {([
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
              { id: 'all', label: '90 Days' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRange(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  range === item.id ? 'bg-[#168BFF] text-white' : 'text-[#9EA6B5] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => loadAnalytics(range)}
            aria-label="Refresh analytics"
            className="rounded-lg border border-white/10 bg-[#0F1116] p-2 text-[#9EA6B5] hover:text-white"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-4">
          <div className="text-xs text-[#9EA6B5]">Views ({range})</div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {loading ? '—' : (data?.summary.periodViews ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 font-mono-tabular text-xs text-[#7D8596]">
            {data?.summary.totalViews.toLocaleString() ?? 0} all-time
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-4">
          <div className="text-xs text-[#9EA6B5]">Link Clicks ({range})</div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {loading ? '—' : (data?.summary.periodClicks ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 font-mono-tabular text-xs text-[#7D8596]">
            {data?.summary.totalClicks.toLocaleString() ?? 0} all-time
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-4">
          <div className="text-xs text-[#9EA6B5]">Overall CTR</div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {loading ? '—' : `${data?.summary.ctr ?? 0}%`}
          </div>
          <div className="mt-1 text-xs text-[#7D8596]">Clicks divided by views</div>
        </div>
      </div>

      {/* Time-Series SVG Chart */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-white">Daily Views & Clicks</h3>
          <div className="flex items-center gap-4 text-xs text-[#9EA6B5]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#168BFF]" /> Views
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#E2E8F0]" /> Clicks
            </span>
          </div>
        </div>

        <div className="mt-4">
          {series.length > 0 ? (
            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="h-44 w-full overflow-visible">
              <defs>
                <linearGradient id="vexraViewFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#168BFF" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#168BFF" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = padY + innerH * (1 - frac);
                return (
                  <line
                    key={frac}
                    x1={padX}
                    y1={y}
                    x2={chartWidth - padX}
                    y2={y}
                    stroke="rgba(255,255,255,0.06)"
                    strokeDasharray="3 3"
                  />
                );
              })}
              {viewArea && <path d={viewArea} fill="url(#vexraViewFill)" />}
              {viewLine && <path d={viewLine} fill="none" stroke="#168BFF" strokeWidth="2" strokeLinecap="round" />}
              {clickLine && <path d={clickLine} fill="none" stroke="#E2E8F0" strokeWidth="1.5" strokeLinecap="round" />}
            </svg>
          ) : (
            <div className="flex h-44 items-center justify-center text-xs text-[#7D8596]">
              No activity recorded yet in this window.
            </div>
          )}
          {series.length > 1 && (
            <div className="mt-2 flex justify-between font-mono-tabular text-[11px] text-[#7D8596]">
              <span>{series[0].date}</span>
              <span>{series[Math.floor(series.length / 2)].date}</span>
              <span>{series[series.length - 1].date}</span>
            </div>
          )}
        </div>
      </div>

      {/* Breakdown Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Top Clicked Links */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
          <h3 className="text-sm font-medium text-white">Link Performance</h3>
          {!data || data.topTargets.length === 0 ? (
            <p className="mt-4 text-xs text-[#7D8596]">Add social links or custom buttons to track clicks.</p>
          ) : (
            <div className="mt-4 divide-y divide-white/[0.06]">
              {data.topTargets.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-white">{item.name}</div>
                    <div className="truncate font-mono-tabular text-[11px] text-[#7D8596]">
                      {item.type === 'social' ? 'Social' : 'Button'} · {item.url}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono-tabular font-semibold text-white">
                    {item.clicks.toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Devices & Referrers */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-5">
          <div>
            <h3 className="text-sm font-medium text-white">Devices</h3>
            {!data || data.devices.length === 0 ? (
              <p className="mt-2 text-xs text-[#7D8596]">No device breakdown recorded yet.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {data.devices.map((d) => (
                  <div key={d.device} className="flex items-center justify-between text-xs">
                    <span className="capitalize text-[#C4C9D4]">{d.device}</span>
                    <span className="font-mono-tabular text-white">{d.count.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.06] pt-4">
            <h3 className="text-sm font-medium text-white">Top Referrers</h3>
            {!data || data.referrers.length === 0 ? (
              <p className="mt-2 text-xs text-[#7D8596]">No referrer data recorded yet.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {data.referrers.map((r) => (
                  <div key={r.referrer} className="flex items-center justify-between text-xs">
                    <span className="truncate text-[#C4C9D4]">{r.referrer}</span>
                    <span className="font-mono-tabular text-white">{r.count.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
