import React, { useEffect, useState } from 'react';
import { BarChart3, Loader2, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import { AnalyticsResponse } from '../types';

export const AnalyticsView: React.FC = () => {
  const [range, setRange] = useState<'7d' | '30d' | 'all'>('7d');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = (selectedRange: '7d' | '30d' | 'all') => {
    setLoading(true);
    setError('');
    api
      .getAnalytics(selectedRange)
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load analytics.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAnalytics(range);
  }, [range]);

  const maxVal = Math.max(
    1,
    ...(data?.series.map((s) => Math.max(s.views, s.clicks)) || [1])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">Analytics</h2>
          <p className="mt-1 text-sm text-[#A1A7B3]">
            Live views, link clicks, referrers, and device telemetry recorded by the backend.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0D0F14] p-1">
            {(['7d', '30d', 'all'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium uppercase transition-colors cursor-pointer ${
                  range === r ? 'bg-[#168BFF] text-white' : 'text-[#A1A7B3] hover:text-white'
                }`}
              >
                {r === 'all' ? '90d' : r}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => loadAnalytics(range)}
            aria-label="Refresh analytics"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#0D0F14] text-[#A1A7B3] hover:text-white cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0D0F14]">
          <Loader2 className="h-6 w-6 animate-spin text-[#168BFF]" />
        </div>
      ) : data ? (
        <>
          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-white/[0.08] bg-[#0D0F14] p-4">
              <div className="text-xs text-[#7A8291]">Total Profile Views</div>
              <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
                {data.summary.totalViews.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-[#A1A7B3] font-mono-tabular">
                {data.summary.periodViews.toLocaleString()} in period
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0D0F14] p-4">
              <div className="text-xs text-[#7A8291]">Total Link Clicks</div>
              <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
                {data.summary.totalClicks.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-[#A1A7B3] font-mono-tabular">
                {data.summary.periodClicks.toLocaleString()} in period
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0D0F14] p-4">
              <div className="text-xs text-[#7A8291]">Click-Through Rate</div>
              <div className="mt-2 font-mono-tabular text-2xl font-semibold text-[#168BFF]">
                {data.summary.ctr}%
              </div>
              <div className="mt-1 text-xs text-[#A1A7B3]">All-time average</div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0D0F14] p-4">
              <div className="text-xs text-[#7A8291]">Active Targets</div>
              <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
                {data.topTargets.length}
              </div>
              <div className="mt-1 text-xs text-[#A1A7B3]">Socials & custom buttons</div>
            </div>
          </div>

          {/* Daily Views & Clicks Bar Chart */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0D0F14] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-medium text-white">Daily Traffic</div>
              <div className="flex items-center gap-4 text-xs text-[#A1A7B3]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#168BFF]" />
                  Views
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#E2E8F0]" />
                  Clicks
                </span>
              </div>
            </div>

            <div className="mt-5 h-52 w-full">
              {data.series.every((p) => p.views === 0 && p.clicks === 0) ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-xs text-[#7A8291]">
                  <BarChart3 className="mb-2 h-6 w-6 text-[#525A68]" />
                  No visitor activity recorded in this window yet. Share your public profile URL to collect live
                  metrics.
                </div>
              ) : (
                <div className="flex h-full items-end gap-1.5 pt-4">
                  {data.series.map((point) => {
                    const viewPct = (point.views / maxVal) * 100;
                    const clickPct = (point.clicks / maxVal) * 100;
                    return (
                      <div
                        key={point.date}
                        title={`${point.date}: ${point.views} views, ${point.clicks} clicks`}
                        className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                      >
                        <div className="flex h-full w-full items-end justify-center gap-0.5">
                          <div
                            className="w-1/2 max-w-[14px] rounded-t bg-[#168BFF]/85 transition-all group-hover:bg-[#168BFF]"
                            style={{ height: `${Math.max(point.views > 0 ? 4 : 0, viewPct)}%` }}
                          />
                          <div
                            className="w-1/2 max-w-[14px] rounded-t bg-white/75 transition-all group-hover:bg-white"
                            style={{ height: `${Math.max(point.clicks > 0 ? 4 : 0, clickPct)}%` }}
                          />
                        </div>
                        {data.series.length <= 14 && (
                          <span className="text-[10px] font-mono-tabular text-[#7A8291]">
                            {point.date.slice(5)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Breakdown Grid */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Top Links */}
            <div className="rounded-xl border border-white/[0.08] bg-[#0D0F14] p-5">
              <h3 className="text-sm font-medium text-white">Link Performance</h3>
              {data.topTargets.length === 0 ? (
                <p className="mt-4 text-xs text-[#7A8291]">Add social links or custom buttons to track clicks.</p>
              ) : (
                <div className="mt-3 divide-y divide-white/[0.06]">
                  {data.topTargets.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-white capitalize">{item.name}</div>
                        <div className="truncate text-xs text-[#7A8291]">
                          {item.type === 'social' ? 'Social Link' : 'Custom Button'} · {item.url}
                        </div>
                      </div>
                      <div className="shrink-0 font-mono-tabular text-sm font-medium text-[#168BFF]">
                        {item.clicks.toLocaleString()} clicks
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Devices & Referrers */}
            <div className="space-y-5">
              <div className="rounded-xl border border-white/[0.08] bg-[#0D0F14] p-5">
                <h3 className="text-sm font-medium text-white">Referrers</h3>
                {data.referrers.length === 0 ? (
                  <p className="mt-3 text-xs text-[#7A8291]">No referrer data yet.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {data.referrers.map((ref) => (
                      <div key={ref.referrer} className="flex items-center justify-between text-xs">
                        <span className="truncate text-[#C4C9D4]">{ref.referrer}</span>
                        <span className="font-mono-tabular text-white">{ref.count.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#0D0F14] p-5">
                <h3 className="text-sm font-medium text-white">Devices</h3>
                {data.devices.length === 0 ? (
                  <p className="mt-3 text-xs text-[#7A8291]">No device telemetry recorded yet.</p>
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
            </div>
          </div>

          {/* Recent Events */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0D0F14] p-5">
            <h3 className="text-sm font-medium text-white">Recent Activity</h3>
            {data.recentEvents.length === 0 ? (
              <p className="mt-3 text-xs text-[#7A8291]">No recent events recorded yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[#7A8291]">
                      <th className="py-2 pr-4 font-medium">Event</th>
                      <th className="py-2 pr-4 font-medium">Target</th>
                      <th className="py-2 pr-4 font-medium">Referrer</th>
                      <th className="py-2 pr-4 font-medium">Device</th>
                      <th className="py-2 text-right font-medium">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {data.recentEvents.map((ev) => (
                      <tr key={ev.id} className="text-[#C4C9D4]">
                        <td className="py-2.5 pr-4 font-medium text-white">
                          {ev.eventType === 'view'
                            ? 'Profile View'
                            : ev.eventType === 'social_click'
                            ? 'Social Click'
                            : 'Button Click'}
                        </td>
                        <td className="py-2.5 pr-4">{ev.targetLabel || '—'}</td>
                        <td className="py-2.5 pr-4">{ev.referrer}</td>
                        <td className="py-2.5 pr-4 capitalize">{ev.deviceType}</td>
                        <td className="py-2.5 text-right font-mono-tabular text-[#7A8291]">
                          {new Date(ev.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
};
