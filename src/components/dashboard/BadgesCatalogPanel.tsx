import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, ExternalLink, Heart, Lock, Send } from 'lucide-react';
import { api } from '../../lib/api';
import { BadgeCatalogItem, UserEntitlements } from '../../types';
import { BadgeIcon } from '../BadgeIcon';

interface Props {
  onBadgesChanged?: () => void;
}

export function BadgesCatalogPanel({ onBadgesChanged }: Props) {
  const [badges, setBadges] = useState<BadgeCatalogItem[]>([]);
  const [entitlements, setEntitlements] = useState<UserEntitlements | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedBadgeId, setExpandedBadgeId] = useState<string | null>(null);
  const [busyBadgeId, setBusyBadgeId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [donationAmount, setDonationAmount] = useState('10');
  const [verifiedNotes, setVerifiedNotes] = useState('');
  const [giftRecipient, setGiftRecipient] = useState('');
  const [giftProduct, setGiftProduct] = useState<'premium' | 'image-host'>('premium');

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getBadgeCatalog();
      setBadges(res.badges);
      setEntitlements(res.entitlements);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load badges.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const run = async () => {
      await loadCatalog();
      const params = new URLSearchParams(window.location.search);
      const checkoutState = params.get('checkout');
      if (checkoutState === 'success') {
        onBadgesChanged?.();
        setFeedback({
          type: 'ok',
          text: 'Returned from Stripe Checkout. Your badge and entitlement unlock automatically once Stripe confirms the payment.',
        });
      } else if (checkoutState === 'cancelled') {
        setFeedback({
          type: 'err',
          text: 'Stripe Checkout was cancelled. No charges were completed.',
        });
      }
    };
    run();
  }, [loadCatalog, onBadgesChanged]);

  const handleStripePurchase = async (
    badge: BadgeCatalogItem,
    product: 'premium' | 'image-host'
  ) => {
    setBusyBadgeId(badge.id);
    setFeedback(null);
    try {
      const res = await api.createStripeCheckout(product);
      const parsed = new URL(res.url);
      if (parsed.protocol !== 'https:') {
        throw new Error('Received an invalid Stripe Checkout URL.');
      }
      window.location.assign(parsed.toString());
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to start Stripe Checkout.',
      });
      setBusyBadgeId(null);
    }
  };

  const handleAction = async (
    badge: BadgeCatalogItem,
    payload?: {
      amountEur?: number;
      recipientUsername?: string;
      giftProduct?: 'premium' | 'image-host';
      notes?: string;
    }
  ) => {
    setBusyBadgeId(badge.id);
    setFeedback(null);
    try {
      const res = await api.triggerBadgeAction(badge.id, payload);
      setFeedback({
        type: 'ok',
        text: res.message || 'Request submitted.',
      });
      setExpandedBadgeId(null);
      setVerifiedNotes('');
      setGiftRecipient('');
      await loadCatalog();
      onBadgesChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to process badge action.',
      });
    } finally {
      setBusyBadgeId(null);
    }
  };

  const handleButtonClick = (badge: BadgeCatalogItem) => {
    if (badge.awardRule === 'premium_purchase') {
      handleStripePurchase(badge, 'premium');
      return;
    }
    if (badge.awardRule === 'image_host_purchase') {
      handleStripePurchase(badge, 'image-host');
      return;
    }
    if (
      badge.awardRule === 'donor_threshold' ||
      badge.awardRule === 'gift_confirmation' ||
      badge.awardRule === 'verified_approval'
    ) {
      setExpandedBadgeId((prev) => (prev === badge.id ? null : badge.id));
      setFeedback(null);
      return;
    }
    handleAction(badge);
  };

  const earnedCount = badges.filter((b) => b.earned).length;

  return (
    <div className="space-y-6">
      {/* Summary Header */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Award className="h-4 w-4 text-[#168BFF]" />
            Profile Badges
          </h2>
          <p className="mt-1 text-xs text-[#9EA6B5]">
            Complete requirements or confirm eligibility below to unlock official Vexra badges automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-lg border border-white/10 bg-[#080808] px-3.5 py-2 text-xs">
            <span className="text-[#9EA6B5]">Unlocked: </span>
            <span className="font-mono-tabular font-semibold text-white">
              {earnedCount} / {badges.length}
            </span>
          </div>
          {entitlements?.hasPremium && (
            <div className="rounded-lg border border-emerald-500/30 bg-[#080808] px-3.5 py-2 text-xs">
              <span className="text-[#9EA6B5]">Premium: </span>
              <span className="font-semibold text-emerald-300">Active</span>
            </div>
          )}
          {entitlements?.hasImageHost && (
            <div className="rounded-lg border border-emerald-500/30 bg-[#080808] px-3.5 py-2 text-xs">
              <span className="text-[#9EA6B5]">Image Host: </span>
              <span className="font-semibold text-emerald-300">Active</span>
            </div>
          )}
          {entitlements && (
            <div className="rounded-lg border border-white/10 bg-[#080808] px-3.5 py-2 text-xs">
              <span className="text-[#9EA6B5]">Confirmed Donations: </span>
              <span className="font-mono-tabular font-semibold text-white">
                €{entitlements.donatedEur.toFixed(2)}
              </span>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/[0.07] text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/[0.07] text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-xs text-[#7D8596]">Loading badges...</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {badges.map((badge) => {
            const color = /^#[0-9a-fA-F]{6}$/.test(badge.color) ? badge.color : '#168BFF';
            const isExpanded = expandedBadgeId === badge.id;
            const isBusy = busyBadgeId === badge.id;
            const showActionButton =
              Boolean(badge.actionLabel) &&
              (!badge.earned ||
                badge.awardRule === 'donor_threshold' ||
                badge.awardRule === 'gift_confirmation');

            return (
              <div
                key={badge.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 transition-colors hover:border-white/15"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border bg-white/[0.04]"
                        style={{
                          borderColor: `${color}66`,
                          boxShadow: `0 0 18px ${color}33`,
                        }}
                      >
                        <BadgeIcon svgIcon={badge.svgIcon} name={badge.name} className="h-6 w-6" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-white">{badge.name}</h3>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#C4C9D4]">
                          {badge.description}
                        </p>
                      </div>
                    </div>

                    {badge.earned ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Earned
                      </span>
                    ) : badge.requestStatus === 'pending' ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                        <Clock className="h-3 w-3" />
                        Pending
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-[#9EA6B5]">
                        <Lock className="h-3 w-3" />
                        Locked
                      </span>
                    )}
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-[#080808] p-3 space-y-1.5 text-xs">
                    {badge.requirement && (
                      <div>
                        <span className="font-medium text-[#9EA6B5]">Requirement: </span>
                        <span className="text-[#E2E8F0]">{badge.requirement}</span>
                      </div>
                    )}
                    {badge.awardText && (
                      <div>
                        <span className="font-medium text-[#9EA6B5]">Award: </span>
                        <span className="text-[#A1A7B3]">{badge.awardText}</span>
                      </div>
                    )}
                  </div>

                  {/* Inline Action Forms for Donate / Gift / Unlock */}
                  {isExpanded && badge.awardRule === 'donor_threshold' && (
                    <div className="rounded-lg border border-white/10 bg-[#080808] p-3 space-y-2.5">
                      <label className="block text-xs font-medium text-[#C4C9D4]">
                        Donation Amount (EUR)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          step="1"
                          value={donationAmount}
                          onChange={(e) => setDonationAmount(e.target.value)}
                          className="w-28 rounded-lg border border-white/12 bg-[#0F1116] px-3 py-1.5 font-mono-tabular text-xs text-white focus:border-[#168BFF] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleAction(badge, { amountEur: Number(donationAmount || 10) })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2A96FF] disabled:opacity-50 cursor-pointer"
                        >
                          <Heart className="h-3.5 w-3.5" />
                          {isBusy ? 'Submitting...' : 'Confirm Donation'}
                        </button>
                      </div>
                    </div>
                  )}

                  {isExpanded && badge.awardRule === 'gift_confirmation' && (
                    <div className="rounded-lg border border-white/10 bg-[#080808] p-3 space-y-2.5">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-medium text-[#C4C9D4]">
                            Recipient Username
                          </label>
                          <input
                            type="text"
                            value={giftRecipient}
                            onChange={(e) => setGiftRecipient(e.target.value)}
                            placeholder="username"
                            className="mt-1 w-full rounded-lg border border-white/12 bg-[#0F1116] px-3 py-1.5 text-xs text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#C4C9D4]">
                            Product
                          </label>
                          <select
                            value={giftProduct}
                            onChange={(e) =>
                              setGiftProduct(e.target.value as 'premium' | 'image-host')
                            }
                            className="mt-1 w-full rounded-lg border border-white/12 bg-[#0F1116] px-3 py-1.5 text-xs text-white focus:border-[#168BFF] focus:outline-none"
                          >
                            <option value="premium">Premium Package</option>
                            <option value="image-host">Image Host Package</option>
                          </select>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy || !giftRecipient.trim()}
                        onClick={() =>
                          handleAction(badge, {
                            recipientUsername: giftRecipient.trim(),
                            giftProduct,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2A96FF] disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {isBusy ? 'Submitting...' : 'Send Gift'}
                      </button>
                    </div>
                  )}

                  {isExpanded && badge.awardRule === 'verified_approval' && (
                    <div className="rounded-lg border border-white/10 bg-[#080808] p-3 space-y-2.5">
                      <label className="block text-xs font-medium text-[#C4C9D4]">
                        Creator Channel Link or Verification Note (Optional)
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          maxLength={240}
                          value={verifiedNotes}
                          onChange={(e) => setVerifiedNotes(e.target.value)}
                          placeholder="https://youtube.com/@handle or creator details"
                          className="flex-1 rounded-lg border border-white/12 bg-[#0F1116] px-3 py-1.5 text-xs text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(badge, { notes: verifiedNotes })}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#168BFF] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2A96FF] disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy ? 'Submitting...' : 'Submit Verification'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Status / Action Button */}
                <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
                  <div className="text-[11px] text-[#7D8596]">
                    {badge.earned && badge.awardedAt
                      ? `Awarded on ${new Date(badge.awardedAt).toLocaleDateString()}`
                      : badge.requestStatus === 'pending'
                        ? 'Awaiting confirmation'
                        : badge.actionLabel
                          ? 'Ready to unlock'
                          : 'Assigned automatically by role'}
                  </div>

                  {showActionButton && badge.awardRule === 'helper_eligibility' && badge.actionUrl ? (
                    <a
                      href={badge.actionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        if (!badge.earned && badge.requestStatus !== 'pending') {
                          handleAction(badge);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF]"
                    >
                      <span>{badge.actionLabel}</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : showActionButton ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleButtonClick(badge)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] disabled:opacity-50 cursor-pointer"
                    >
                      {isBusy
                        ? badge.awardRule === 'premium_purchase' ||
                          badge.awardRule === 'image_host_purchase'
                          ? 'Redirecting...'
                          : 'Processing...'
                        : badge.actionLabel}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
