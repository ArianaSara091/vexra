import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/authContext';

interface AuthPageProps {
  mode: 'login' | 'register' | 'verify-email' | 'forgot-password' | 'reset-password';
  onNavigate: (path: string) => void;
}

export function AuthPages({ mode, onNavigate }: AuthPageProps) {
  const { login, register, refreshUser } = useAuth();

  const searchParams = new URLSearchParams(window.location.search);
  const initialHandle = (searchParams.get('handle') || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  const queryToken = searchParams.get('token') || '';

  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState(initialHandle);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [usernameAvail, setUsernameAvail] = useState<{ checking: boolean; available?: boolean; error?: string }>({
    checking: false,
  });

  useEffect(() => {
    setError('');
    setSuccessMsg('');
  }, [mode]);

  useEffect(() => {
    if (mode !== 'register') return;
    const clean = username.trim().toLowerCase();
    if (clean.length < 2) {
      setUsernameAvail({ checking: false });
      return;
    }
    const timer = setTimeout(async () => {
      setUsernameAvail({ checking: true });
      try {
        const res = await api.checkUsername(clean);
        setUsernameAvail({ checking: false, available: res.available, error: res.error });
      } catch {
        setUsernameAvail({ checking: false });
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [username, mode]);

  useEffect(() => {
    if (mode !== 'verify-email' || !queryToken) return;
    setSubmitting(true);
    api
      .verifyEmail(queryToken)
      .then(async (res) => {
        setSuccessMsg(res.message || 'Email verified successfully.');
        await refreshUser();
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Verification link is invalid or expired.');
      })
      .finally(() => setSubmitting(false));
  }, [mode, queryToken, refreshUser]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await login(identifier, password);
      onNavigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await register(username, email, password);
      onNavigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.forgotPassword(email);
      if (!res.success) {
        setError(res.error || res.message || 'Unable to send reset email.');
        return;
      }
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.resetPassword(queryToken, newPassword);
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#050407] px-6 py-8 text-[#F8FAFC]">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: "linear-gradient(rgba(216,121,245,.10) 1px, transparent 1px), linear-gradient(90deg, rgba(216,121,245,.10) 1px, transparent 1px)", backgroundSize: "48px 48px", maskImage: "linear-gradient(to bottom, black, transparent 80%)" }} />
        <div className="absolute left-1/2 top-0 h-72 w-px -translate-x-1/2 bg-gradient-to-b from-fuchsia-100/80 via-fuchsia-400/20 to-transparent shadow-[0_0_55px_20px_rgba(216,121,245,.2)]" />
        <div className="absolute left-1/2 top-20 h-80 w-80 -translate-x-1/2 rounded-full bg-fuchsia-500/10 blur-[100px]" />
      </div>
      <div className="relative z-10 mx-auto flex w-full max-w-md items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 text-xs text-[#9EA6B5] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to vexra.wtf
        </button>
        <span className="font-display text-sm font-bold text-white">vexra.wtf</span>
      </div>

      <div className="relative z-10 mx-auto my-12 w-full max-w-md rounded-[2rem] border border-fuchsia-200/15 bg-[#100B16]/85 p-7 shadow-[0_30px_100px_rgba(0,0,0,.6),0_0_50px_rgba(216,121,245,.08)] backdrop-blur-2xl">
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <h1 className="font-display text-2xl font-semibold text-white">Sign in</h1>
              <p className="mt-1 text-xs text-[#9EA6B5]">Access your vexra.wtf dashboard and analytics.</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C4C9D4]">Username or Email</label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="handle or you@domain.com"
                className="mt-1.5 w-full rounded-2xl border border-white/10 bg-[#08060B] px-3.5 py-2.5 text-sm text-white placeholder-[#5B6374] focus:border-[#D879F5] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-[#C4C9D4]">Password</label>
                <button
                  type="button"
                  onClick={() => onNavigate('/forgot-password')}
                  className="text-xs text-[#D879F5] hover:text-[#4CA5FF] cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-white/10 bg-[#08060B] px-3.5 py-2.5 text-sm text-white focus:border-[#D879F5] focus:outline-none"
              />
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-gradient-to-r from-[#D879F5] to-[#A855F7] py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#E879F9] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>

            <p className="pt-2 text-center text-xs text-[#9EA6B5]">
              Need a handle?{' '}
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="font-medium text-white hover:text-[#D879F5] cursor-pointer"
              >
                Create account
              </button>
            </p>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <h1 className="font-display text-2xl font-semibold text-white">Claim your handle</h1>
              <p className="mt-1 text-xs text-[#9EA6B5]">
                Reserve your unique vexra.wtf/username address.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C4C9D4]">Username</label>
              <div className="mt-1.5 flex items-center rounded-2xl border border-white/10 bg-[#08060B] px-3.5 focus-within:border-[#D879F5]">
                <span className="font-mono-tabular text-xs text-[#7D8596]">vexra.wtf/</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ''))}
                  placeholder="username"
                  className="w-full bg-transparent py-2.5 pl-0.5 font-mono-tabular text-sm text-white placeholder-[#5B6374] focus:outline-none"
                />
              </div>
              {usernameAvail.error && <p className="mt-1 text-xs text-rose-400">{usernameAvail.error}</p>}
              {usernameAvail.available && (
                <p className="mt-1 text-xs text-emerald-400">Available</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C4C9D4]">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="mt-1.5 w-full rounded-2xl border border-white/10 bg-[#08060B] px-3.5 py-2.5 text-sm text-white placeholder-[#5B6374] focus:border-[#D879F5] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C4C9D4]">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="mt-1.5 w-full rounded-2xl border border-white/10 bg-[#08060B] px-3.5 py-2.5 text-sm text-white placeholder-[#5B6374] focus:border-[#D879F5] focus:outline-none"
              />
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-gradient-to-r from-[#D879F5] to-[#A855F7] py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#E879F9] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>

            <p className="pt-2 text-center text-xs text-[#9EA6B5]">
              Already registered?{' '}
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="font-medium text-white hover:text-[#D879F5] cursor-pointer"
              >
                Sign in
              </button>
            </p>
          </form>
        )}

        {mode === 'verify-email' && (
          <div className="space-y-4 text-center">
            {submitting ? (
              <p className="text-sm text-[#C4C9D4]">Verifying your email token...</p>
            ) : successMsg ? (
              <>
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                <h1 className="font-display text-xl font-semibold text-white">Email Verified</h1>
                <p className="text-xs text-[#A1A7B3]">{successMsg}</p>
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard')}
                  className="mt-2 w-full rounded-full bg-gradient-to-r from-[#D879F5] to-[#A855F7] py-2.5 text-sm font-medium text-white hover:bg-[#E879F9] cursor-pointer"
                >
                  Continue to Dashboard
                </button>
              </>
            ) : (
              <>
                <AlertCircle className="mx-auto h-10 w-10 text-rose-400" />
                <h1 className="font-display text-xl font-semibold text-white">Verification Failed</h1>
                <p className="text-xs text-[#A1A7B3]">{error || 'Missing verification token.'}</p>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="mt-2 w-full rounded-lg border border-white/12 bg-white/[0.04] py-2.5 text-sm font-medium text-white hover:bg-white/[0.08] cursor-pointer"
                >
                  Go to Sign In
                </button>
              </>
            )}
          </div>
        )}

        {mode === 'forgot-password' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <div>
              <h1 className="font-display text-2xl font-semibold text-white">Reset password</h1>
              <p className="mt-1 text-xs text-[#9EA6B5]">
                Enter your account email and we will send a reset link from noreply@vexra.wtf.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C4C9D4]">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="mt-1.5 w-full rounded-2xl border border-white/10 bg-[#08060B] px-3.5 py-2.5 text-sm text-white focus:border-[#D879F5] focus:outline-none"
              />
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}
            {successMsg && <p className="text-xs text-emerald-400">{successMsg}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-gradient-to-r from-[#D879F5] to-[#A855F7] py-2.5 text-sm font-medium text-white hover:bg-[#E879F9] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Sending...' : 'Send Reset Link'}
            </button>

            <p className="pt-2 text-center text-xs text-[#9EA6B5]">
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="font-medium text-white hover:text-[#D879F5] cursor-pointer"
              >
                Return to Sign In
              </button>
            </p>
          </form>
        )}

        {mode === 'reset-password' && (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <h1 className="font-display text-2xl font-semibold text-white">Set new password</h1>
              <p className="mt-1 text-xs text-[#9EA6B5]">Choose a strong password for your account.</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C4C9D4]">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="mt-1.5 w-full rounded-2xl border border-white/10 bg-[#08060B] px-3.5 py-2.5 text-sm text-white focus:border-[#D879F5] focus:outline-none"
              />
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}
            {successMsg && <p className="text-xs text-emerald-400">{successMsg}</p>}

            {successMsg ? (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="w-full rounded-full bg-gradient-to-r from-[#D879F5] to-[#A855F7] py-2.5 text-sm font-medium text-white hover:bg-[#E879F9] cursor-pointer"
              >
                Sign In with New Password
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting || !queryToken}
                className="w-full rounded-full bg-gradient-to-r from-[#D879F5] to-[#A855F7] py-2.5 text-sm font-medium text-white hover:bg-[#E879F9] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Updating...' : 'Update Password'}
              </button>
            )}
          </form>
        )}
      </div>

      <div className="relative z-10 text-center text-xs text-[#8F829B]">vexra.wtf</div>
    </div>
  );
}
