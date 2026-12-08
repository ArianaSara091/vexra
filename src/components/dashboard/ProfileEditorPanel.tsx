import React, { useRef, useState } from 'react';
import { Upload, Check, AlertCircle } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../../lib/api';
import { PRESET_AVATARS, ProfileConfig } from '../../types/vexra';

interface Props {
  profile: ProfileConfig;
  onChange: (patch: Partial<ProfileConfig>) => void;
  onUploadComplete: (patch: Partial<ProfileConfig>) => void;
}


function ShowcasePublishForm() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-2" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setStatus('');
      try { await apiRequest('/api/dashboard/showcase', { method: 'POST', body: JSON.stringify({ title, description }) }); setTitle(''); setDescription(''); setStatus('Published to Showcase.'); }
      catch (err) { setStatus(err instanceof Error ? err.message : 'Unable to publish.'); }
      finally { setBusy(false); }
    }}>
      <input value={title} onChange={e => setTitle(e.target.value)} maxLength={60} required placeholder="Template name" className="w-full rounded-lg border border-white/10 bg-[#080808] px-3 py-2 text-sm text-white" />
      <input value={description} onChange={e => setDescription(e.target.value)} maxLength={240} placeholder="Short description (optional)" className="w-full rounded-lg border border-white/10 bg-[#080808] px-3 py-2 text-sm text-white" />
      <button disabled={busy || !title.trim()} className="rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">{busy ? 'Publishing...' : 'Publish to Showcase'}</button>
      {status && <p className="text-xs text-[#9EA6B5]">{status}</p>}
    </form>
  );
}

export function ProfileEditorPanel({ profile, onChange, onUploadComplete }: Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const usernameCheckId = useRef(0);

  const checkUsername = async (value: string) => {
    const clean = value.trim().toLowerCase();
    const checkId = ++usernameCheckId.current;
    if (!clean || clean === profile.username.toLowerCase()) {
      setUsernameStatus('idle');
      return;
    }
    setUsernameStatus('checking');
    try {
      const res = await apiRequest<{ available: boolean }>(`/api/auth/check-username/${encodeURIComponent(clean)}`);
      if (checkId === usernameCheckId.current) {
        setUsernameStatus(res.available ? 'available' : 'taken');
      }
    } catch {
      if (checkId === usernameCheckId.current) setUsernameStatus('idle');
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<{ url: string }>('/api/dashboard/upload/avatar', {
        method: 'POST',
        body: form,
      });
      onUploadComplete({ avatarUrl: res.url });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload avatar.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Avatar Section */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
        <h2 className="text-sm font-semibold text-white">Profile Picture</h2>
        <p className="mt-1 text-xs text-[#9EA6B5]">
          Upload PNG, JPG, WebP, or animated GIF up to 8 MB.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <div className="h-16 w-16 overflow-hidden rounded-full border border-white/15 bg-[#151821]">
            {profile.avatarUrl ? (
              <img
                src={resolveMediaUrl(profile.avatarUrl)}
                alt="Avatar preview"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-lg font-semibold text-white">
                {(profile.displayName || profile.username).slice(0, 1).toUpperCase()}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleAvatarUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#168BFF] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading...' : 'Upload Avatar'}
            </button>

            {PRESET_AVATARS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange({ avatarUrl: preset.url })}
                className="rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2 text-xs text-[#D0D5DF] transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                Use {preset.name}
              </button>
            ))}

            {profile.avatarUrl && (
              <button
                type="button"
                onClick={() => onChange({ avatarUrl: '' })}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs text-[#9EA6B5] transition-colors hover:text-rose-400"
              >
                Remove
              </button>
            )}
          </div>
        </div>
        {uploadError && <p className="mt-2 text-xs text-rose-400">{uploadError}</p>}
      </div>

      {/* Identity Fields */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white">Identity & Bio</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Display Name</label>
            <input
              type="text"
              maxLength={48}
              value={profile.displayName}
              onChange={(e) => onChange({ displayName: e.target.value })}
              placeholder="Your display name"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2.5 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Username Handle</label>
            <div className="mt-1.5 flex items-center rounded-lg border border-white/12 bg-[#080808] focus-within:border-[#168BFF]">
              <span className="pl-3.5 font-mono-tabular text-xs text-[#7D8596]">vexra.wtf/</span>
              <input
                type="text"
                maxLength={24}
                value={profile.username}
                onChange={(e) => {
                  onChange({ username: e.target.value.toLowerCase() });
                  usernameCheckId.current += 1;
                  setUsernameStatus('idle');
                }}
                onBlur={(e) => checkUsername(e.target.value)}
                className="w-full bg-transparent px-1.5 py-2.5 font-mono-tabular text-sm text-white focus:outline-none"
              />
              {usernameStatus === 'available' && <Check className="mr-3 h-4 w-4 shrink-0 text-emerald-400" />}
              {usernameStatus === 'taken' && <AlertCircle className="mr-3 h-4 w-4 shrink-0 text-rose-400" />}
            </div>
            {usernameStatus === 'taken' && (
              <p className="mt-1 text-xs text-rose-400">That username is unavailable.</p>
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="block text-xs font-medium text-[#C4C9D4]">Biography</label>
            <span className="font-mono-tabular text-[11px] text-[#7D8596]">{profile.bio.length}/320</span>
          </div>
          <textarea
            rows={4}
            maxLength={320}
            value={profile.bio}
            onChange={(e) => onChange({ bio: e.target.value })}
            placeholder="Write a short bio, location, or status..."
            className="mt-1.5 w-full resize-none rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2.5 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
          />
        </div>
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">Profile Showcase</h2>
        <p className="text-xs text-[#9EA6B5]">Share a snapshot of your current profile styling with the VEXRA community.</p>
        <ShowcasePublishForm />
      </div>

      {/* Visibility & View Counter */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white">Publishing & Counters</h2>

        <label className="flex cursor-pointer items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-white">Publicly Visible</div>
            <div className="text-xs text-[#9EA6B5]">
              Allow anyone to visit vexra.wtf/{profile.username}
            </div>
          </div>
          <input
            type="checkbox"
            checked={profile.isPublished}
            onChange={(e) => onChange({ isPublished: e.target.checked })}
            className="h-4 w-4 accent-[#168BFF]"
          />
        </label>

        <div className="border-t border-white/[0.06] pt-4">
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-white">Show View Counter</div>
              <div className="text-xs text-[#9EA6B5]">
                Display your real view count at the bottom of your profile card
              </div>
            </div>
            <input
              type="checkbox"
              checked={profile.showViews}
              onChange={(e) => onChange({ showViews: e.target.checked })}
              className="h-4 w-4 accent-[#168BFF]"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
