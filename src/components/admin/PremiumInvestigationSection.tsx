import React, { useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  CreditCard,
  Crown,
  Gift,
  ScrollText,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../../lib/api';
import { AdminPremiumInvestigationReport } from '../../types';

// TEMPORARY DIAGNOSTIC COMPONENT - SAFE TO REMOVE AFTER INVESTIGATION

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatRoleLabel(role: string | null | undefined): string {
  if (role === 'owner') return 'Owner';
  if (role === 'admin') return 'Admin';
  if (role === 'staff') return 'Staff';
  if (role === 'user') return 'User';
  return 'System';
}

function formatAmount(cents: number, currency: string): string {
  if (!Number.isFinite(cents) || cents <= 0) return '0.00';
  const cur = (currency || 'eur').toUpperCase();
  return `${(cents / 100).toFixed(2)} ${cur}`;
}

export function PremiumInvestigationSection() {
  const [usernameInput, setUsernameInput] = useState('dani');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<AdminPremiumInvestigationReport | null>(null);

  const runInvestigation = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = usernameInput.trim().replace(/^@/, '');
    if (!cleaned) {
      setError('Enter a username to inspect.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.investigateAdminPremium(cleaned);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run Premium investigation.');
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
            Premium Investigation
          </h1>
          <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-amber-300">
            Owner-Only · Read-Only · Temporary
          </span>
        </div>
        <p className="mt-1 text-sm text-[#9EA6B5]">
          Inspect Premium entitlement origin, Premium badge timestamps, audit logs, badge requests, giveaway wins, and Stripe payment records without modifying database state.
        </p>
      </div>

      <form
        onSubmit={(e) => void runInvestigation(e)}
        className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#0F1116] p-4 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7D8596]" />
          <input
            type="text"
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            placeholder="Enter exact username (e.g. dani)"
            aria-label="Username to investigate"
            className="w-full rounded-lg border border-white/12 bg-[#0B0D12] py-2 pl-9 pr-3 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !usernameInput.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white hover:bg-[#2A96FF] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          {loading ? 'Inspecting...' : 'Run Read-Only Inspection'}
        </button>
      </form>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {report && !report.found && (
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-6 text-center text-sm text-[#9EA6B5]">
          No account with username <span className="font-mono-tabular text-white">@{report.searchedUsername}</span> was found in the database.
        </div>
      )}

      {report && report.found && report.user && report.summary && (
        <div className="space-y-6">
          {/* Primary Finding Banner */}
          <section
            className={`rounded-xl border p-5 ${
              report.summary.confirmedPaymentOccurred
                ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                : 'border-amber-500/30 bg-amber-500/[0.06]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  {report.summary.confirmedPaymentOccurred ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-amber-400" />
                  )}
                  <h2 className="text-sm font-semibold text-white">
                    {report.summary.primarySourceLabel}
                  </h2>
                </div>
                <p className="text-xs leading-relaxed text-[#D0D6E0]">
                  {report.summary.explanation}
                </p>
              </div>
              <span
                className={`rounded-md border px-2.5 py-1 font-mono-tabular text-xs font-medium ${
                  report.summary.confirmedPaymentOccurred
                    ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                    : 'border-rose-500/35 bg-rose-500/15 text-rose-300'
                }`}
              >
                {report.summary.confirmedPaymentOccurred ? 'Confirmed Payment Found' : 'No Payment Found'}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-[#9EA6B5]">Detected Source / Actor</p>
                <p className="mt-0.5 font-mono-tabular text-xs font-medium text-white">
                  {report.summary.grantedByUsername || 'Unknown'}
                  {report.summary.grantedByRole ? ` (${formatRoleLabel(report.summary.grantedByRole)})` : ''}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#9EA6B5]">Grant / Award Timestamp</p>
                <p className="mt-0.5 font-mono-tabular text-xs font-medium text-white">
                  {formatDateTime(report.summary.grantedAt)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#9EA6B5]">Report Checked At</p>
                <p className="mt-0.5 font-mono-tabular text-xs font-medium text-white">
                  {formatDateTime(report.checkedAt)}
                </p>
              </div>
            </div>
          </section>

          {/* 1 & 2. User Entitlement & Premium Badge */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Crown className="h-4 w-4 text-amber-400" />
                  1. Premium Entitlement
                </h3>
                <span className="font-mono-tabular text-xs text-[#9EA6B5]">
                  @{report.user.username} ({formatRoleLabel(report.user.role)})
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-[#7D8596]">has_premium flag</dt>
                  <dd className="mt-0.5 font-mono-tabular text-white">
                    {report.user.hasPremiumFlag ? 'true (1)' : 'false (0)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#7D8596]">Effective Status</dt>
                  <dd
                    className={`mt-0.5 font-medium ${
                      report.user.hasActivePremium ? 'text-amber-300' : 'text-[#9EA6B5]'
                    }`}
                  >
                    {report.user.hasActivePremium
                      ? report.user.isPermanent
                        ? 'Active (Permanent)'
                        : 'Active (Timed)'
                      : report.user.isExpired
                        ? 'Expired (Flag Still Set)'
                        : 'Inactive'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#7D8596]">premium_expires_at</dt>
                  <dd className="mt-0.5 font-mono-tabular text-white">
                    {report.user.premiumExpiresAt ? formatDateTime(report.user.premiumExpiresAt) : 'NULL (Permanent)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#7D8596]">Account Created / Updated</dt>
                  <dd className="mt-0.5 font-mono-tabular text-[#C4C9D4]">
                    {formatDateTime(report.user.updatedAt)}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Award className="h-4 w-4 text-[#168BFF]" />
                  2. Premium Badge Award Record
                </h3>
                <span className="font-mono-tabular text-xs text-[#7D8596]">user_badges</span>
              </div>
              {report.premiumBadge ? (
                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-[#7D8596]">Badge Awarded</dt>
                    <dd className="mt-0.5 font-mono-tabular text-emerald-300">
                      Yes ({report.premiumBadge.badgeId})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#7D8596]">awarded_at</dt>
                    <dd className="mt-0.5 font-mono-tabular text-white">
                      {formatDateTime(report.premiumBadge.awardedAt)}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[#7D8596]">Awarded By (Resolved Source)</dt>
                    <dd className="mt-0.5 font-mono-tabular text-white">
                      {report.premiumBadge.awardedByUsername}
                      {report.premiumBadge.awardedByRole
                        ? ` · ${formatRoleLabel(report.premiumBadge.awardedByRole)}`
                        : ''}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-xs text-[#7D8596]">
                  No <span className="font-mono-tabular">premium</span> row found in <span className="font-mono-tabular">user_badges</span>.
                </p>
              )}
            </section>
          </div>

          {/* 3. Stripe Fulfillments & Webhooks */}
          <section className="rounded-xl border border-white/[0.08] bg-[#0F1116] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <CreditCard className="h-4 w-4 text-emerald-400" />
                3. Stripe Checkout, Fulfillment & Webhook Records
              </h3>
              <span className="font-mono-tabular text-xs text-[#7D8596]">
                {report.stripeFulfillments.length} fulfillments · {report.stripeWebhookEvents.length} webhook events
              </span>
            </div>
            {report.stripeFulfillments.length === 0 && report.stripeWebhookEvents.length === 0 ? (
              <div className="px-5 py-6 text-xs text-[#9EA6B5]">
                No Stripe checkout fulfillments or Stripe webhook events are associated with @{report.user.username}.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {report.stripeFulfillments.map((f) => (
                  <div key={f.checkoutSessionId} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-medium text-white">
                        Fulfillment: {f.product} ({f.status}) · {formatAmount(f.amountTotal, f.currency)}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-[#7D8596]">
                        Session: {f.checkoutSessionId} · Intent: {f.paymentIntentId || '—'}
                      </p>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[#9EA6B5]">
                      {formatDateTime(f.createdAt)}
                    </span>
                  </div>
                ))}
                {report.stripeWebhookEvents.map((w) => (
                  <div key={w.eventId} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-medium text-white">
                        Webhook: {w.eventType} ({w.fulfillmentStatus}) · Payment: {w.paymentStatus || '—'} ·{' '}
                        {formatAmount(w.amountTotal, w.currency)}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-[#7D8596]">
                        Event: {w.eventId} · Product: {w.product || '—'}
                      </p>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[#9EA6B5]">
                      {formatDateTime(w.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Audit Logs */}
          <section className="rounded-xl border border-white/[0.08] bg-[#0F1116] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <ScrollText className="h-4 w-4 text-[#168BFF]" />
                4. Related Audit Log Entries
              </h3>
              <span className="font-mono-tabular text-xs text-[#7D8596]">{report.auditLogs.length} entries</span>
            </div>
            {report.auditLogs.length === 0 ? (
              <div className="px-5 py-6 text-xs text-[#9EA6B5]">
                No audit log entries target @{report.user.username}.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {report.auditLogs.map((log) => (
                  <div key={log.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-medium text-white">
                        {log.action} · by{' '}
                        <span className="font-mono-tabular text-[#168BFF]">@{log.actorUsername}</span> (
                        {formatRoleLabel(log.actorRole)})
                      </p>
                      {log.reason && <p className="text-[#C4C9D4]">Reason: {log.reason}</p>}
                      {log.metadataJson && log.metadataJson !== '{}' && (
                        <p className="font-mono-tabular text-[11px] text-[#7D8596]">
                          Metadata: {log.metadataJson}
                        </p>
                      )}
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[#9EA6B5]">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 5 & 6. Badge Requests & Giveaway Winners */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-xl border border-white/[0.08] bg-[#0F1116] overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
                <h3 className="text-sm font-semibold text-white">5. Badge Requests & Gift Confirmations</h3>
                <span className="font-mono-tabular text-xs text-[#7D8596]">
                  {report.badgeRequests.length}
                </span>
              </div>
              {report.badgeRequests.length === 0 ? (
                <div className="px-5 py-6 text-xs text-[#9EA6B5]">
                  No badge requests or gift confirmations involve @{report.user.username}.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {report.badgeRequests.map((req) => (
                    <div key={req.id} className="space-y-1 px-5 py-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">
                          {req.requestType} ({req.status})
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[#7D8596]">
                          {formatDateTime(req.reviewedAt || req.createdAt)}
                        </span>
                      </div>
                      <p className="text-[#9EA6B5]">
                        Requester: @{req.requesterUsername}
                        {req.recipientUsername ? ` · Recipient: @${req.recipientUsername}` : ''}
                        {req.giftProduct ? ` · Gift: ${req.giftProduct}` : ''}
                      </p>
                      <p className="text-[#7D8596]">
                        Reviewed by: {req.reviewedByUsername}
                        {req.stripeSessionId ? ` · Session: ${req.stripeSessionId}` : ' · No Stripe Session'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-white/[0.08] bg-[#0F1116] overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Gift className="h-4 w-4 text-amber-400" />
                  6. Giveaway Winner Records
                </h3>
                <span className="font-mono-tabular text-xs text-[#7D8596]">
                  {report.giveawayWinners.length}
                </span>
              </div>
              {report.giveawayWinners.length === 0 ? (
                <div className="px-5 py-6 text-xs text-[#9EA6B5]">
                  No giveaway winner records exist for @{report.user.username}.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {report.giveawayWinners.map((w) => (
                    <div key={w.id} className="space-y-1 px-5 py-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">{w.title}</span>
                        <span className="font-mono-tabular text-[11px] text-[#7D8596]">
                          {formatDateTime(w.createdAt)}
                        </span>
                      </div>
                      <p className="text-[#9EA6B5]">
                        Duration: {w.durationDays ? `${w.durationDays} days` : 'Permanent'} · Awarded by @
                        {w.awardedByUsername}
                      </p>
                      {w.notes && <p className="text-[#7D8596]">Notes: {w.notes}</p>}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
