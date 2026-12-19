import React, { useEffect, useRef, useState } from 'react';
import {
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

const PROFILE_THEME_STYLES: Record<string, string> = {
  AURORA: '.vexra-profile-root .relative.z-20 > div > div { background: linear-gradient(135deg,rgba(13,72,76,.94),rgba(22,35,75,.94),rgba(71,35,92,.94)) !important; border-color: rgba(94,234,212,.45) !important; box-shadow: 0 24px 70px rgba(0,0,0,.48),0 0 38px rgba(45,212,191,.18) !important; } .vexra-profile-root a.rounded-full { background: rgba(45,212,191,.13) !important; border-color: rgba(94,234,212,.45) !important; }',
  SUNSET: '.vexra-profile-root .relative.z-20 > div > div { background: linear-gradient(135deg,rgba(95,35,49,.95),rgba(91,48,38,.94),rgba(75,48,24,.94)) !important; border-color: rgba(251,146,60,.5) !important; box-shadow: 0 24px 70px rgba(0,0,0,.48),0 0 38px rgba(251,113,133,.18) !important; } .vexra-profile-root a.rounded-full { background: rgba(251,113,133,.13) !important; border-color: rgba(251,146,60,.45) !important; }',
  MIDNIGHT: '.vexra-profile-root .relative.z-20 > div > div { background: linear-gradient(145deg,rgba(7,20,40,.97),rgba(13,39,70,.95)) !important; border-color: rgba(96,165,250,.4) !important; box-shadow: 0 24px 70px rgba(0,0,0,.5),0 0 38px rgba(59,130,246,.16) !important; } .vexra-profile-root a.rounded-full { background: rgba(59,130,246,.13) !important; border-color: rgba(96,165,250,.4) !important; }',
  CARBON: '.vexra-profile-root .relative.z-20 > div > div { background: linear-gradient(145deg,rgba(24,27,32,.98),rgba(45,49,56,.96)) !important; border-color: rgba(156,163,175,.35) !important; box-shadow: 0 24px 70px rgba(0,0,0,.55),0 0 32px rgba(148,163,184,.1) !important; } .vexra-profile-root a.rounded-full { background: rgba(156,163,175,.12) !important; border-color: rgba(156,163,175,.35) !important; }',
  HOLOGRAPHIC: '.vexra-profile-root .relative.z-20 > div > div { background: linear-gradient(135deg,rgba(67,35,91,.94),rgba(20,65,83,.94),rgba(89,66,34,.94)) !important; border-color: rgba(216,180,254,.52) !important; box-shadow: 0 24px 70px rgba(0,0,0,.48),0 0 42px rgba(192,132,252,.2) !important; } .vexra-profile-root a.rounded-full { background: rgba(192,132,252,.13) !important; border-color: rgba(103,232,249,.42) !important; }',
  RUBY: '.vexra-profile-root .relative.z-20 > div > div { background: linear-gradient(145deg,rgba(75,12,25,.97),rgba(48,13,26,.96),rgba(22,10,15,.97)) !important; border-color: rgba(248,113,113,.48) !important; box-shadow: 0 24px 70px rgba(0,0,0,.52),0 0 38px rgba(220,38,38,.2) !important; } .vexra-profile-root a.rounded-full { background: rgba(220,38,38,.13) !important; border-color: rgba(248,113,113,.45) !important; }',
};

const CRIMSON_GLASS_PROFILE_CSS = `.vexra-profile-root .vexra-profile-card { border: 1px solid rgba(239, 35, 55, .72) !important; background: linear-gradient(145deg, rgba(28, 8, 12, .88), rgba(8, 8, 11, .91)) !important; box-shadow: 0 24px 70px rgba(0,0,0,.58), 0 0 28px rgba(239,35,55,.24), inset 0 1px 0 rgba(255,255,255,.09) !important; }
.vexra-profile-root .vexra-card-avatar { border-color: rgba(239,35,55,.78) !important; box-shadow: 0 0 22px rgba(239,35,55,.22); }
.vexra-profile-root .vexra-card-details h1 { text-shadow: 0 0 20px rgba(239,35,55,.28); }
.vexra-profile-root .vexra-card-socials a { border-color: rgba(239,35,55,.34) !important; background: rgba(35,8,13,.46) !important; }
.vexra-profile-root .vexra-card-socials a:hover { border-color: rgba(255,65,80,.8) !important; box-shadow: 0 0 18px rgba(239,35,55,.2); }
.vexra-profile-root .vexra-music-player { border-color: rgba(239,35,55,.34) !important; background: linear-gradient(120deg,rgba(45,8,15,.55),rgba(8,8,11,.72)) !important; box-shadow: inset 0 1px 0 rgba(255,255,255,.06); }
.vexra-profile-root .vexra-music-player .vexra-slider { accent-color: #ef2337; }
@media (prefers-reduced-motion: no-preference) { .vexra-profile-root .vexra-profile-card { animation: vexra-crimson-glow 5s ease-in-out infinite alternate; } @keyframes vexra-crimson-glow { from { box-shadow: 0 24px 70px rgba(0,0,0,.58), 0 0 20px rgba(239,35,55,.16), inset 0 1px 0 rgba(255,255,255,.09); } to { box-shadow: 0 24px 70px rgba(0,0,0,.58), 0 0 34px rgba(239,35,55,.29), inset 0 1px 0 rgba(255,255,255,.09); } } }
.vexra-profile-root .vexra-rain-layer { position: fixed; inset: 0; z-index: 10; pointer-events: none; overflow: hidden; opacity: .42; background-image: repeating-linear-gradient(105deg, transparent 0 34px, rgba(255,255,255,0) 35px, rgba(255,255,255,.25) 36px, transparent 38px 76px); background-size: 180px 260px; animation: vexra-rain-fall .72s linear infinite; mask-image: linear-gradient(to bottom, transparent, black 12%, black 88%, transparent); }
@keyframes vexra-rain-fall { from { background-position: 0 -260px; } to { background-position: -40px 0; } }
.vexra-profile-root .vexra-badge-showcase { display:flex; flex-wrap:wrap; align-items:center; gap:7px; padding:9px 11px; border:1px solid rgba(239,35,55,.24); border-radius:18px; background:linear-gradient(110deg,rgba(42,9,15,.55),rgba(8,8,11,.48)); box-shadow:inset 0 1px 0 rgba(255,255,255,.05); }
.vexra-profile-root .vexra-music-player { padding:13px !important; border-radius:18px !important; }
.vexra-profile-root .vexra-music-player:not(.vexra-music-premium) { padding:10px !important; }
.vexra-profile-root .vexra-music-player:not(.vexra-music-premium) .vexra-music-cover { width:40px !important; height:40px !important; }
.vexra-profile-root .vexra-music-player:not(.vexra-music-premium) .vexra-music-play { width:30px !important; height:30px !important; }
.vexra-profile-root .vexra-music-player .vexra-music-cover { width:52px !important; height:52px !important; border-radius:12px !important; }
.vexra-profile-root .vexra-music-player .vexra-music-play { width:34px !important; height:34px !important; border-radius:999px !important; box-shadow:0 0 18px rgba(239,35,55,.28); }
@media (prefers-reduced-motion: reduce) { .vexra-profile-root .vexra-rain-layer { animation:none; } }
`;

const GUNSLOL_PROFILE_CSS = `.vexra-profile-root .vexra-profile-viewport { min-height:100svh!important; align-items:center!important; justify-content:center!important; padding:24px 16px!important; }
.vexra-profile-root .vexra-profile-card { width:min(100%,820px)!important; max-width:820px!important; min-height:280px; border:1px solid rgba(255,255,255,.2)!important; border-radius:15px!important; clip-path:inset(0 round 15px)!important; background:rgba(5,14,34,.68)!important; padding:0!important; box-shadow:0 24px 80px rgba(0,0,0,.48),inset 0 1px 0 rgba(255,255,255,.08)!important; backdrop-filter:blur(12px)!important; -webkit-backdrop-filter:blur(12px)!important; }
.vexra-profile-root .vexra-profile-card > div { padding:20px!important; gap:15px!important; }
.vexra-profile-root .vexra-card-identity { display:flex!important; flex-direction:row!important; align-items:flex-start!important; justify-content:flex-start!important; gap:15px!important; text-align:left!important; }
.vexra-profile-root .vexra-card-avatar { width:112px!important; height:112px!important; min-width:112px!important; border-radius:50%!important; border:1px solid rgba(255,255,255,.28)!important; box-shadow:0 0 0 2px rgba(255,255,255,.08),0 0 24px rgba(96,165,250,.16)!important; }
.vexra-profile-root .vexra-card-details { min-width:0!important; width:auto!important; flex:1 1 auto!important; text-align:left!important; }
.vexra-profile-root .vexra-card-details > div:first-child { width:100%!important; }
.vexra-profile-root .vexra-card-details > div:first-child > div:first-child { justify-content:flex-start!important; width:100%!important; }
.vexra-profile-root .vexra-card-details h1 { color:#fff!important; font-size:clamp(23px,3vw,32px)!important; font-weight:700!important; letter-spacing:.08em!important; text-shadow:0 0 12px rgba(255,255,255,.28)!important; }
.vexra-profile-root .vexra-card-details > div:first-child > div:nth-child(2) { justify-content:flex-start!important; }
.vexra-profile-root .vexra-badge-showcase { width:fit-content!important; max-width:100%; margin:8px 0 0!important; padding:5px 8px!important; gap:6px!important; border:1px solid rgba(255,255,255,.17)!important; border-radius:12px!important; background:rgba(0,0,0,.42)!important; box-shadow:inset 0 0 10px rgba(255,255,255,.08)!important; }
.vexra-profile-root .vexra-card-details > p { max-width:none!important; margin:8px 0 0!important; text-align:left!important; font-size:14px!important; line-height:1.55!important; color:rgba(255,255,255,.82)!important; }
.vexra-profile-root .vexra-card-socials { justify-content:center!important; gap:12px!important; padding-top:16px!important; border-top:1px solid rgba(255,255,255,.18)!important; }
.vexra-profile-root .vexra-card-socials a { width:40px!important; height:40px!important; border-radius:50%!important; background:rgba(255,255,255,.08)!important; border-color:rgba(255,255,255,.2)!important; box-shadow:0 0 12px rgba(255,255,255,.08); transition:transform .3s ease,box-shadow .3s ease,background .3s ease!important; }
.vexra-profile-root .vexra-card-socials a:hover { transform:scale(1.12) rotateY(12deg); background:rgba(255,255,255,.15)!important; box-shadow:0 0 18px rgba(255,255,255,.16); }
.vexra-profile-root .vexra-music-player { border-radius:16px!important; background:rgba(0,0,0,.38)!important; }
@media(max-width:640px) {
 .vexra-profile-root .vexra-profile-viewport { padding:18px 12px!important; }
 .vexra-profile-root .vexra-profile-card { width:100%!important; max-width:100%!important; min-height:0!important; }
 .vexra-profile-root .vexra-profile-card > div { padding:16px!important; gap:14px!important; }
 .vexra-profile-root .vexra-card-identity { flex-direction:row!important; align-items:flex-start!important; justify-content:flex-start!important; gap:12px!important; text-align:left!important; }
 .vexra-profile-root .vexra-card-avatar { width:82px!important; height:82px!important; min-width:82px!important; }
 .vexra-profile-root .vexra-card-details { width:auto!important; flex:1 1 0!important; text-align:left!important; }
 .vexra-profile-root .vexra-card-details > div:first-child > div:first-child { justify-content:flex-start!important; }
 .vexra-profile-root .vexra-card-details h1 { font-size:clamp(20px,6vw,27px)!important; }
 .vexra-profile-root .vexra-card-details > div:first-child > div:nth-child(2) { justify-content:flex-start!important; }
 .vexra-profile-root .vexra-badge-showcase { margin:7px 0 0!important; justify-content:flex-start!important; gap:3px!important; padding:4px 6px!important; }
 .vexra-profile-root .vexra-card-details > p { text-align:left!important; font-size:13px!important; }
 .vexra-profile-root .vexra-card-socials { justify-content:center!important; }
}
@media(prefers-reduced-motion:reduce) { .vexra-profile-root .vexra-card-socials a { transition:none!important; } }`;

const GUNSLOL_PROFILE_FINISH_CSS = `.vexra-profile-root .vexra-card-socials { width:100%!important; margin:0!important; padding:14px 0 2px!important; border-top:1px solid rgba(255,255,255,.16)!important; gap:10px!important; }
.vexra-profile-root .vexra-card-socials a { width:36px!important; height:36px!important; min-width:36px!important; }
.vexra-profile-root .vexra-music-player { padding:9px 11px!important; border-radius:14px!important; }
.vexra-profile-root .vexra-music-player > div:first-child { gap:10px!important; }
.vexra-profile-root .vexra-music-player .vexra-music-cover { width:44px!important; height:44px!important; min-width:44px!important; border-radius:10px!important; }
.vexra-profile-root .vexra-music-player .vexra-music-play { width:32px!important; height:32px!important; min-width:32px!important; }
.vexra-profile-root .vexra-music-player .vexra-slider { height:4px!important; }
@media(max-width:640px) {
 .vexra-profile-root .vexra-profile-card > div { padding:14px!important; gap:11px!important; }
 .vexra-profile-root .vexra-card-identity { gap:10px!important; }
 .vexra-profile-root .vexra-card-avatar { width:76px!important; height:76px!important; min-width:76px!important; }
 .vexra-profile-root .vexra-card-details { gap:5px!important; }
 .vexra-profile-root .vexra-card-details h1 { font-size:clamp(19px,5.5vw,25px)!important; }
 .vexra-profile-root .vexra-badge-showcase { margin-top:5px!important; padding:3px 6px!important; }
 .vexra-profile-root .vexra-card-socials { padding-top:11px!important; gap:9px!important; }
 .vexra-profile-root .vexra-card-socials a { width:34px!important; height:34px!important; min-width:34px!important; }
 .vexra-profile-root .vexra-music-player { padding:8px 9px!important; }
 .vexra-profile-root .vexra-music-player .vexra-music-cover { width:40px!important; height:40px!important; min-width:40px!important; }
}
`;
const GUNSLOL_TRANSPARENT_CSS = `.vexra-profile-root .vexra-profile-card {
  background:rgba(255,255,255,.035)!important;
  background-image:none!important;
  border:1px solid rgba(255,255,255,.22)!important;
  box-shadow:0 18px 55px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.10)!important;
  backdrop-filter:blur(18px) saturate(135%)!important;
  -webkit-backdrop-filter:blur(18px) saturate(135%)!important;
}
.vexra-profile-root .vexra-profile-card > div { background:transparent!important; }
.vexra-profile-root .vexra-card-avatar { background:transparent!important; }
.vexra-profile-root .vexra-badge-showcase,
.vexra-profile-root .vexra-badge-showcase button { background:transparent!important; box-shadow:none!important; }
.vexra-profile-root .vexra-card-socials { background:transparent!important; border-top-color:rgba(255,255,255,.14)!important; }
.vexra-profile-root .vexra-card-socials a { background:transparent!important; border-color:rgba(255,255,255,.22)!important; box-shadow:none!important; backdrop-filter:blur(8px)!important; -webkit-backdrop-filter:blur(8px)!important; }
.vexra-profile-root .vexra-card-socials a:hover { background:rgba(255,255,255,.10)!important; }
.vexra-profile-root .vexra-music-player { background:rgba(255,255,255,.035)!important; border-color:rgba(255,255,255,.16)!important; box-shadow:none!important; backdrop-filter:blur(14px)!important; -webkit-backdrop-filter:blur(14px)!important; }
.vexra-profile-root .vexra-music-cover { background:rgba(255,255,255,.035)!important; border-color:rgba(255,255,255,.16)!important; }
.vexra-profile-root .vexra-music-play { background:transparent!important; border:1px solid rgba(255,255,255,.25)!important; }
.vexra-profile-root .vexra-music-player button:hover { background:rgba(255,255,255,.10)!important; }
.vexra-profile-root .vexra-profile-card .rounded-full.border.border-white\\/15.bg-black\\/45,
.vexra-profile-root .vexra-profile-card span.rounded-full { background:rgba(255,255,255,.035)!important; }
.vexra-profile-root .vexra-profile-card a.group { background:rgba(255,255,255,.035)!important; border-color:rgba(255,255,255,.16)!important; }
`;
const LOOK_MUSIC_PROFILE_CSS = `.vexra-profile-root .vexra-music-player { padding:13px !important; border-radius:18px !important; }
.vexra-profile-root .vexra-music-player .vexra-music-cover { width:52px !important; height:52px !important; border-radius:12px !important; }
.vexra-profile-root .vexra-music-player .vexra-music-play { width:34px !important; height:34px !important; border-radius:999px !important; }`;

const WINTER_WONDERLAND_PROFILE_CSS = `.vexra-profile-root { background: radial-gradient(ellipse at 18% 12%, rgba(114,204,244,.24), transparent 38%), radial-gradient(ellipse at 82% 78%, rgba(181,226,255,.16), transparent 42%), linear-gradient(145deg,#071522 0%,#102d43 48%,#07121e 100%) !important; }
.vexra-profile-root::after { content: ""; position: absolute; inset: 0; z-index: 15; pointer-events: none; opacity: .46; background-image: radial-gradient(2px 2px at 12% 18%,rgba(255,255,255,.95) 50%,transparent 100%), radial-gradient(3px 3px at 34% 72%,rgba(211,241,255,.85) 50%,transparent 100%), radial-gradient(2px 2px at 68% 28%,rgba(255,255,255,.9) 50%,transparent 100%), radial-gradient(2px 2px at 88% 62%,rgba(211,241,255,.8) 50%,transparent 100%), radial-gradient(1.5px 1.5px at 52% 46%,rgba(255,255,255,.8) 50%,transparent 100%); background-size: 260px 260px; }
.vexra-profile-root .relative.z-20 > div > div { border-color: rgba(180,229,255,.38) !important; background: linear-gradient(145deg,rgba(12,35,52,.88),rgba(7,23,36,.90)) !important; box-shadow: 0 24px 70px rgba(0,0,0,.48),0 0 38px rgba(104,194,238,.16),inset 0 1px 0 rgba(255,255,255,.12) !important; }
.vexra-profile-root h1 { text-shadow: 0 0 24px rgba(125,211,252,.38); }
.vexra-profile-root a.rounded-full { border-color: rgba(190,231,255,.4) !important; background: rgba(128,198,232,.13) !important; }`;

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
    const audio = audioRef.current;
    if (!audio) return;

    // iOS Safari does not reliably support programmatic volume changes.
    // The native muted property is supported and makes the mute button work.
    audio.muted = isMuted;
    try {
      audio.volume = volume;
    } catch {
      // Volume is controlled by the device on some mobile browsers.
    }
  }, [volume, isMuted]);

  const safeBgUrl = isSafeDisplayUrl(profile.backgroundUrl) ? resolveMediaUrl(profile.backgroundUrl) : '';
  const safeAvatarUrl = isSafeDisplayUrl(profile.avatarUrl) ? resolveMediaUrl(profile.avatarUrl) : '';
  const safeAvatarDecorationUrl = profile.avatarDecorationUrl && isSafeDisplayUrl(profile.avatarDecorationUrl) ? resolveMediaUrl(profile.avatarDecorationUrl) : '';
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
  const cardLayoutMatch = (profile.customCss || '').match(/\/\* VEXRA_CARD_LAYOUT_(POSTER|SPLIT|CENTERED|ADDRESS|MINIMAL|NEON|GLASS|WIDE|FOCUS|LUXURY|AURORA|SUNSET|MIDNIGHT|CARBON|HOLOGRAPHIC|RUBY) \*\//);
  const cardLayout = (cardLayoutMatch?.[1]?.toLowerCase() || 'poster') as 'poster' | 'split' | 'centered' | 'address' | 'minimal' | 'neon' | 'glass' | 'wide' | 'focus' | 'luxury' | 'aurora' | 'sunset' | 'midnight' | 'carbon' | 'holographic' | 'ruby';
  const isCentered = profile.layoutAlign === 'center' || cardLayout === 'centered' || cardLayout === 'focus';
  const showIntroWarning = !isPreview && Boolean(profile.customCss?.includes('/* VEXRA_INTRO_WARNING */'));
  const showWinterTheme = Boolean(profile.customCss?.includes('/* VEXRA_WINTER_WONDERLAND */'));
  const profileThemeMatch = (profile.customCss || '').match(/\/\* VEXRA_PROFILE_THEME_(AURORA|SUNSET|MIDNIGHT|CARBON|HOLOGRAPHIC|RUBY) \*\//);
  const profileThemeStyle = profileThemeMatch ? PROFILE_THEME_STYLES[profileThemeMatch[1]] : '';
  const lookRain = !profile.customCss?.includes('/* VEXRA_LOOK_RAIN_OFF */');
  const lookBadges = !profile.customCss?.includes('/* VEXRA_LOOK_BADGES_OFF */');
  const lookMusic = !profile.customCss?.includes('/* VEXRA_LOOK_MUSIC_OFF */');
  const useCrimsonGlass = profile.customCss?.includes('/* VEXRA_LOOK_CRIMSON */') && !profileThemeMatch && !showWinterTheme;
  const safeCustomCss = (profile.customCss || '').replace(/\/\* VEXRA_(?:WINTER_WONDERLAND|INTRO_WARNING|PROFILE_THEME_(?:AURORA|SUNSET|MIDNIGHT|CARBON|HOLOGRAPHIC|RUBY)|CARD_LAYOUT_(?:POSTER|SPLIT|CENTERED|ADDRESS|MINIMAL|NEON|GLASS|WIDE|FOCUS|LUXURY|AURORA|SUNSET|MIDNIGHT|CARBON|HOLOGRAPHIC|RUBY)) \*\//g, '').trim();

  const initials = (profile.displayName || profile.username || 'V')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      ref={containerRef}
      className={`vexra-profile-root relative w-full overflow-visible bg-transparent text-[#F8FAFC] ${
        isPreview ? 'min-h-[640px] h-full' : 'min-h-0'
      } ${profile.cursorPreset !== 'default' ? 'cursor-none' : ''}`}
      style={{ fontFamily: `'${profile.fontFamily || 'Outfit'}', 'Plus Jakarta Sans', sans-serif` }}
    >
      {safeCustomCss && <style>{safeCustomCss}</style>}
      {showWinterTheme && <style>{WINTER_WONDERLAND_PROFILE_CSS}</style>}
      {profileThemeStyle && <style>{profileThemeStyle}</style>}
      {useCrimsonGlass && <style>{CRIMSON_GLASS_PROFILE_CSS}</style>}
      {lookMusic && <style>{LOOK_MUSIC_PROFILE_CSS}</style>}
      {lookRain && !isPreview && <div className="vexra-rain-layer" aria-hidden="true" />}
      <style>{".vexra-profile-root, .vexra-profile-root * { box-sizing: border-box; }\n.vexra-profile-root { width: 100%; min-width: 0; overflow-x: clip; }\n.vexra-profile-viewport { width: 100%; min-width: 0; }\n.vexra-profile-card { min-width: 0; }\n.vexra-profile-card img, .vexra-profile-card video { max-width: 100%; }\n.vexra-profile-card a, .vexra-profile-card p { overflow-wrap: anywhere; }\n@media (min-width: 1024px) { .vexra-profile-card { width: min(100%, 760px); } .vexra-profile-card[data-card-layout=wide] { width: min(100%, 1040px); } }\n@media (max-width: 640px) {\n  .vexra-profile-viewport { align-items: flex-start; }\n  .vexra-profile-card { width: 100%; }\n  .vexra-profile-card .vexra-card-identity { flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; }\n  .vexra-profile-card .vexra-card-details { width: 100%; flex: none; text-align: center; }\n  .vexra-profile-card .vexra-card-details > div:first-child { width: 100%; }\n  .vexra-profile-card .vexra-card-details h1 { overflow-wrap: anywhere; }\n  .vexra-profile-card .vexra-card-details > div:first-child > div:first-child { justify-content: center; width: 100%; }\n  .vexra-profile-card .vexra-card-details > div:first-child > div:first-child h1 { min-width: 0; font-size: clamp(18px, 5vw, 23px); }\n  .vexra-profile-card .vexra-badge-showcase { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 3px; margin: 7px auto 0; padding: 4px 7px; border: 1px solid rgba(244,213,141,.42); border-radius: 999px; background: rgba(8,10,16,.48); box-shadow: inset 0 1px 0 rgba(255,255,255,.05); }\n  .vexra-profile-card .vexra-badge-showcase button { width: 24px; height: 24px; min-width: 24px; justify-content: center; gap: 0; padding: 3px; border-radius: 999px; }\n  .vexra-profile-card .vexra-badge-showcase button svg { width: 16px; height: 16px; }\n  .vexra-profile-card .vexra-badge-showcase button span { display: none; }\n}"}</style>\n
      <style>{GUNSLOL_PROFILE_CSS}</style>
      <style>{GUNSLOL_PROFILE_FINISH_CSS}</style>
      <style>{GUNSLOL_TRANSPARENT_CSS}</style>

      <style>{`
/* Card-layout overrides run after the legacy shared profile skin so every
   selectable layout keeps its own geometry and visual treatment. */
.vexra-profile-root .vexra-profile-card { clip-path: none !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="split"] { width: min(100%, 820px) !important; min-height: 300px !important; background: linear-gradient(135deg, rgba(10,18,30,.94), rgba(17,31,49,.88)) !important; border: 1px solid rgba(148,163,184,.28) !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="split"] .vexra-card-identity { flex-direction: row !important; align-items: stretch !important; gap: 20px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="split"] .vexra-card-avatar { width: 148px !important; min-width: 148px !important; height: 100% !important; min-height: 148px !important; border-radius: 18px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="split"] .vexra-card-details { flex: 1 1 0 !important; width: auto !important; text-align: left !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="centered"] .vexra-card-identity,
.vexra-profile-root .vexra-profile-card[data-card-layout="focus"] .vexra-card-identity { flex-direction: column !important; align-items: center !important; text-align: center !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="centered"] .vexra-card-details,
.vexra-profile-root .vexra-profile-card[data-card-layout="focus"] .vexra-card-details { width: 100% !important; flex: none !important; text-align: center !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="centered"] .vexra-card-avatar { width: 88px !important; height: 88px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="focus"] .vexra-card-avatar { width: 144px !important; height: 144px !important; border-radius: 50% !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="address"] { max-width: 640px !important; background: linear-gradient(145deg, rgba(9,24,39,.96), rgba(8,12,20,.96)) !important; border: 1px solid rgba(56,189,248,.32) !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="address"] .vexra-card-avatar { width: 48px !important; height: 48px !important; border-radius: 12px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="minimal"] { max-width: 620px !important; min-height: 0 !important; background: rgba(15,18,24,.94) !important; border: 1px solid rgba(255,255,255,.12) !important; box-shadow: 0 12px 36px rgba(0,0,0,.32) !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="minimal"] > div { gap: 12px !important; padding: 18px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="minimal"] .vexra-card-avatar { width: 44px !important; height: 44px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="neon"] { background: linear-gradient(145deg, rgba(8,18,38,.98), rgba(7,10,20,.98)) !important; border: 1px solid rgba(96,165,250,.82) !important; box-shadow: 0 22px 60px rgba(0,0,0,.58), 0 0 26px rgba(59,130,246,.30), inset 0 0 24px rgba(59,130,246,.08) !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="glass"] { background: rgba(255,255,255,.09) !important; border: 1px solid rgba(255,255,255,.3) !important; box-shadow: 0 22px 60px rgba(0,0,0,.34), inset 0 1px 0 rgba(255,255,255,.18) !important; backdrop-filter: blur(24px) saturate(145%) !important; -webkit-backdrop-filter: blur(24px) saturate(145%) !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="wide"] { width: min(100%, 1040px) !important; max-width: 1040px !important; background: linear-gradient(110deg, rgba(10,18,30,.96), rgba(18,25,38,.92)) !important; border: 1px solid rgba(148,163,184,.25) !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="wide"] .vexra-card-identity { align-items: center !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="luxury"] { background: linear-gradient(145deg, rgba(29,24,17,.98), rgba(12,13,16,.98)) !important; border: 1px solid rgba(214,176,92,.68) !important; box-shadow: 0 22px 60px rgba(0,0,0,.62), 0 0 30px rgba(214,176,92,.18), inset 0 1px 0 rgba(255,235,190,.12) !important; }
@media (max-width: 640px) {
  .vexra-profile-root .vexra-profile-card[data-card-layout="split"] .vexra-card-identity { flex-direction: row !important; align-items: flex-start !important; gap: 12px !important; }
  .vexra-profile-root .vexra-profile-card[data-card-layout="split"] .vexra-card-avatar { width: 88px !important; min-width: 88px !important; height: 112px !important; min-height: 112px !important; }
  .vexra-profile-root .vexra-profile-card[data-card-layout="split"] .vexra-card-details { width: auto !important; flex: 1 1 0 !important; text-align: left !important; }
  .vexra-profile-root .vexra-profile-card[data-card-layout="focus"] .vexra-card-avatar { width: 112px !important; height: 112px !important; }
  .vexra-profile-root .vexra-profile-card[data-card-layout="wide"] { width: 100% !important; }
}
@media (prefers-reduced-motion: reduce) {
  .vexra-profile-root .vexra-profile-card { transition: none !important; }
}
/* Keep avatar silhouettes consistent across every profile-card layout. */
.vexra-profile-root .vexra-profile-card .vexra-card-avatar {
  aspect-ratio: 1 / 1 !important;
  height: auto !important;
  border-radius: 50% !important;
  overflow: hidden !important;
}
.vexra-profile-root .vexra-profile-card[data-card-layout="split"] .vexra-card-avatar { width: 112px !important; min-width: 112px !important; height: 112px !important; min-height: 112px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="address"] .vexra-card-avatar { width: 48px !important; min-width: 48px !important; height: 48px !important; min-height: 48px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="minimal"] .vexra-card-avatar { width: 44px !important; min-width: 44px !important; height: 44px !important; min-height: 44px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="centered"] .vexra-card-avatar { width: 88px !important; min-width: 88px !important; height: 88px !important; min-height: 88px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="focus"] .vexra-card-avatar { width: 144px !important; min-width: 144px !important; height: 144px !important; min-height: 144px !important; }
.vexra-profile-root .vexra-profile-card:not([data-card-layout="split"]):not([data-card-layout="address"]):not([data-card-layout="minimal"]):not([data-card-layout="centered"]):not([data-card-layout="focus"]) .vexra-card-avatar { width: 80px !important; min-width: 80px !important; height: 80px !important; min-height: 80px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="split"] .vexra-avatar-decoration-shell,
.vexra-profile-root .vexra-profile-card[data-card-layout="split"] .vexra-card-avatar { width: 148px !important; min-width: 148px !important; height: 148px !important; min-height: 148px !important; flex: 0 0 148px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="centered"] .vexra-avatar-decoration-shell,
.vexra-profile-root .vexra-profile-card[data-card-layout="centered"] .vexra-card-avatar { width: 88px !important; min-width: 88px !important; height: 88px !important; min-height: 88px !important; flex: 0 0 88px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="focus"] .vexra-avatar-decoration-shell,
.vexra-profile-root .vexra-profile-card[data-card-layout="focus"] .vexra-card-avatar { width: 144px !important; min-width: 144px !important; height: 144px !important; min-height: 144px !important; flex: 0 0 144px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="address"] .vexra-avatar-decoration-shell,
.vexra-profile-root .vexra-profile-card[data-card-layout="address"] .vexra-card-avatar { width: 48px !important; min-width: 48px !important; height: 48px !important; min-height: 48px !important; flex: 0 0 48px !important; }
.vexra-profile-root .vexra-profile-card[data-card-layout="minimal"] .vexra-avatar-decoration-shell,
.vexra-profile-root .vexra-profile-card[data-card-layout="minimal"] .vexra-card-avatar { width: 44px !important; min-width: 44px !important; height: 44px !important; min-height: 44px !important; flex: 0 0 44px !important; }
.vexra-profile-root .vexra-profile-card:not([data-card-layout="split"]):not([data-card-layout="centered"]):not([data-card-layout="focus"]):not([data-card-layout="address"]):not([data-card-layout="minimal"]) .vexra-avatar-decoration-shell,
.vexra-profile-root .vexra-profile-card:not([data-card-layout="split"]):not([data-card-layout="centered"]):not([data-card-layout="focus"]):not([data-card-layout="address"]):not([data-card-layout="minimal"]) .vexra-card-avatar { width: 80px !important; min-width: 80px !important; height: 80px !important; min-height: 80px !important; flex: 0 0 80px !important; }
@media (max-width: 640px) {
  .vexra-profile-root .vexra-profile-card[data-card-layout="split"] .vexra-avatar-decoration-shell,
  .vexra-profile-root .vexra-profile-card[data-card-layout="split"] .vexra-card-avatar,
  .vexra-profile-root .vexra-profile-card[data-card-layout="focus"] .vexra-avatar-decoration-shell,
  .vexra-profile-root .vexra-profile-card[data-card-layout="focus"] .vexra-card-avatar,
  .vexra-profile-root .vexra-profile-card[data-card-layout="centered"] .vexra-avatar-decoration-shell,
  .vexra-profile-root .vexra-profile-card[data-card-layout="centered"] .vexra-card-avatar { width: 72px !important; min-width: 72px !important; height: 72px !important; min-height: 72px !important; flex: 0 0 72px !important; }
  .vexra-profile-root .vexra-profile-card[data-card-layout="address"] .vexra-avatar-decoration-shell,
  .vexra-profile-root .vexra-profile-card[data-card-layout="address"] .vexra-card-avatar { width: 48px !important; min-width: 48px !important; height: 48px !important; min-height: 48px !important; flex: 0 0 48px !important; }
  .vexra-profile-root .vexra-profile-card[data-card-layout="minimal"] .vexra-avatar-decoration-shell,
  .vexra-profile-root .vexra-profile-card[data-card-layout="minimal"] .vexra-card-avatar { width: 44px !important; min-width: 44px !important; height: 44px !important; min-height: 44px !important; flex: 0 0 44px !important; }
  .vexra-profile-root .vexra-profile-card:not([data-card-layout="split"]):not([data-card-layout="centered"]):not([data-card-layout="focus"]):not([data-card-layout="address"]):not([data-card-layout="minimal"]) .vexra-avatar-decoration-shell,
  .vexra-profile-root .vexra-profile-card:not([data-card-layout="split"]):not([data-card-layout="centered"]):not([data-card-layout="focus"]):not([data-card-layout="address"]):not([data-card-layout="minimal"]) .vexra-card-avatar { width: 64px !important; min-width: 64px !important; height: 64px !important; min-height: 64px !important; flex: 0 0 64px !important; }
}
`}</style>
      {showIntroWarning && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[60] flex items-center justify-center bg-[#050505]/95"
          style={{ animation: 'vexra-intro-warning-out 2.8s ease forwards' }}
        >
          <style>{`@keyframes vexra-intro-warning-out {
            0% { opacity: 0; }
            12% { opacity: 1; }
            72% { opacity: 1; }
            100% { opacity: 0; visibility: hidden; }
          }
          @keyframes vexra-police-flash {
            0%, 100% { background: rgba(5,5,8,.94); }
            12%, 38% { background: rgba(180,12,30,.20); box-shadow: inset 42vw 0 90px rgba(239,35,55,.52); }
            25%, 51% { background: rgba(12,45,160,.20); box-shadow: inset -42vw 0 90px rgba(35,105,255,.55); }
          }
          @media (prefers-reduced-motion: reduce) { .vexra-intro-flash { animation: none !important; } }`}</style>
          <div className="vexra-intro-flash pointer-events-none absolute inset-0" style={{ animation: 'vexra-police-flash 0.72s steps(1, end) 3' }} />
          <div className="relative z-10 flex flex-col items-center">
            <div
              className="font-black leading-none tracking-[0.28em] text-rose-400"
              style={{
                fontSize: 'clamp(5rem, 18vw, 10rem)',
                textShadow: '0 0 12px rgba(248,113,113,.9), 0 0 42px rgba(239,68,68,.65)',
                animation: 'vexra-age-pulse 1.15s ease-in-out infinite alternate',
              }}
            >
              18+
            </div>
            <style>{`@keyframes vexra-age-pulse {
              from { transform: scale(.96); opacity: .78; }
              to { transform: scale(1.04); opacity: 1; }
            }`}</style>
          </div>
        </div>
      )}
      {/* Background Layer */}
      {profile.backgroundType !== 'none' && safeBgUrl && !bgFailed && (
        <div
          className={`pointer-events-none ${isPreview ? "absolute" : "fixed"} inset-0 z-0 overflow-hidden` }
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
        className={`pointer-events-none ${isPreview ? "absolute" : "fixed"} inset-0 z-0` }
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

      {/* Refined Click-to-Enter Gate */}
      {!entered && (
        <button
          type="button"
          onClick={handleEnter}
          aria-label={profile.enterText || 'Click to enter profile'}
          className="group absolute inset-0 z-30 flex min-h-[100svh] w-full flex-col items-center justify-center overflow-hidden bg-[#050608] px-6 text-center transition-all duration-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60"
        >
          <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_48%,rgba(255,255,255,.055),transparent_38%),linear-gradient(180deg,#070b12_0%,#050608_38%,#08090d_100%)]" />
          <span className="pointer-events-none absolute inset-0 opacity-50 [background-image:radial-gradient(1px_1px_at_11%_16%,rgba(255,255,255,.8)_50%,transparent_100%),radial-gradient(1px_1px_at_29%_72%,rgba(255,255,255,.55)_50%,transparent_100%),radial-gradient(1.5px_1.5px_at_47%_29%,rgba(255,255,255,.7)_50%,transparent_100%),radial-gradient(1px_1px_at_61%_83%,rgba(255,255,255,.55)_50%,transparent_100%),radial-gradient(1.5px_1.5px_at_82%_18%,rgba(255,255,255,.65)_50%,transparent_100%),radial-gradient(1px_1px_at_91%_62%,rgba(255,255,255,.5)_50%,transparent_100%)]" />
          <span className="pointer-events-none absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/[0.035] blur-[90px] transition-all duration-700 group-hover:bg-white/[0.075] sm:h-80 sm:w-80" />
          <span className="relative mb-8 flex items-center gap-3 text-[9px] font-medium uppercase tracking-[.42em] text-white/35 transition-colors duration-500 group-hover:text-white/60">
            <span className="h-px w-7 bg-white/20" />
            V E X R A
            <span className="h-px w-7 bg-white/20" />
          </span>
          <span className="relative font-serif text-[26px] font-normal tracking-[.015em] text-white/95 transition-all duration-500 group-hover:translate-y-[-3px] group-hover:text-white sm:text-3xl">
            {profile.enterText || 'Click to enter'}
          </span>
          <span className="relative mt-4 text-[11px] font-light tracking-[.16em] text-white/40 transition-colors duration-500 group-hover:text-white/65">
            vexra.wtf/{profile.username}
          </span>
          <span className="relative mt-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/55 transition-all duration-500 group-hover:translate-y-1 group-hover:border-white/35 group-hover:text-white">
            <span className="text-lg leading-none">↓</span>
          </span>
          <span className="relative mt-4 text-[8px] font-medium uppercase tracking-[.3em] text-white/25 transition-colors duration-500 group-hover:text-white/45">
            Enter experience
          </span>
        </button>
      )}

      {/* Main Centered Profile Viewport */}
      <div
        className={`vexra-profile-viewport relative z-20 mx-auto flex w-full items-center justify-center ${
          mobileFrame ? 'px-3 py-4' : 'px-3 py-5 sm:px-6 sm:py-7 lg:px-10 lg:py-8'
        }`}
        style={{ minHeight: 'auto' }}
      >
        <div
          data-card-layout={cardLayout}
          className={`vexra-profile-card w-full min-w-0 transition-all duration-300 ${
            mobileFrame ? 'max-w-[340px]' : cardLayout === 'wide' ? 'max-w-[1040px]' : 'max-w-[760px]'
          }`}
          style={{
            transform: 'none',
            backgroundColor: `rgba(12, 14, 19, ${cardBgAlpha})`,
            backdropFilter: `blur(${profile.cardBlur}px)`,
            WebkitBackdropFilter: `blur(${profile.cardBlur}px)`,
            borderRadius: `${Math.max(profile.cardRadius || 0, 36)}px`,
            overflow: 'hidden',
            clipPath: `inset(0 round ${Math.max(profile.cardRadius || 0, 36)}px)`,
            ...(cardLayout === 'neon' ? { border: '1px solid rgba(59,130,246,.62)', boxShadow: '0 24px 60px rgba(0,0,0,.65), 0 0 24px rgba(37,99,235,.28), 0 0 42px rgba(220,38,38,.16)' } : {}),
            ...(cardLayout === 'glass' ? { backgroundColor: 'rgba(255,255,255,.075)', border: '1px solid rgba(255,255,255,.2)', boxShadow: '0 24px 60px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.12)' } : {}),
            ...(cardLayout === 'luxury' ? { border: '1px solid rgba(214,176,92,.42)', boxShadow: '0 24px 60px rgba(0,0,0,.65), 0 0 28px rgba(214,176,92,.10)' } : {}),
            backgroundImage: cardLayout === 'aurora'
              ? 'linear-gradient(135deg, rgba(13,148,136,.30), rgba(8,145,178,.22) 48%, rgba(124,58,237,.30))'
              : cardLayout === 'sunset'
                ? 'linear-gradient(135deg, rgba(244,63,94,.34), rgba(249,115,22,.24) 52%, rgba(251,191,36,.22))'
                : cardLayout === 'holographic'
                  ? 'linear-gradient(135deg, rgba(217,70,239,.28), rgba(34,211,238,.22), rgba(250,204,21,.20))'
                  : cardLayout === 'ruby'
                    ? 'linear-gradient(145deg, rgba(127,29,29,.48), rgba(190,24,93,.22), rgba(8,8,8,.92))'
                    : cardLayout === 'midnight'
                      ? 'linear-gradient(145deg, rgba(15,35,65,.96), rgba(8,13,25,.98))'
                      : cardLayout === 'carbon'
                        ? 'linear-gradient(145deg, rgba(39,44,52,.98), rgba(10,12,16,.98))'
                        : undefined,
            border: cardLayout === 'aurora' ? '1px solid rgba(94,234,212,.42)'
              : cardLayout === 'sunset' ? '1px solid rgba(251,113,133,.48)'
              : cardLayout === 'midnight' ? '1px solid rgba(96,165,250,.34)'
              : cardLayout === 'carbon' ? '1px solid rgba(203,213,225,.24)'
              : cardLayout === 'holographic' ? '1px solid rgba(232,121,249,.52)'
              : cardLayout === 'ruby' ? '1px solid rgba(248,113,113,.48)'
              : profile.cardBorderGlow ? `1px solid ${accent}44` : '1px solid rgba(255, 255, 255, 0.08)',
            boxShadow: cardLayout === 'aurora' ? '0 24px 65px rgba(0,0,0,.62), 0 0 38px rgba(45,212,191,.13)'
              : cardLayout === 'sunset' ? '0 24px 65px rgba(0,0,0,.62), 0 0 38px rgba(251,113,133,.16)'
              : cardLayout === 'midnight' ? '0 24px 65px rgba(0,0,0,.65), 0 0 30px rgba(59,130,246,.12)'
              : cardLayout === 'carbon' ? '0 24px 65px rgba(0,0,0,.7), inset 0 1px 0 rgba(255,255,255,.06)'
              : cardLayout === 'holographic' ? '0 24px 65px rgba(0,0,0,.62), 0 0 42px rgba(217,70,239,.17)'
              : cardLayout === 'ruby' ? '0 24px 65px rgba(0,0,0,.65), 0 0 38px rgba(239,68,68,.17)'
              : profile.cardBorderGlow ? `0 24px 60px rgba(0, 0, 0, 0.65), 0 0 36px ${accent}18` : '0 24px 60px rgba(0, 0, 0, 0.65)',
          }}
        >
          <div className={`${mobileFrame ? 'p-4' : 'p-4 sm:p-6 lg:p-8'} flex min-w-0 flex-col gap-3.5 sm:gap-4 lg:gap-5`}>
            {/* Header / Identity */}
            <div
              className={`vexra-card-identity flex ${cardLayout === 'centered' || cardLayout === 'focus' ? 'flex-col items-center text-center' : 'flex-row items-start'} gap-4 ${
                isCentered ? 'sm:justify-center text-center' : 'sm:justify-start text-left'
              }`}
            >
              <div className={`vexra-avatar-decoration-shell relative z-0 shrink-0 overflow-visible ${cardLayout === 'split' ? 'h-36 w-28 sm:h-44 sm:w-40' : cardLayout === 'address' ? 'h-12 w-12' : cardLayout === 'minimal' ? 'h-11 w-11' : cardLayout === 'focus' ? 'h-28 w-28 sm:h-32 sm:w-32' : 'h-16 w-16 sm:h-20 sm:w-20'}`}>
                <div
                  className={`vexra-card-avatar relative h-full w-full overflow-hidden border-2 bg-[#12151C] ${cardLayout === 'split' ? 'rounded-2xl' : cardLayout === 'address' ? 'rounded-xl' : 'rounded-full'}`}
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
                {safeAvatarDecorationUrl && <img src={safeAvatarDecorationUrl} alt="" aria-hidden="true" referrerPolicy="no-referrer" className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-[106%] w-[106%] -translate-x-1/2 -translate-y-1/2 object-contain object-center drop-shadow-[0_3px_5px_rgba(0,0,0,0.42)]" />}
              </div>

              <div className={`vexra-card-details min-w-0 ${cardLayout === 'centered' ? 'w-full flex-none space-y-2' : 'flex-1 space-y-2'}`}>
              <div className="min-w-0 max-w-full">
                <div className={`flex min-w-0 flex-wrap items-center gap-2 ${isCentered ? 'justify-center' : 'justify-start'}`}>
                  <h1 className="max-w-full truncate text-2xl sm:text-3xl font-semibold tracking-tight" style={{ color: accent }}>
                    {profile.displayName || profile.username}
                  </h1>
                  {lookBadges && badges.length > 0 && (
                    <div className="vexra-name-badges flex max-w-full flex-wrap items-center gap-1">
                      {badges.map((badge) => {
                        const isVexraOwner = badge.id === 'owner';
                        const badgeColor = isVexraOwner ? '#F4D58D' : (/^#[0-9a-fA-F]{6}$/.test(badge.color) ? badge.color : accent);
                        const isSelected = selectedBadge?.id === badge.id;
                        return (
                          <span key={badge.id} className="relative inline-flex">
                            <button
                              type="button"
                              onClick={() => setSelectedBadge((prev) => (prev?.id === badge.id ? null : badge))}
                              title={badge.name}
                              aria-label={badge.name + ' badge'}
                              aria-pressed={isSelected}
                              className="flex items-center justify-center rounded-full p-1 transition-all hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 cursor-pointer"
                              style={{ color: badgeColor, ['--tw-ring-color' as string]: badgeColor }}
                            >
                              <BadgeIcon svgIcon={badge.svgIcon} name={badge.name} className="h-4 w-4" />
                              
                            </button>
                            {isSelected && (
                              <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/20 bg-[#17191f]/95 px-2.5 py-1 text-[10px] font-medium text-white shadow-xl backdrop-blur-md">
                                {badge.name}
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div
                  className={`mt-1 flex flex-wrap items-center gap-2 text-xs text-[#A1A7B3] ${
                    isCentered ? 'justify-center' : 'justify-start'
                  }`}
                >
                  <span className="font-mono-tabular">@{profile.username}</span>
                  {cardLayout === 'address' && <span className="font-mono-tabular text-[10px] text-white/55">vexra.wtf/{profile.username}</span>}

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

              </div>
            </div>

            {/* Social Media Links */}
            {enabledSocials.length > 0 && (
              <div className="vexra-card-socials mx-auto flex w-full flex-wrap items-center justify-center gap-2 self-center text-center">
                {enabledSocials.map((link) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={link.label || link.platform}
                    aria-label={link.label || link.platform}
                    onClick={(e) => {
                      if (isPreview) e.preventDefault();
                      onSocialClick?.(link);
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/30 text-[#E5E7EB] shadow-sm backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2"
                    style={{ ['--tw-ring-color' as string]: accent }}
                  >
                    <SocialPlatformIcon platform={link.platform} className="h-4 w-4" />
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
                      className="group flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2"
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
              <div className={`vexra-music-player ${lookMusic ? 'vexra-music-premium' : ''} rounded-xl border border-white/10 bg-black/35 px-3 py-2.5`}>
                <div className="flex items-center gap-3">
                  <div className="vexra-music-cover flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#141720]">
                    {safeCoverUrl ? (
                      <img
                        src={safeCoverUrl}
                        alt={profile.musicTitle || 'Track cover'}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Music2 className="h-4 w-4 text-[#A1A7B3]" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-white">
                      {profile.musicTitle || 'Untitled Track'}
                    </div>
                    <div className="truncate text-[10px] text-[#A1A7B3]">
                      {profile.musicArtist || 'Audio'}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        const nextMuted = !isMuted;
                        if (audioRef.current) audioRef.current.muted = nextMuted;
                        setIsMuted(nextMuted);
                      }}
                      aria-pressed={isMuted}
                      aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-[#A1A7B3] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      {isMuted || volume === 0 ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleAudio}
                      aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
                      className="vexra-music-play flex h-7 w-7 items-center justify-center rounded-md text-white transition-transform hover:scale-105 cursor-pointer"
                      style={{ backgroundColor: accent }}
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
                    </button>
                  </div>
                </div>

                <div className="mt-2 flex items-center gap-2 text-[10px] font-mono-tabular text-[#A1A7B3]">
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
            {profile.showViews && (
              <div className="flex justify-end pt-1">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3 py-1.5 text-[10px] font-mono-tabular text-[#C4C9D4] shadow-sm backdrop-blur-md">
                  <Eye className="h-3 w-3" />
                  {profile.viewsCount.toLocaleString()} views
                </span>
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
