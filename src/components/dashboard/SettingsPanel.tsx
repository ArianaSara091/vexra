import React, { useState } from 'react';
import { Activity, CheckCircle2, Download, LogOut, Mail, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { AuthUser } from '../../types/vexra';

interface Props {
  user: AuthUser;
  canClaimFirstAdmin?: boolean;
  onAdminClaimed?: (user: AuthUser) => void;
  onLogout: () => Promise<void>;
}

export function SettingsPanel({ user, canClaimFirstAdmin = false, onAdminClaimed, onLogout }: Props) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwStatus, setPwStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  const [verifyStatus, setVerifyStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [verifySending, setVerifySending] = useState(false);

  const [smtpDiagLoading, setSmtpDiagLoading] = useState(false);
  const [smtpDiag, setSmtpDiag] = useState<{
    ok: boolean;
    configured: boolean;
    host: string;
    port: number;
    secure: boolean;
    from: string;
    missingVars: string[];
    error?: string;
    code?: string;
    responseCode?: number;
  } | null>(null);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [claimingAdmin, setClaimingAdmin] = useState(false);
  const [claimError, setClaimError] = useState('');

  const handleClaimAdmin = async () => {
    setClaimingAdmin(true);
    setClaimError('');
    try {
      const res = await api.claimFirstAdmin();
      onAdminClaimed?.(res.user);
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Unable to activate administrator access.');
    } finally {
      setClaimingAdmin(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSaving(true);
    setPwStatus(null);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setPwStatus({ type: 'ok', text: 'Password updated successfully.' });
    } catch (err) {
      setPwStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update password.',
      });
    } finally {
      setPwSaving(false);
    }
  };

  const handleResend = async () => {
    setVerifySending(true);
    setVerifyStatus(null);
    try {
      const res = await api.resendVerification();
      if (res.alreadyVerified || res.emailSent) {
        setVerifyStatus({ type: 'ok', text: res.message });
      } else {
        setVerifyStatus({ type: 'err', text: res.error || res.message || 'Failed to send verification email.' });
      }
    } catch (err) {
      setVerifyStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send verification email.',
      });
    } finally {
      setVerifySending(false);
    }
  };

  const handleRunSmtpDiagnostic = async () => {
    setSmtpDiagLoading(true);
    try {
      const result = await api.getSmtpDiagnostic();
      setSmtpDiag(result);
    } catch (err) {
      setSmtpDiag({
        ok: false,
        configured: false,
        host: 'smtp-relay.brevo.com',
        port: 587,
        secure: false,
        from: 'noreply@vexra.wtf',
        missingVars: [],
        error: err instanceof Error ? err.message : 'Diagnostic request failed.',
      });
    } finally {
      setSmtpDiagLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      const bundle = await api.exportProfile();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vexra-${user.username}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Ignore
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleting(true);
    setDeleteError('');
    try {
      await api.deleteAccount(deletePassword);
      await onLogout();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete account.');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* First-Run Admin Activation (only shown when server has zero admins configured) */}
      {canClaimFirstAdmin && !user.isAdmin && (
        <div className="rounded-xl border border-[#168BFF]/35 bg-[#168BFF]/[0.07] p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#168BFF]" />
              Initial Administrator Setup
            </h2>
            <p className="mt-1 text-xs text-[#C4C9D4]">
              No administrator has been assigned yet. Claim owner admin access to unlock Badge Management.
            </p>
            {claimError && <p className="mt-1.5 text-xs text-rose-400">{claimError}</p>}
          </div>
          <button
            type="button"
            disabled={claimingAdmin}
            onClick={handleClaimAdmin}
            className="shrink-0 rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] disabled:opacity-60 cursor-pointer"
          >
            {claimingAdmin ? 'Activating...' : 'Claim Admin Role'}
          </button>
        </div>
      )}

      {/* Account Info & Verification */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white">Account Identity</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="text-xs text-[#9EA6B5]">Email Address</div>
            <div className="mt-1 flex items-center gap-2 text-sm text-white">
              <span>{user.email}</span>
              {user.emailVerified ? (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                </span>
              ) : (
                <span className="text-xs text-amber-400">Unverified</span>
              )}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#9EA6B5]">Account Created</div>
            <div className="mt-1 font-mono-tabular text-sm text-white">
              {new Date(user.createdAt).toLocaleDateString()}
            </div>
          </div>
        </div>

        <div className="border-t border-white/[0.06] pt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {!user.emailVerified && (
              <button
                type="button"
                disabled={verifySending}
                onClick={handleResend}
                className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white hover:bg-white/[0.08] disabled:opacity-50 cursor-pointer"
              >
                <Mail className="h-3.5 w-3.5" />
                {verifySending ? 'Sending...' : 'Send Verification Email'}
              </button>
            )}
            <button
              type="button"
              disabled={smtpDiagLoading}
              onClick={handleRunSmtpDiagnostic}
              className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-[#C4C9D4] hover:bg-white/[0.08] hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <Activity className="h-3.5 w-3.5" />
              {smtpDiagLoading ? 'Testing SMTP...' : 'Test SMTP Connection'}
            </button>
          </div>
          {verifyStatus && (
            <p className={`text-xs ${verifyStatus.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {verifyStatus.text}
            </p>
          )}
          {smtpDiag && (
            <div
              className={`rounded-lg border p-3 text-xs ${
                smtpDiag.ok
                  ? 'border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/[0.06] text-rose-300'
              }`}
            >
              {smtpDiag.ok ? (
                <p>
                  SMTP connected: {smtpDiag.host}:{smtpDiag.port} ({smtpDiag.secure ? 'TLS' : 'STARTTLS'}) · Sender:{' '}
                  {smtpDiag.from}
                </p>
              ) : (
                <div className="space-y-1">
                  <p className="font-medium">
                    SMTP connection failed ({smtpDiag.host}:{smtpDiag.port}, sender {smtpDiag.from})
                  </p>
                  {smtpDiag.error && <p>{smtpDiag.error}</p>}
                  {smtpDiag.missingVars.length > 0 && (
                    <p className="text-amber-300">Missing runtime variables: {smtpDiag.missingVars.join(', ')}</p>
                  )}
                  {(smtpDiag.code || smtpDiag.responseCode) && (
                    <p className="font-mono-tabular text-[11px] opacity-85">
                      {smtpDiag.code ? `Code: ${smtpDiag.code}` : ''}
                      {smtpDiag.code && smtpDiag.responseCode ? ' · ' : ''}
                      {smtpDiag.responseCode ? `SMTP ${smtpDiag.responseCode}` : ''}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Password Update */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-white">Change Password</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#168BFF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#168BFF] focus:outline-none"
            />
          </div>
        </div>
        {pwStatus && (
          <p className={`text-xs ${pwStatus.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'}`}>
            {pwStatus.text}
          </p>
        )}
        <button
          type="submit"
          disabled={pwSaving}
          className="rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] disabled:opacity-60"
        >
          {pwSaving ? 'Updating...' : 'Update Password'}
        </button>
      </form>

      {/* Data Export & Session */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-white">Export & Session</h2>
          <p className="mt-1 text-xs text-[#9EA6B5]">
            Download a JSON backup of your profile configuration or end your current session.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white hover:bg-white/[0.08]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Profile JSON
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-[#E2E8F0] hover:bg-white/[0.08]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Danger Zone */}
      <form
        onSubmit={handleDeleteAccount}
        className="rounded-xl border border-rose-500/25 bg-rose-500/[0.04] p-5 space-y-4"
      >
        <div>
          <h2 className="text-sm font-semibold text-rose-300">Delete Account</h2>
          <p className="mt-1 text-xs text-[#A1A7B3]">
            Permanently remove your profile, uploaded media, links, and analytics history.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="password"
            required
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Confirm password to delete"
            className="flex-1 rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2 text-xs text-white placeholder-[#5B6374] focus:border-rose-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={deleting}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-rose-500 disabled:opacity-60"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {deleting ? 'Deleting...' : 'Delete Permanently'}
          </button>
        </div>
        {deleteError && <p className="text-xs text-rose-400">{deleteError}</p>}
      </form>
    </div>
  );
}
