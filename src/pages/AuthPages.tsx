import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, Check, CheckCircle2, ChevronRight, Eye, EyeOff,
  Info, KeyRound, Lock, Mail, Pencil, Send, Settings, ShieldCheck, Zap
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/authContext';

interface AuthPageProps {
  mode: 'login' | 'register' | 'verify-email' | 'forgot-password' | 'reset-password';
  onNavigate: (path: string) => void;
}

const inputClass = "w-full rounded-full border border-white/15 bg-white/[0.035] px-5 py-4 text-[15px] text-white outline-none transition placeholder:text-white/35 focus:border-[#ff4169]/80 focus:bg-white/[0.06]";
const buttonClass = "flex w-full items-center justify-center gap-3 rounded-full bg-[#ff4169] py-4 text-base font-bold text-white shadow-[0_12px_35px_rgba(255,65,105,.18)] transition hover:bg-[#ff5275] disabled:cursor-not-allowed disabled:opacity-55";

export function AuthPages({ mode, onNavigate }: AuthPageProps) {
  const { login, register, refreshUser, user } = useAuth();
  const searchParams = new URLSearchParams(window.location.search);
  const initialHandle = (searchParams.get('handle') || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState(initialHandle);
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState(1);
  const [showPassword, setShowPassword] = useState(false);
  const [changingEmail, setChangingEmail] = useState(false);
  const [replacementEmail, setReplacementEmail] = useState(user?.email || '');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [usernameAvail, setUsernameAvail] = useState<{ checking: boolean; available?: boolean; error?: string }>({ checking: false });

  useEffect(() => { setError(''); setSuccessMsg(''); }, [mode]);
  useEffect(() => {
    if (mode !== 'register') return;
    const clean = username.trim().toLowerCase();
    if (clean.length < 2) { setUsernameAvail({ checking: false }); return; }
    const timer = setTimeout(async () => {
      setUsernameAvail({ checking: true });
      try {
        const res = await api.checkUsername(clean);
        setUsernameAvail({ checking: false, available: res.available, error: res.error });
      } catch { setUsernameAvail({ checking: false }); }
    }, 300);
    return () => clearTimeout(timer);
  }, [username, mode]);

  const passwordChecks = useMemo(() => ({
    length: password.length >= 16,
    lower: /[a-z]/.test(password),
    upper: /[A-Z]/.test(password),
    digit: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  }), [password]);
  const passwordValid = Object.values(passwordChecks).every(Boolean);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmitting(true); setError('');
    try { await login(identifier, password); onNavigate('/dashboard'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to sign in.'); }
    finally { setSubmitting(false); }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmitting(true); setError('');
    try {
      await register(username.trim().toLowerCase(), email.trim(), password);
      onNavigate('/verify-email');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to create account.'); }
    finally { setSubmitting(false); }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmitting(true); setError('');
    try {
      const res = await api.verifyEmail(code);
      setSuccessMsg(res.message || 'Email verified successfully.');
      await refreshUser();
    } catch (err) { setError(err instanceof Error ? err.message : 'The code is incorrect or expired.'); }
    finally { setSubmitting(false); }
  };

  const handleResend = async () => {
    setResending(true); setError(''); setSuccessMsg('');
    try {
      const res = await api.resendVerification();
      setSuccessMsg(res.message || 'A new code has been sent.');
      setCode('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to resend the code.'); }
    finally { setResending(false); }
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmitting(true); setError(''); setSuccessMsg('');
    try {
      const res = await api.changeVerificationEmail(replacementEmail.trim());
      setEmail(res.email); setChangingEmail(false); setCode('');
      setSuccessMsg(res.message || 'A new code has been sent.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to change email.'); }
    finally { setSubmitting(false); }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmitting(true); setError(''); setSuccessMsg('');
    try { const res = await api.forgotPassword(email); if (!res.success) setError(res.error || res.message); else setSuccessMsg(res.message); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to process reset request.'); }
    finally { setSubmitting(false); }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault(); setSubmitting(true); setError(''); setSuccessMsg('');
    try { const res = await api.resetPassword(searchParams.get('token') || '', newPassword); setSuccessMsg(res.message); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to reset password.'); }
    finally { setSubmitting(false); }
  };

  const brand = (
    <header className="relative z-10 mx-auto flex w-full max-w-[1180px] items-center justify-between">
      <button type="button" onClick={() => onNavigate('/')} className="flex items-center gap-3 text-left">
        <span className="flex h-12 w-12 items-center justify-center rounded-[17px] sm:h-14 sm:w-14 bg-[#ff4169] shadow-[0_10px_35px_rgba(255,65,105,.25)]"><Zap className="h-7 w-7 fill-white text-white" /></span>
        <span className="text-[22px] font-extrabold tracking-tight text-white sm:text-[24px]">vexra</span>
      </button>
      <div className="flex items-center gap-3">
        <a href="mailto:support@vexra.wtf" aria-label="Contact support" className="flex h-14 w-14 items-center justify-center rounded-full border border-[#ff4169]/40 bg-[#ff4169]/10 text-[#ff4169]"><Settings className="h-6 w-6" /></a>
        <a href="https://discord.gg/vexrawtf" target="_blank" rel="noopener noreferrer" aria-label="Join VEXRA Discord" className="flex h-14 w-14 items-center justify-center rounded-full bg-[#5865F2]/20 text-[#8d9aff]"><MessageDiscord /></a>
      </div>
    </header>
  );

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-[#080606] px-5 py-7 text-white sm:px-8 sm:py-9">
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse 52% 42% at 2% 2%, rgba(116,34,52,.78), transparent 72%), radial-gradient(ellipse 48% 48% at 100% 0%, rgba(255,112,38,.78), transparent 72%), radial-gradient(ellipse 45% 36% at 50% 42%, rgba(72,25,20,.22), transparent 75%), linear-gradient(180deg,#10090a 0%,#080606 72%)' }} />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0)_0%,rgba(0,0,0,.2)_35%,#080606_100%)]" />
      {brand}

      <section className="relative z-10 mx-auto my-auto w-full max-w-[1180px] py-16 sm:py-20">
        {(mode === 'register' || mode === 'verify-email') && (
          <>
            <h1 className="font-display text-[34px] font-extrabold leading-tight tracking-[-.04em] sm:text-[38px] lg:text-[44px]">
              {mode === 'verify-email' ? 'Verify Your Email Address' : 'Create Your Account'}
            </h1>
            <p className="mt-3 max-w-2xl text-[17px] leading-relaxed text-white/60 sm:text-[18px] lg:text-[20px]">
              {mode === 'verify-email' ? 'One last step to activate your VEXRA account.' : 'Claim your name and start building your bio.'}
            </p>
            {mode === 'register' && (
              <div className="mt-8 flex max-w-[900px] items-center gap-3 text-[16px] sm:mt-10 sm:gap-4 sm:text-[17px] lg:text-[18px]">
                <div className={`flex items-center gap-3 ${step === 1 ? 'font-semibold text-white' : 'text-white/55'}`}>
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 ${step === 1 ? 'border-[#ff4169] text-[#ff4169]' : 'border-emerald-400 bg-emerald-400 text-white'}`}>{step === 1 ? '1' : <Check className="h-6 w-6" />}</span>
                  <span>Your Name</span>
                </div>
                <div className={`h-[2px] flex-1 ${step === 2 ? 'bg-emerald-400' : 'bg-white/10'}`} />
                <div className={`flex items-center gap-3 ${step === 2 ? 'font-semibold text-white' : 'text-white/45'}`}>
                  <span className={`flex h-11 w-11 items-center justify-center rounded-full border-2 ${step === 2 ? 'border-[#ff4169] text-[#ff4169]' : 'border-white/20'}`}>2</span><span>Account</span>
                </div>
              </div>
            )}
          </>
        )}

        {mode === 'register' && step === 1 && (
          <div className="mt-12 max-w-[900px]">
            <div className="mb-7 flex items-start gap-3 rounded-[24px] border border-[#8d8aff]/50 bg-[#34304b]/55 px-5 py-5 text-[16px] leading-relaxed text-white/75 sm:mb-9 sm:gap-4 sm:px-6 sm:py-5 sm:text-[17px] lg:text-[18px]">
              <Info className="mt-1 h-7 w-7 shrink-0 text-[#9b9aff]" />
              <p>Join the VEXRA Discord community for updates and support. Account registration and email verification happen here on VEXRA.</p>
            </div>
            <label className="mb-3 block text-[16px] font-medium sm:mb-4 sm:text-[17px] lg:text-[18px]">Name <span className="text-[#ff4169]">*</span></label>
            <div className="flex overflow-hidden rounded-full border border-white/15 bg-white/[.035] focus-within:border-[#ff4169]/80">
              <span className="flex items-center border-r border-white/15 px-4 text-2xl font-semibold text-[#ff4169] sm:px-5 sm:text-3xl">@</span>
              <span className="flex items-center border-r border-white/15 px-3 text-[15px] text-white/55 sm:px-5 sm:text-[16px] lg:text-[18px]">vexra.wtf/</span>
              <input value={username} onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g,''))} minLength={2} maxLength={24} placeholder="yourname" className="min-w-0 flex-1 bg-transparent px-4 py-4 text-[17px] outline-none placeholder:text-white/35 sm:px-5 sm:py-5 sm:text-[18px] lg:text-[19px]" />
            </div>
            {usernameAvail.checking && <p className="mt-3 text-sm text-white/50">Checking availability…</p>}
            {usernameAvail.error && <p className="mt-3 text-sm text-rose-400">{usernameAvail.error}</p>}
            {usernameAvail.available && <p className="mt-3 text-sm text-emerald-400">This name is available.</p>}
            <button type="button" disabled={username.trim().length < 2 || usernameAvail.checking || usernameAvail.available === false} onClick={() => { setError(''); setStep(2); }} className={`${buttonClass} mt-8 text-lg sm:mt-10 sm:text-lg`}> <ChevronRight className="h-6 w-6" /> Next </button>
            <p className="mt-10 text-center text-[15px] text-white/55 sm:mt-12 sm:text-[16px] lg:text-[17px]">Already have an account? <button onClick={() => onNavigate('/login')} className="font-semibold text-[#ff4169]">Log In</button></p>
          </div>
        )}

        {mode === 'register' && step === 2 && (
          <form onSubmit={handleRegister} className="mt-8 max-w-[900px] space-y-6 sm:mt-10 sm:space-y-8">
            <div>
              <label className="mb-3 block text-[14px] font-medium sm:mb-4 sm:text-[17px] lg:text-[18px]">Email Address <span className="text-[#ff4169]">*</span></label>
              <div className="flex overflow-hidden rounded-full border border-white/15 bg-white/[.035] focus-within:border-[#ff4169]/80">
                <span className="flex items-center border-r border-white/15 px-5 text-[#ff4169]"><Mail className="h-7 w-7" /></span>
                <input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="min-w-0 flex-1 bg-transparent px-5 py-5 text-lg outline-none sm:text-[23px]" />
              </div>
            </div>
            <div>
              <label className="mb-3 block text-[14px] font-medium sm:mb-4 sm:text-[17px] lg:text-[18px]">Password <span className="text-[#ff4169]">*</span></label>
              <div className="flex overflow-hidden rounded-full border border-white/15 bg-white/[.035] focus-within:border-[#ff4169]/80">
                <span className="flex items-center border-r border-white/15 px-5 text-[#ff4169]"><Lock className="h-7 w-7" /></span>
                <input type={showPassword ? 'text' : 'password'} required autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className="min-w-0 flex-1 bg-transparent px-5 py-5 text-lg outline-none sm:text-[23px]" />
                <button type="button" onClick={()=>setShowPassword(v=>!v)} className="border-l border-white/15 px-5 text-[#ff4169]">{showPassword?<EyeOff className="h-7 w-7"/>:<Eye className="h-7 w-7"/>}</button>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-white/60 sm:text-[15px] lg:text-[17px]">At least 16 characters, with lower and upper case letters, a digit and a special character.</p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/45 sm:text-sm">
                {Object.entries({ '16+ characters':passwordChecks.length, 'Lowercase':passwordChecks.lower, 'Uppercase':passwordChecks.upper, 'A digit':passwordChecks.digit, 'Special character':passwordChecks.special }).map(([label,ok])=><span key={label} className={ok?'text-emerald-400':'text-white/45'}>{ok?'✓':'○'} {label}</span>)}
              </div>
            </div>
            <p className="text-sm leading-relaxed text-white/55 sm:text-lg">By registering, you agree to our <a href="/terms" className="font-semibold text-white">Terms of Service</a>. Read our <a href="/privacy" className="font-semibold text-white">Privacy Policy</a> to learn how we handle your data.</p>
            {error && <p className="text-sm text-rose-400">{error}</p>}
            <button type="submit" disabled={submitting || !passwordValid || !email.trim()} className={buttonClass}>{submitting?'Creating account…':<><ShieldCheck className="h-6 w-6"/> Create Account</>}</button>
            <button type="button" onClick={()=>{setStep(1);setError('');}} className="mx-auto flex items-center gap-3 py-3 text-lg text-white/80"><ArrowLeft className="h-5 w-5 text-[#ff4169]"/> Back</button>
            <p className="text-center text-base text-white/55 sm:text-[23px]">Already have an account? <button type="button" onClick={()=>onNavigate('/login')} className="font-semibold text-[#ff4169]">Log In</button></p>
          </form>
        )}

        {mode === 'verify-email' && (
          <div className="mt-12 max-w-[900px]">
            {successMsg ? (
              <div className="rounded-[30px] border border-emerald-400/30 bg-emerald-400/10 p-8">
                <div className="flex items-center gap-4"><CheckCircle2 className="h-10 w-10 text-emerald-400"/><h2 className="text-2xl font-bold">Email verified</h2></div>
                <p className="mt-4 text-lg text-white/65">{successMsg}</p>
                <button onClick={()=>onNavigate('/dashboard')} className={`${buttonClass} mt-8`}>Continue to Dashboard <ChevronRight/></button>
              </div>
            ) : changingEmail ? (
              <form onSubmit={handleChangeEmail} className="space-y-6">
                <label className="block text-lg font-medium">New email address</label>
                <input type="email" required value={replacementEmail} onChange={e=>setReplacementEmail(e.target.value)} className={inputClass}/>
                {error && <p className="text-sm text-rose-400">{error}</p>}
                <button type="submit" disabled={submitting} className={buttonClass}>{submitting?'Sending…':'Send new code'}</button>
                <button type="button" onClick={()=>setChangingEmail(false)} className="mx-auto flex items-center gap-2 text-white/75"><ArrowLeft className="h-4 w-4"/> Back</button>
              </form>
            ) : (
              <>
                <div className="mb-10 rounded-[24px] border border-emerald-400/25 bg-[#11100f]/90 px-6 py-5 text-lg text-white/85 sm:text-[22px]">
                  <div className="flex items-center gap-4"><CheckCircle2 className="h-9 w-9 shrink-0 text-emerald-400"/><span>Your account has been created. Check your inbox to verify your email address.</span></div>
                </div>
                <p className="max-w-3xl text-lg leading-relaxed text-white/60 sm:text-[23px]">We sent a 6-digit code to <strong className="font-semibold text-white">{user?.email || email || 'your email address'}</strong> to verify your email address. It can take a few minutes to arrive. If it doesn't show up, check your spam folder.</p>
                <form onSubmit={handleVerify} className="mt-10">
                  <label className="mb-3 block text-[14px] font-medium sm:mb-4 sm:text-[17px] lg:text-[18px]">Code <span className="text-[#ff4169]">*</span></label>
                  <div className="flex overflow-hidden rounded-full border border-white/15 bg-white/[.035] focus-within:border-[#ff4169]/80">
                    <span className="flex items-center border-r border-white/15 px-5 text-[#ff4169]"><KeyRound className="h-7 w-7"/></span>
                    <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\\D/g,'').slice(0,6))} placeholder="••••••" className="w-full bg-transparent px-4 py-5 text-center text-2xl tracking-[.8em] text-white outline-none placeholder:text-white/30"/>
                  </div>
                  <p className="mt-4 text-base text-white/55 sm:text-[22px]">The code expires in 10 minutes.</p>
                  {error && <p className="mt-4 text-sm text-rose-400">{error}</p>}
                  {successMsg && <p className="mt-4 text-sm text-emerald-400">{successMsg}</p>}
                  <button type="submit" disabled={submitting || code.length!==6} className={`${buttonClass} mt-9`}>{submitting?'Verifying…':'Verify Email'}</button>
                </form>
                <button type="button" onClick={()=>{setChangingEmail(true);setReplacementEmail(user?.email || email);setError('');}} className="mt-8 flex w-full items-center justify-center gap-3 rounded-full border border-white/15 bg-white/[.025] py-4 text-lg font-semibold"><Pencil className="h-5 w-5 text-[#ff4169]"/> Change Email</button>
                <button type="button" disabled={resending} onClick={handleResend} className="mt-4 flex w-full items-center justify-center gap-3 rounded-full border border-white/15 bg-white/[.025] py-4 text-lg font-semibold disabled:opacity-50"><Send className="h-5 w-5 text-[#ff4169]"/> {resending?'Sending…':'Resend Code'}</button>
                {successMsg && <p className="mt-4 text-center text-sm text-emerald-400">{successMsg}</p>}
                <div className="mt-10 rounded-[24px] border border-[#8d8aff]/45 bg-[#302c49]/55 px-7 py-6 text-lg text-white/65">
                  <div className="flex items-center gap-4"><Mail className="h-6 w-6 text-[#a19cff]"/> <span>Nothing arrived?</span></div>
                  <a href="mailto:support@vexra.wtf" className="mt-3 inline-block font-semibold text-[#a19cff] underline underline-offset-4">Contact Support</a>
                </div>
                <button type="button" onClick={()=>onNavigate('/login')} className="mx-auto mt-10 flex items-center gap-3 text-lg text-white/80"><ArrowLeft className="h-5 w-5 text-[#ff4169]"/> Use Another Account</button>
              </>
            )}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="mx-auto mt-8 max-w-[560px] space-y-6">
            <h1 className="font-display text-4xl font-extrabold tracking-tight">Welcome back</h1>
            <p className="text-lg text-white/55">Sign in to your VEXRA account.</p>
            <label className="block text-base">Username or Email<input required value={identifier} onChange={e=>setIdentifier(e.target.value)} className={`${inputClass} mt-3`} placeholder="username or you@example.com"/></label>
            <label className="block text-base">Password<div className="relative mt-3"><input type={showPassword?'text':'password'} required value={password} onChange={e=>setPassword(e.target.value)} className={inputClass}/><button type="button" onClick={()=>setShowPassword(v=>!v)} className="absolute right-5 top-1/2 -translate-y-1/2 text-[#ff4169]">{showPassword?<EyeOff/>:<Eye/>}</button></div></label>
            <div className="text-right"><button type="button" onClick={()=>onNavigate('/forgot-password')} className="text-[#ff4169]">Forgot password?</button></div>
            {error && <p className="text-sm text-rose-400">{error}</p>}
            <button type="submit" disabled={submitting} className={buttonClass}>{submitting?'Signing in…':'Log In'}</button>
            <a href="https://discord.gg/vexrawtf" target="_blank" rel="noopener noreferrer" className="flex w-full items-center justify-center gap-3 rounded-full border border-[#5865F2]/45 bg-[#5865F2]/15 py-4 text-base font-semibold text-white transition hover:bg-[#5865F2]/25">
              <MessageDiscord /> Join VEXRA Discord
            </a>
            <p className="text-center text-white/55">Don't have an account? <button type="button" onClick={()=>onNavigate('/register')} className="font-semibold text-[#ff4169]">Create Account</button></p>
          </form>
        )}

        {mode === 'forgot-password' && (
          <form onSubmit={handleForgot} className="mx-auto mt-8 max-w-[560px] space-y-6">
            <h1 className="font-display text-4xl font-extrabold">Reset password</h1>
            <p className="text-lg text-white/55">Enter your account email and we'll send a reset link.</p>
            <input type="email" required value={email} onChange={e=>setEmail(e.target.value)} className={inputClass} placeholder="you@example.com"/>
            {error && <p className="text-sm text-rose-400">{error}</p>}{successMsg && <p className="text-sm text-emerald-400">{successMsg}</p>}
            <button type="submit" disabled={submitting} className={buttonClass}>{submitting?'Sending…':'Send Reset Link'}</button>
            <button type="button" onClick={()=>onNavigate('/login')} className="mx-auto flex items-center gap-2 text-white/70"><ArrowLeft/> Return to Sign In</button>
          </form>
        )}

        {mode === 'reset-password' && (
          <form onSubmit={handleReset} className="mx-auto mt-8 max-w-[560px] space-y-6">
            <h1 className="font-display text-4xl font-extrabold">Set new password</h1>
            <input type="password" required minLength={8} value={newPassword} onChange={e=>setNewPassword(e.target.value)} className={inputClass} placeholder="New password"/>
            {error && <p className="text-sm text-rose-400">{error}</p>}{successMsg && <p className="text-sm text-emerald-400">{successMsg}</p>}
            {successMsg ? <button type="button" onClick={()=>onNavigate('/login')} className={buttonClass}>Sign In with New Password</button> : <button type="submit" disabled={submitting || !searchParams.get('token')} className={buttonClass}>{submitting?'Updating…':'Update Password'}</button>}
          </form>
        )}
      </section>

      <footer className="relative z-10 mx-auto w-full max-w-[1180px] text-sm text-white/50"> <span className="font-semibold text-[#ff4169]">©</span> 2020–2026 vexra </footer>
    </main>
  );
}

function MessageDiscord() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 fill-current"><path d="M19.7 5.3A18.2 18.2 0 0 0 15.2 4l-.6 1.2a16.7 16.7 0 0 0-5.2 0L8.8 4a18.2 18.2 0 0 0-4.5 1.3C1.5 9.5.7 13.6 1.1 17.7a18.3 18.3 0 0 0 5.5 2.8l1.2-2a11.8 11.8 0 0 1-1.9-.9l.5-.4a13 13 0 0 0 11.2 0l.5.4a11.8 11.8 0 0 1-1.9.9l1.2 2a18.3 18.3 0 0 0 5.5-2.8c.5-4.8-.8-8.8-3.2-12.4ZM8.7 14.8c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg>;
}
