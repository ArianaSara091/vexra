import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Eye,
  Music2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  ArrowUpRight,
  X,
} from 'lucide-react';
import { AwardedBadge, CustomButton, ProfileData, SocialLink } from '../types';
import { isSafeDisplayUrl } from '../lib/constants';
import { resolveMediaUrl } from '../lib/api';
import { ProfileEffectsCanvas } from './ProfileEffectsCanvas';
import { CustomCursorLayer } from './CustomCursorLayer';
import { CustomButtonIcon, SocialPlatformIcon } from './SocialIcons';
import { BadgeIcon } from './BadgeIcon';

interface ProfileRendererProps {
  profile: ProfileData;
  socialLinks: SocialLink[];
  customButtons: CustomButton[];
  badges?: AwardedBadge[];
  isPreview?: boolean;
  mobileFrame?: boolean;
  onSocialClick?: (link: SocialLink) => void;
  onButtonClick?: (button: CustomButton) => void;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const ProfileRenderer: React.FC<ProfileRendererProps> = ({
  profile,
  socialLinks,
  customButtons,
  badges = [],
  isPreview = false,
  mobileFrame = false,
  onSocialClick,
  onButtonClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [entered, setEntered] = useState<boolean>(() => !profile.clickToEnter);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.65);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);
  const [selectedBadge, setSelectedBadge] = useState<AwardedBadge | null>(null);

  useEffect(() => {
    setEntered(!profile.clickToEnter);
  }, [profile.clickToEnter]);

  useEffect(() => {
    if (selectedBadge && !badges.some((b) => b.id === selectedBadge.id)) {
      setSelectedBadge(null);
    }
  }, [badges, selectedBadge]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile.avatarUrl]);

  useEffect(() => {
    setBgFailed(false);
  }, [profile.backgroundUrl, profile.backgroundType]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  const safeBgUrl = isSafeDisplayUrl(profile.backgroundUrl) ? resolveMediaUrl(profile.backgroundUrl) : '';
  const safeAvatarUrl = isSafeDisplayUrl(profile.avatarUrl) ? resolveMediaUrl(profile.avatarUrl) : '';
  const safeMusicUrl = isSafeDisplayUrl(profile.musicUrl) ? resolveMediaUrl(profile.musicUrl) : '';
  const safeCoverUrl = isSafeDisplayUrl(profile.musicCoverUrl) ? resolveMediaUrl(profile.musicCoverUrl) : '';

  const handleEnter = () => {
    setEntered(true);
    if (safeMusicUrl && profile.musicAutoplay && audioRef.current) {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const toggleAudio = () => {
    const audio = audioRef.current;
    if (!audio || !safeMusicUrl) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (audioRef.current && Number.isFinite(val)) {
      audioRef.current.currentTime = val;
      setCurrentTime(val);
    }
  };

  const enabledSocials = socialLinks.filter((l) => l.enabled && isSafeDisplayUrl(l.url));
  const enabledButtons = customButtons.filter((b) => b.enabled && isSafeDisplayUrl(b.url));

  const accent = /^#[0-9a-fA-F]{6}$/.test(profile.accentColor) ? profile.accentColor : '#168BFF';
  const cardBgAlpha = Math.max(0.2, Math.min(1, profile.cardOpacity / 100));
  const bgScrimAlpha = Math.max(0.1, Math.min(1, (100 - profile.backgroundOpacity) / 100 + 0.25));
  const isCentered = profile.layoutAlign === 'center';

  const initials = (profile.displayName || profile.username || 'V')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden bg-[#080808] text-[#F8FAFC] ${
        isPreview ? 'min-h-[640px] h-full' : 'min-h-screen'
      } ${profile.cursorPreset !== 'default' ? 'cursor-none' : ''}`}
      style={{ fontFamily: `'${profile.fontFamily || 'Outfit'}', 'Plus Jakarta Sans', sans-serif` }}
    >
      {/* Background Layer */}
      {profile.backgroundType !== 'none' && safeBgUrl && !bgFailed && (
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{
            filter: profile.backgroundBlur > 0 ? `blur(${profile.backgroundBlur}px)` : undefined,
            transform: profile.backgroundBlur > 0 ? 'scale(1.06)' : undefined,
          }}
          aria-hidden="true"
        >
          {profile.backgroundType === 'video' ? (
            <video
              src={safeBgUrl}
              autoPlay
              loop
              muted
              playsInline
              onError={() => setBgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              src={safeBgUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setBgFailed(true)}
              className="h-full w-full object-cover"
            />
          )}
        </div>
      )}

      {/* Contrast Scrim */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 25%, rgba(8,8,8,${Math.max(
            0.25,
            bgScrimAlpha * 0.72
          )}) 0%, rgba(8,8,8,${Math.min(0.95, bgScrimAlpha + 0.15)}) 100%)`,
        }}
        aria-hidden="true"
      />

      {/* Atmospheric Effects */}
      <ProfileEffectsCanvas effect={profile.profileEffect} accentColor={accent} />

      {/* Custom Cursor */}
      <CustomCursorLayer
        preset={profile.cursorPreset}
        cursorUrl={profile.cursorUrl}
        accentColor={accent}
        trail={profile.cursorTrail}
        containerRef={isPreview ? containerRef : undefined}
      />

      {/* Hidden HTML5 Audio Engine */}
      {safeMusicUrl && (
        <audio
          ref={audioRef}
          src={safeMusicUrl}
          loop
          preload="metadata"
          onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime || 0)}
          onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
          onEnded={() => setIsPlaying(false)}
        />
      )}

      {/* Optional Click-to-Enter Gate */}
      {!entered && (
        <button
          type="button"
          onClick={handleEnter}
          className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#080808]/88 backdrop-blur-xl transition-opacity duration-300 cursor-pointer focus-visible:outline-none"
        >
          <span className="text-lg sm:text-xl font-medium tracking-wide text-white">
            {profile.enterText || 'Click to enter'}
          </span>
          <span className="mt-2 text-xs text-[#A1A7B3]">
            vexra.wtf/{profile.username}
          </span>
        </button>
      )}

      {/* Main Centered Profile Viewport */}
      <div
        className={`relative z-20 mx-auto flex min-h-full w-full items-center justify-center ${
          mobileFrame ? 'px-4 py-8' : 'px-4 py-12 sm:px-6'
        }`}
      >
        <div
          className={`w-full transition-all duration-300 ${
            mobileFrame ? 'max-w-[420px]' : 'max-w-[760px]'
          }`}
          style={{
            backgroundColor: `rgba(12, 14, 19, ${cardBgAlpha})`,
            backdropFilter: `blur(${profile.cardBlur}px)`,
            WebkitBackdropFilter: `blur(${profile.cardBlur}px)`,
            borderRadius: `${profile.cardRadius}px`,
            border: profile.cardBorderGlow
              ? `1px solid ${accent}44`
              : '1px solid rgba(255, 255, 255, 0.08)',
            boxShadow: profile.cardBorderGlow
              ? `0 24px 60px rgba(0, 0, 0, 0.65), 0 0 36px ${accent}18`
              : '0 24px 60px rgba(0, 0, 0, 0.65)',
          }}
        >
          <div className={`${mobileFrame ? 'p-5' : 'p-6 sm:p-8'} flex flex-col gap-5`}>
            {/* Header / Identity */}
            <div
              className={`flex flex-col sm:flex-row sm:items-center gap-5 ${
                isCentered ? 'sm:justify-center text-center' : 'sm:justify-start text-left'
              }`}
            >
              <div
                className="relative h-28 w-28 sm:h-36 sm:w-36 shrink-0 overflow-hidden rounded-full border-2 bg-[#12151C]"
                style={{
                  boxShadow: profile.cardBorderGlow ? `0 0 24px ${accent}30` : undefined,
                }}
              >
                {safeAvatarUrl && !avatarFailed ? (
                  <img
                    src={safeAvatarUrl}
                    alt={`${profile.displayName || profile.username} avatar`}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xl font-semibold text-[#C4C9D4]">
                    {initials}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-3">
              <div className="min-w-0 max-w-full">
                <div
                  className={`flex items-center gap-1.5 ${
                    isCentered ? 'justify-center' : 'justify-start'
                  }`}
                >
                  <h1 className="truncate text-3xl sm:text-4xl font-semibold tracking-tight" style={{ color: accent }}>
                    {profile.displayName || profile.username}
                  </h1>
                  {profile.emailVerified && (
                    <span title="Verified account" className="shrink-0" style={{ color: accent }}>
                      <BadgeCheck className="h-5 w-5" />
                    </span>
                  )}
                </div>

                <div
                  className={`mt-1 flex flex-wrap items-center gap-2 text-xs text-[#A1A7B3] ${
                    isCentered ? 'justify-center' : 'justify-start'
                  }`}
                >
                  <span className="font-mono-tabular">@{profile.username}</span>
                  {profile.showViews && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular">
                        <Eye className="h-3.5 w-3.5" />
                        {profile.viewsCount.toLocaleString()} views
                      </span>
                    </>
                  )}
                </div>
              </div>

              {profile.bio && (
                <p
                  className={`max-w-[44ch] text-sm leading-relaxed text-[#C4C9D4] whitespace-pre-line ${
                    isCentered ? 'mx-auto text-center' : 'text-left'
                  }`}
                >
                  {profile.bio}
                </p>
              )}

              {profile.createdAt && (
                <div className={`mt-1 flex items-center gap-2 text-xs ${isCentered ? 'justify-center' : 'justify-start'}`} style={{ color: `${accent}CC` }}>
                  <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent, boxShadow: `0 0 10px ${accent}` }} />
                  Joined {new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}
                </div>
              )}

              {/* Earned Badges Grid */}
              {badges.length > 0 && (
                <div className={`w-full space-y-2 ${isCentered ? 'text-center' : 'text-left'}`}>
                  <div
                    className={`flex flex-wrap items-center gap-1.5 ${
                      isCentered ? 'justify-center' : 'justify-start'
                    }`}
                  >
                    {badges.map((badge) => {
                      const badgeColor = /^#[0-9a-fA-F]{6}$/.test(badge.color) ? badge.color : accent;
                      const isSelected = selectedBadge?.id === badge.id;
                      return (
                        <button
                          key={badge.id}
                          type="button"
                          onClick={() =>
                            setSelectedBadge((prev) => (prev?.id === badge.id ? null : badge))
                          }
                          title={badge.name}
                          aria-label={`${badge.name} badge`}
                          aria-pressed={isSelected}
                          className={`group relative flex h-7 min-w-7 items-center justify-center rounded-full border bg-black/25 px-2 transition-all duration-150 hover:-translate-y-0.5 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
                            isSelected ? 'scale-105 bg-white/[0.09]' : ''
                          }`}
                          style={{
                            borderColor: isSelected ? `${badgeColor}B3` : `${badgeColor}4D`,
                            boxShadow: isSelected
                              ? `0 0 20px ${badgeColor}50, inset 0 0 10px ${badgeColor}24`
                              : `0 0 14px ${badgeColor}26`,
                            ['--tw-ring-color' as string]: badgeColor,
                          }}
                        >
                          <BadgeIcon svgIcon={badge.svgIcon} name={badge.name} className="h-3.5 w-3.5" />
                        </button>
                      );
                    })}
                  </div>

                  {selectedBadge && (
                    <div
                      role="dialog"
                      aria-label={selectedBadge.name}
                      className="mx-auto w-full rounded-xl border bg-black/55 p-3 text-left backdrop-blur-md transition-all"
                      style={{
                        borderColor: `${
                          /^#[0-9a-fA-F]{6}$/.test(selectedBadge.color)
                            ? selectedBadge.color
                            : accent
                        }55`,
                        boxShadow: `0 10px 28px rgba(0,0,0,0.45), 0 0 20px ${
                          /^#[0-9a-fA-F]{6}$/.test(selectedBadge.color)
                            ? selectedBadge.color
                            : accent
                        }22`,
                      }}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-white/[0.04]"
                            style={{
                              borderColor: `${
                                /^#[0-9a-fA-F]{6}$/.test(selectedBadge.color)
                                  ? selectedBadge.color
                                  : accent
                              }55`,
                            }}
                          >
                            <BadgeIcon
                              svgIcon={selectedBadge.svgIcon}
                              name={selectedBadge.name}
                              className="h-4.5 w-4.5"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-white">
                                {selectedBadge.name}
                              </span>
                              <span className="rounded border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-[#A1A7B3]">
                                {selectedBadge.category}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs leading-relaxed text-[#C4C9D4]">
                              {selectedBadge.description || 'Awarded profile badge.'}
                            </p>
                            {selectedBadge.requirement && (
                              <p className="mt-1 text-[11px] leading-relaxed text-[#9EA6B5]">
                                Requirement: {selectedBadge.requirement}
                              </p>
                            )}
                            {selectedBadge.awardedAt && (
                              <p className="mt-1 font-mono-tabular text-[10px] text-[#7D8596]">
                                Awarded {new Date(selectedBadge.awardedAt).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedBadge(null)}
                          aria-label="Close badge details"
                          className="rounded-md p-1 text-[#7D8596] hover:bg-white/10 hover:text-white cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              </div>
            </div>

            {/* Social Media Row */}
            {enabledSocials.length > 0 && (
              <div
                className={`flex flex-wrap gap-2.5 ${
                  isCentered ? 'justify-center' : 'justify-start'
                }`}
              >
                {enabledSocials.map((link) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={link.label || link.platform}
                    aria-label={link.label || link.platform}
                    onClick={(e) => {
                      if (isPreview) {
                        e.preventDefault();
                      }
                      onSocialClick?.(link);
                    }}
                    className="group flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-[#C4C9D4] transition-all duration-150 hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.09] hover:text-white focus-visible:outline-none focus-visible:ring-2"
                    style={{ ['--tw-ring-color' as string]: accent }}
                  >
                    <SocialPlatformIcon platform={link.platform} className="h-4.5 w-4.5" />
                  </a>
                ))}
              </div>
            )}

            {/* Custom Action Buttons */}
            {enabledButtons.length > 0 && (
              <div className="flex flex-col gap-2.5">
                {enabledButtons.map((btn) => {
                  const baseStyle =
                    btn.style === 'solid'
                      ? {
                          backgroundColor: accent,
                          color: '#FFFFFF',
                          borderColor: accent,
                        }
                      : btn.style === 'outline'
                      ? {
                          backgroundColor: 'transparent',
                          color: '#F8FAFC',
                          borderColor: `${accent}66`,
                        }
                      : {
                          backgroundColor: 'rgba(255, 255, 255, 0.045)',
                          color: '#F8FAFC',
                          borderColor: 'rgba(255, 255, 255, 0.1)',
                        };

                  return (
                    <a
                      key={btn.id}
                      href={btn.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (isPreview) {
                          e.preventDefault();
                        }
                        onButtonClick?.(btn);
                      }}
                      className="group flex min-h-[48px] items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2"
                      style={baseStyle}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            btn.style === 'solid' ? 'bg-black/20 text-white' : 'bg-white/[0.06] text-[#C4C9D4]'
                          }`}
                        >
                          <CustomButtonIcon icon={btn.icon} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 text-left">
                          <div className="truncate text-sm font-medium">{btn.title}</div>
                          {btn.subtitle && (
                            <div
                              className={`truncate text-xs ${
                                btn.style === 'solid' ? 'text-white/80' : 'text-[#A1A7B3]'
                              }`}
                            >
                              {btn.subtitle}
                            </div>
                          )}
                        </div>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                    </a>
                  );
                })}
              </div>
            )}

            {/* Embedded Music Player */}
            {profile.musicVisible && safeMusicUrl && (
              <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#141720]">
                    {safeCoverUrl ? (
                      <img
                        src={safeCoverUrl}
                        alt={profile.musicTitle || 'Track cover'}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Music2 className="h-5 w-5 text-[#A1A7B3]" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-white">
                      {profile.musicTitle || 'Untitled Track'}
                    </div>
                    <div className="truncate text-xs text-[#A1A7B3]">
                      {profile.musicArtist || 'Audio'}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A7B3] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      {isMuted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleAudio}
                      aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-white transition-transform hover:scale-105 cursor-pointer"
                      style={{ backgroundColor: accent }}
                    >
                      {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2.5 text-[11px] font-mono-tabular text-[#A1A7B3]">
                  <span className="w-8 shrink-0">{formatDuration(currentTime)}</span>
                  <input
                    type="range"
                    min={0}
                    max={duration || 100}
                    value={Math.min(currentTime, duration || 100)}
                    onChange={handleSeek}
                    aria-label="Audio progress"
                    className="vexra-slider w-full"
                  />
                  <span className="w-8 shrink-0 text-right">{formatDuration(duration)}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quiet Attribution Footer */}
      <div className="pointer-events-auto relative z-20 pb-5 text-center text-xs text-[#7A8291]">
        <a href="/" className="transition-colors hover:text-white">
          vexra.wtf
        </a>
      </div>
    </div>
  );
};
