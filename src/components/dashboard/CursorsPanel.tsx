import React, { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { CURSOR_PRESETS, ProfileConfig } from '../../types/vexra';
import { CustomCursorLayer } from '../CustomCursorLayer';

interface Props {
  profile: ProfileConfig;
  onChange: (patch: Partial<ProfileConfig>) => void;
  onUploadComplete: (patch: Partial<ProfileConfig>) => void;
}

export function CursorsPanel({ profile, onChange, onUploadComplete }: Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const testPadRef = useRef<HTMLDivElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<{ url: string }>('/api/dashboard/upload/cursor', {
        method: 'POST',
        body: form,
      });
      onUploadComplete({ cursorUrl: res.url, cursorPreset: 'custom' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload cursor.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
        <h2 className="text-sm font-semibold text-white">Cursor Style</h2>
        <p className="mt-1 text-xs text-[#9EA6B5]">
          Replace the pointer on your public profile with a precision reticle or custom uploaded cursor.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {CURSOR_PRESETS.map((c) => {
            const active = profile.cursorPreset === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onChange({ cursorPreset: c.id })}
                className={`rounded-lg border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-[#168BFF] bg-[#168BFF]/10'
                    : 'border-white/[0.08] bg-[#080808] hover:border-white/20'
                }`}
              >
                <div className="text-sm font-medium text-white">{c.name}</div>
                <div className="mt-1 text-xs text-[#9EA6B5]">{c.description}</div>
              </button>
            );
          })}
        </div>

        <div className="mt-5 border-t border-white/[0.06] pt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-white">Custom Cursor File</div>
              <div className="text-xs text-[#9EA6B5]">PNG, WebP, GIF, or CUR (recommended 32x32px, max 2 MB)</div>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/webp,image/gif,.cur"
                onChange={handleUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.09] disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'Uploading...' : 'Upload Cursor'}
              </button>
            </div>
          </div>
          {error && <p className="text-xs text-rose-400">{error}</p>}

          <label className="flex cursor-pointer items-center justify-between gap-4 border-t border-white/[0.06] pt-4">
            <div>
              <div className="text-sm font-medium text-white">Pointer Motion Trail</div>
              <div className="text-xs text-[#9EA6B5]">
                Render subtle fading trail dots following pointer velocity
              </div>
            </div>
            <input
              type="checkbox"
              checked={profile.cursorTrail}
              onChange={(e) => onChange({ cursorTrail: e.target.checked })}
              className="h-4 w-4 accent-[#168BFF]"
            />
          </label>
        </div>
      </div>

      {/* Live interactive cursor test zone */}
      <div
        ref={testPadRef}
        style={{ cursor: profile.cursorPreset !== 'default' ? 'none' : 'auto' }}
        className="relative flex h-40 items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#080808] text-center select-none"
      >
        <CustomCursorLayer
          preset={profile.cursorPreset}
          customUrl={profile.cursorUrl}
          accentColor={profile.accentColor}
          trail={profile.cursorTrail}
          containerRef={testPadRef}
        />
        <div className="pointer-events-none px-4">
          <div className="text-xs font-medium text-[#D0D5DF]">Interactive Cursor Test Area</div>
          <div className="mt-1 text-xs text-[#7D8596]">Move pointer inside this frame to test tracking</div>
        </div>
      </div>
    </div>
  );
}
