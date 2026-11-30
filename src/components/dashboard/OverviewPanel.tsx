import React, { useState } from 'react';
import { Check, Copy, ExternalLink, MailWarning, MousePointerClick, Eye, Link2, Sparkles } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/authContext';
import { AuthUser, CustomButton, ProfileConfig, SocialLink } from '../../types/vexra';

interface Props {
  user: AuthUser;
  profile: ProfileConfig;
  socialLinks: SocialLink[];
  customButtons: CustomButton[];
  onNavigateTab: (tab: string) => void;
  onOpenPublicProfile: () => void;
}

export function OverviewPanel({
  user,
  profile,
  socialLinks,
  customButtons,
  onNavigateTab,
  onOpenPublicProfile,
}: Props) {
  const { verificationDelivery, setVerificationDelivery, refreshUser } = useAuth();
  const [copied, setCopied] = useState(false);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [resendMessage, setResendMessage] = useState('');

  const profilePath = `${window.location.origin}/${user.username}`;
  const displayDomain = `vexra.wtf/${user.username}`;

  const totalClicks =
    socialLinks.reduce((sum, s) => sum + s.clicksCount, 0) +
    customButtons.reduce((sum, b) => sum + b.clicksCount, 0);
  const activeLinksCount =
    socialLinks.filter((s) => s.enabled).length + customButtons.filter((b) => b.enabled).length;
  const ctr = profile.viewsCount > 0 ? ((totalClicks / profile.viewsCount) * 100).toFixed(1) : '0.0';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(profilePath);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleResendVerification = async () => {
    setResendState('sending');
    setResendMessage('');
    try {
      const res = await api.resendVerification();
      if (res.alreadyVerified) {
        setResendState('sent');
        setResendMessage(res.message || 'Your email address is already verified.');
        setVerificationDelivery(null);
        await refreshUser();
        return;
      }
      if (!res.emailSent) {
        const errMsg = res.error || res.message || 'Unable to send verification email.';
        setResendState('error');
        setResendMessage(errMsg);
        setVerificationDelivery({
          emailSent: false,
          smtpConfigured: res.smtpConfigured,
          message: errMsg,
          error: errMsg,
        });
        return;
      }
      const okMsg = res.message || `Verification link sent to ${user.email} from noreply@vexra.wtf.`;
      setResendState('sent');
      setResendMessage(okMsg);
      setVerificationDelivery({
        emailSent: true,
        smtpConfigured: res.smtpConfigured,
        message: okMsg,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unable to send verification email.';
      setResendState('error');
      setResendMessage(errMsg);
      setVerificationDelivery({
        emailSent: false,
        smtpConfigured: true,
        message: errMsg,
        error: errMsg,
      });
    }
  };

  const activeFeedback =
    resendState !== 'idle' && resendMessage
      ? { isError: resendState === 'error', text: resendMessage }
      : verificationDelivery
        ? {
            isError: !verificationDelivery.emailSent,
            text: verificationDelivery.emailSent
              ? verificationDelivery.message
              : verificationDelivery.error || verificationDelivery.message,
          }
        : null;

  return (
    <div className="space-y-6">
      {/* Email verification notice if unverified */}
      {!user.emailVerified && (
        <div
          className={`flex flex-col justify-between gap-4 rounded-xl border p-4 sm:flex-row sm:items-center ${
            activeFeedback?.isError
              ? 'border-rose-500/35 bg-rose-500/[0.06]'
              : 'border-amber-500/30 bg-amber-500/[0.06]'
          }`}
        >
          <div className="flex items-start gap-3">
            <MailWarning
              className={`mt-0.5 h-5 w-5 shrink-0 ${activeFeedback?.isError ? 'text-rose-400' : 'text-amber-400'}`}
            />
            <div>
              <h3 className="text-sm font-medium text-white">Verify your email address</h3>
              <p className="mt-0.5 text-xs text-[#A1A7B3]">
                Confirm <span className="text-white">{user.email}</span> via the verification link sent from noreply@vexra.wtf to unlock your verified badge.
              </p>
              {activeFeedback && (
                <p className={`mt-1.5 text-xs ${activeFeedback.isError ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {activeFeedback.text}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={resendState === 'sending'}
            onClick={handleResendVerification}
            className="shrink-0 whitespace-nowrap rounded-lg border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.1] disabled:opacity-50 cursor-pointer"
          >
            {resendState === 'sending' ? 'Sending...' : 'Resend Email'}
          </button>
        </div>
      )}

      {/* Profile URL Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs text-[#9EA6B5]">Public Profile URL</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="font-mono-tabular text-base font-medium text-white sm:text-lg">
              {displayDomain}
            </span>
            <span className="text-xs text-[#9EA6B5]">
              · {profile.isPublished ? 'Published' : 'Private Draft'}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-white/[0.09] hover:text-white"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied URL' : 'Copy Link'}
          </button>
          <button
            type="button"
            onClick={onOpenPublicProfile}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Profile
          </button>
        </div>
      </div>

      {/* 4 KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-4">
          <div className="flex items-center justify-between text-xs text-[#9EA6B5]">
            <span>Profile Views</span>
            <Eye className="h-4 w-4 text-[#168BFF]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {profile.viewsCount.toLocaleString()}
          </div>
          <p className="mt-1 text-xs text-[#7D8596]">Total recorded visits</p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-4">
          <div className="flex items-center justify-between text-xs text-[#9EA6B5]">
            <span>Total Clicks</span>
            <MousePointerClick className="h-4 w-4 text-[#168BFF]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {totalClicks.toLocaleString()}
          </div>
          <p className="mt-1 text-xs text-[#7D8596]">Socials & action buttons</p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-4">
          <div className="flex items-center justify-between text-xs text-[#9EA6B5]">
            <span>Click Rate</span>
            <Sparkles className="h-4 w-4 text-[#168BFF]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">{ctr}%</div>
          <p className="mt-1 text-xs text-[#7D8596]">Clicks per profile view</p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-4">
          <div className="flex items-center justify-between text-xs text-[#9EA6B5]">
            <span>Active Links</span>
            <Link2 className="h-4 w-4 text-[#168BFF]" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {activeLinksCount}
          </div>
          <p className="mt-1 text-xs text-[#7D8596]">
            {socialLinks.length} socials · {customButtons.length} buttons
          </p>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
        <h2 className="text-sm font-semibold text-white">Configure Your Page</h2>
        <p className="mt-1 text-xs text-[#9EA6B5]">
          Jump straight into any module. Changes appear immediately in the live preview.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { id: 'editor', title: 'Profile Details', desc: 'Avatar, display name, handle, and bio' },
            { id: 'appearance', title: 'Appearance & Effects', desc: 'Card glass, accent color, particle effects' },
            { id: 'music', title: 'Music Player', desc: 'Upload MP3 audio and track artwork' },
            { id: 'backgrounds', title: 'Backgrounds', desc: 'Video loops, obsidian presets, blur scrim' },
            { id: 'cursors', title: 'Custom Cursors', desc: 'Precision reticles or uploaded cursor PNG' },
            { id: 'links', title: 'Socials & Buttons', desc: 'Manage links, order, and click counters' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigateTab(item.id)}
              className="flex flex-col items-start rounded-lg border border-white/[0.07] bg-white/[0.02] p-3.5 text-left transition-colors hover:border-[#168BFF]/50 hover:bg-white/[0.04]"
            >
              <span className="text-sm font-medium text-white">{item.title}</span>
              <span className="mt-1 text-xs text-[#9EA6B5]">{item.desc}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
