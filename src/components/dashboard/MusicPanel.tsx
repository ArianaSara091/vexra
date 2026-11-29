import React, { useRef, useState } from 'react';
import { Music2, Trash2, Upload } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../../lib/api';
import { ProfileConfig } from '../../types/vexra';

interface Props {
  profile: ProfileConfig;
  onChange: (patch: Partial<ProfileConfig>) => void;
  onUploadComplete: (patch: Partial<ProfileConfig>) => void;
}

export function MusicPanel({ profile, onChange, onUploadComplete }: Props) {
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [error, setError] = useState('');

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAudio(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<{ url: string; originalName?: string; file?: { originalName: string } }>(
        '/api/dashboard/upload/music',
        {
          method: 'POST',
          body: form,
        }
      );
      const rawName = res.file?.originalName || res.originalName || 'Audio Track';
      const baseTitle = rawName.replace(/\.[^.]+$/, '');
      onUploadComplete({
        musicUrl: res.url,
        musicTitle: profile.musicTitle || baseTitle,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload audio track.');
    } finally {
      setUploadingAudio(false);
      if (audioInputRef.current) audioInputRef.current.value = '';
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<{ url: string }>('/api/dashboard/upload/music_cover', {
        method: 'POST',
        body: form,
      });
      onUploadComplete({ musicCoverUrl: res.url });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload cover artwork.');
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white">Audio Track</h2>
            <p className="mt-1 text-xs text-[#9EA6B5]">
              Upload MP3, WAV, OGG, or M4A up to 25 MB, or link a direct HTTPS audio file.
            </p>
          </div>
          {profile.musicUrl && (
            <button
              type="button"
              onClick={() => onChange({ musicUrl: '', musicTitle: '', musicArtist: '' })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-[#9EA6B5] transition-colors hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Track
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/aac"
            onChange={handleAudioUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadingAudio}
            onClick={() => audioInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            {uploadingAudio ? 'Uploading Audio...' : 'Upload Audio File'}
          </button>

          <input
            ref={coverInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleCoverUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadingCover}
            onClick={() => coverInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-4 py-2 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-white/[0.08] disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            {uploadingCover ? 'Uploading Cover...' : 'Upload Cover Art'}
          </button>
        </div>

        {error && <p className="text-xs text-rose-400">{error}</p>}

        <div>
          <label className="block text-xs font-medium text-[#C4C9D4]">Direct Audio URL (Optional)</label>
          <input
            type="url"
            value={profile.musicUrl}
            onChange={(e) => onChange({ musicUrl: e.target.value })}
            placeholder="https://cdn.example.com/track.mp3"
            className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2.5 font-mono-tabular text-xs text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Track Title</label>
            <input
              type="text"
              maxLength={80}
              value={profile.musicTitle}
              onChange={(e) => onChange({ musicTitle: e.target.value })}
              placeholder="Midnight Signal"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2.5 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#C4C9D4]">Artist</label>
            <input
              type="text"
              maxLength={80}
              value={profile.musicArtist}
              onChange={(e) => onChange({ musicArtist: e.target.value })}
              placeholder="Artist name"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#080808] px-3.5 py-2.5 text-sm text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
            />
          </div>
        </div>

        {/* Cover preview & native audio test player */}
        {profile.musicUrl && (
          <div className="flex flex-col gap-3 rounded-lg border border-white/[0.08] bg-[#080808] p-3.5 sm:flex-row sm:items-center">
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#141720]">
              {profile.musicCoverUrl ? (
                <img
                  src={resolveMediaUrl(profile.musicCoverUrl)}
                  alt="Cover artwork"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[#9EA6B5]">
                  <Music2 className="h-4 w-4" />
                </div>
              )}
            </div>
            <audio
              controls
              src={resolveMediaUrl(profile.musicUrl)}
              className="h-9 w-full"
            />
          </div>
        )}
      </div>

      {/* Player Behavior */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white">Playback Options</h2>

        <label className="flex cursor-pointer items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-white">Show Music Widget</div>
            <div className="text-xs text-[#9EA6B5]">
              Render the interactive audio player below your profile card
            </div>
          </div>
          <input
            type="checkbox"
            checked={profile.musicVisible}
            onChange={(e) => onChange({ musicVisible: e.target.checked })}
            className="h-4 w-4 accent-[#168BFF]"
          />
        </label>

        <div className="border-t border-white/[0.06] pt-4">
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-white">Autoplay After Click-to-Enter</div>
              <div className="text-xs text-[#9EA6B5]">
                Start audio playback immediately when a visitor clicks to enter your page
              </div>
            </div>
            <input
              type="checkbox"
              checked={profile.musicAutoplay}
              onChange={(e) => onChange({ musicAutoplay: e.target.checked })}
              className="h-4 w-4 accent-[#168BFF]"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
