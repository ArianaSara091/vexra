import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { api } from '../lib/api';
import { AwardedBadge, CustomButton, ProfileData, SocialLink } from '../types';
import { ProfileRenderer } from '../components/ProfileRenderer';

interface Props {
  username: string;
  onNavigate: (path: string) => void;
}

export function PublicProfilePage({ username, onNavigate }: Props) {
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [isOwnerPreview, setIsOwnerPreview] = useState(false);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [customButtons, setCustomButtons] = useState<CustomButton[]>([]);
  const [badges, setBadges] = useState<AwardedBadge[]>([]);
  const viewRecordedRef = useRef<string>('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);

    api
      .getPublicProfile(username)
      .then((res) => {
        if (!active) return;
        setProfile(res.profile);
        setSocialLinks(res.socialLinks);
        setCustomButtons(res.customButtons);
        setBadges(res.badges || []);
        setIsOwnerPreview(res.isOwnerPreview);

        if (!res.isOwnerPreview && viewRecordedRef.current !== username.toLowerCase()) {
          viewRecordedRef.current = username.toLowerCase();
          api
            .recordView(username, document.referrer || '')
            .then((v) => {
              if (active && v.counted) {
                setProfile((p) => (p ? { ...p, viewsCount: v.viewsCount } : p));
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [username]);

  const handleSocialClick = (link: SocialLink) => {
    api.recordClick(username, 'social', link.id).catch(() => {});
  };

  const handleButtonClick = (btn: CustomButton) => {
    api.recordClick(username, 'button', btn.id).catch(() => {});
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080808] text-sm text-[#9EA6B5]">
        Loading vexra.wtf/{username}...
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#080808] px-6 text-center text-[#F8FAFC]">
        <div className="max-w-md rounded-2xl border border-white/[0.08] bg-[#0F1116] p-8">
          <div className="font-mono-tabular text-xs text-[#168BFF]">vexra.wtf/{username}</div>
          <h1 className="mt-2 font-display text-2xl font-semibold text-white">Profile not found</h1>
          <p className="mt-2 text-xs leading-relaxed text-[#A1A7B3]">
            This handle is either unclaimed or set to private.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white hover:bg-white/[0.08] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate(`/register?handle=${encodeURIComponent(username.toLowerCase())}`)}
              className="rounded-lg bg-[#168BFF] px-4 py-2 text-xs font-medium text-white hover:bg-[#2A96FF] cursor-pointer"
            >
              Claim @{username}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#080808]">
      {isOwnerPreview && (
        <div className="fixed left-4 top-4 z-50 flex items-center gap-3 rounded-lg border border-amber-500/40 bg-[#0F1116]/95 px-3.5 py-2 text-xs text-amber-300 backdrop-blur-md">
          <span>Private Draft (Owner Preview)</span>
          <button
            type="button"
            onClick={() => onNavigate('/dashboard')}
            className="font-medium text-white underline cursor-pointer"
          >
            Edit
          </button>
        </div>
      )}
      <ProfileRenderer
        profile={profile}
        socialLinks={socialLinks}
        customButtons={customButtons}
        badges={badges}
        onSocialClick={handleSocialClick}
        onButtonClick={handleButtonClick}
      />
    </div>
  );
}
