import React, { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../../lib/api';
import { PRESET_BACKGROUNDS, ProfileConfig } from '../../types/vexra';

interface Props {
  profile: ProfileConfig;
  onChange: (patch: Partial<ProfileConfig>) => void;
  onUploadComplete: (patch: Partial<ProfileConfig>) => void;
}

export function BackgroundsPanel({ profile, onChange, onUploadComplete }: Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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
      const res = await apiRequest<{ url: string; mimeType?: string; file?: { mimeType: string } }>(
        '/api/dashboard/upload/background',
        {
          method: 'POST',
          body: form,
        }
      );
      const mime = res.file?.mimeType || res.mimeType || '';
      onUploadComplete({
        backgroundUrl: res.url,
        backgroundType: mime.startsWith('video/') ? 'video' : 'image',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload background.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload custom image or video */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white">Upload Image or Video</h2>
            <p className="mt-1 text-xs text-[#9EA6B5]">
              Supports MP4, WebM video loops or PNG, JPG, WebP, GIF images up to 30 MB.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm"
              onChange={handleUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading...' : 'Upload Background'}
            </button>
          </div>
        </div>

        {error && <p className="text-xs text-rose-400">{error}</p>}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#C4C9D4]">Custom Media URL</label>
            <input
              type="url"
              value={profile.backgroundUrl}
              onChange={(e) => onChange({ backgroundUrl: e.target.value })}
              placeholder="https://..."
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2 font-mono-tabular text-xs text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Media Type</label>
            <select
              value={profile.backgroundType}
              onChange={(e) =>
                onChange({ backgroundType: e.target.value as ProfileConfig['backgroundType'] })
              }
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3 py-2 text-xs text-white focus:border-[#168BFF] focus:outline-none"
            >
              <option value="image">Image</option>
              <option value="video">Video Loop</option>
              <option value="none">Solid Obsidian</option>
            </select>
          </div>
        </div>
      </div>

      {/* Curated Obsidian Presets */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
        <h2 className="text-sm font-semibold text-white">Curated Presets</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {PRESET_BACKGROUNDS.map((bg) => {
            const active =
              bg.type === 'none'
                ? profile.backgroundType === 'none'
                : profile.backgroundUrl === bg.url && profile.backgroundType === bg.type;
            return (
              <button
                key={bg.id}
                type="button"
                onClick={() => onChange({ backgroundUrl: bg.url, backgroundType: bg.type })}
                className={`group overflow-hidden rounded-xl border text-left transition-colors ${
                  active
                    ? 'border-[#168BFF] ring-1 ring-[#168BFF]'
                    : 'border-white/[0.08] hover:border-white/25'
                }`}
              >
                <div className="relative h-28 w-full overflow-hidden bg-[#080808]">
                  {bg.url ? (
                    <img
                      src={resolveMediaUrl(bg.url)}
                      alt={bg.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="h-full w-full bg-[radial-gradient(circle_at_50%_20%,rgba(22,139,255,0.18),#080808_70%)]" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <div className="absolute bottom-2.5 left-3 text-xs font-medium text-white">
                    {bg.name}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Blur & Scrim Controls */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-5">
        <h2 className="text-sm font-semibold text-white">Backdrop Optics</h2>

        <div>
          <div className="flex justify-between text-xs">
            <span className="text-[#C4C9D4]">Background Blur</span>
            <span className="font-mono-tabular text-white">{profile.backgroundBlur}px</span>
          </div>
          <input
            type="range"
            min={0}
            max={24}
            value={profile.backgroundBlur}
            onChange={(e) => onChange({ backgroundBlur: Number(e.target.value) })}
            className="mt-2 w-full accent-[#168BFF]"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs">
            <span className="text-[#C4C9D4]">Background Brightness</span>
            <span className="font-mono-tabular text-white">{profile.backgroundOpacity}%</span>
          </div>
          <input
            type="range"
            min={10}
            max={100}
            value={profile.backgroundOpacity}
            onChange={(e) => onChange({ backgroundOpacity: Number(e.target.value) })}
            className="mt-2 w-full accent-[#168BFF]"
          />
        </div>
      </div>
    </div>
  );
}
