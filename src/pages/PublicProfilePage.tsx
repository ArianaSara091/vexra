import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, MessageCircle, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useAuth } from '../lib/authContext';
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
  const { user } = useAuth();
  const [community, setCommunity] = useState<any>(null);
  const [communityLoading, setCommunityLoading] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [communityError, setCommunityError] = useState('');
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
        setCommunityLoading(true);
        api.getProfileCommunity(username)
          .then((data) => { if (active) { setCommunity(data); setCommunityError(''); } })
          .catch((error) => { if (active) setCommunityError(error instanceof Error ? error.message : 'Could not load profile interactions.'); })
          .finally(() => { if (active) setCommunityLoading(false); });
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

  const isWinterProfile = Boolean(profile.customCss?.includes('/* VEXRA_WINTER_WONDERLAND */'));

  return (
    <div
      className="relative min-h-screen"
      style={isWinterProfile ? {
        background: 'radial-gradient(ellipse at 18% 12%, rgba(114,204,244,.24), transparent 38%), radial-gradient(ellipse at 82% 78%, rgba(181,226,255,.16), transparent 42%), linear-gradient(145deg,#071522 0%,#102d43 48%,#07121e 100%)',
      } : { backgroundColor: '#080808' }}
    >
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
      {!isOwnerPreview && <section className="relative z-20 mx-auto w-full max-w-[1040px] px-3 pb-12 sm:px-6 lg:px-10">
        <div className="flex items-center justify-between gap-4 py-4 text-white">
          <button type="button" onClick={()=>document.getElementById('profile-community-comments')?.scrollIntoView({behavior:'smooth',block:'center'})} className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#101116] text-white shadow-[0_8px_28px_rgba(0,0,0,.45)] hover:bg-white/10" aria-label="Open comments">
            <MessageCircle className="h-7 w-7 fill-white"/>
          </button>
          <div className="flex items-center gap-2">
            <button type="button" disabled={communityLoading || !community || !user || !community.canInteract || user.username.toLowerCase()===username.toLowerCase()} onClick={async()=>{try{const r=await api.toggleProfileLike(username);setCommunity((c:any)=>({...c,liked:r.liked,disliked:false,likeCount:r.likeCount,dislikeCount:r.dislikeCount ?? c.dislikeCount ?? 0}));setCommunityError('');}catch(e){setCommunityError(e instanceof Error?e.message:'Unable to like profile.');}}} className={`flex min-w-[112px] items-center justify-center gap-3 rounded-full border px-5 py-4 text-lg transition disabled:cursor-not-allowed disabled:opacity-40 ${community?.liked?'border-white/20 bg-white/15 text-white':'border-white/10 bg-[#111114] text-white/55 hover:bg-white/10'}`} aria-label={community?.liked?'Unlike this profile':'Like this profile'}>
              <ThumbsUp className="h-6 w-6 fill-current"/><span className="text-base font-semibold tabular-nums">{communityLoading?'…':community?.likeCount ?? 0}</span>
            </button>
            <button type="button" disabled={communityLoading || !community || !user || !community.canInteract || user.username.toLowerCase()===username.toLowerCase()} onClick={async()=>{try{const r=await api.toggleProfileDislike(username);setCommunity((c:any)=>({...c,disliked:r.disliked,liked:false,dislikeCount:r.dislikeCount,likeCount:r.likeCount}));setCommunityError('');}catch(e){setCommunityError(e instanceof Error?e.message:'Unable to dislike profile.');}}} className={`flex min-w-[76px] items-center justify-center gap-3 rounded-full px-4 py-4 transition disabled:cursor-not-allowed disabled:opacity-40 ${community?.disliked?'bg-white/15 text-white':'text-white/45 hover:bg-white/10'}`} aria-label={community?.disliked?'Remove dislike':'Dislike this profile'}>
              <ThumbsDown className="h-6 w-6 fill-current"/><span className="text-base font-semibold tabular-nums">{communityLoading?'…':community?.dislikeCount ?? 0}</span>
            </button>
          </div>
        </div>
        <div id="profile-community-comments" className="scroll-mt-24 rounded-2xl border border-white/10 bg-[#0F1116] p-5 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Comments <span className="ml-1 text-xs font-normal text-slate-400">· {community?.comments?.length || 0}</span></h2>
            {user && user.username.toLowerCase()!==username.toLowerCase() && <button type="button" onClick={async()=>{try{if(community?.blocked)await api.unblockUser(username);else await api.blockUser(username);setCommunity((c:any)=>({...c,blocked:!c.blocked}));setCommunityError('');}catch(e){setCommunityError(e instanceof Error?e.message:'Unable to block user.');}}} className="rounded-lg border border-white/10 px-3 py-2 text-xs">{community?.blocked?'Unblock':'Block'}</button>}
          </div>
          {communityLoading ? <p className="mt-4 text-sm text-slate-400">Loading comments…</p> : community?.blockedByProfile ? <p className="mt-4 text-sm text-slate-400">This profile has restricted interactions with your account.</p> : community?.blocked ? <p className="mt-4 text-sm text-slate-400">You blocked this user.</p> : <>
            <div className="mt-4 space-y-3">{(community?.comments||[]).map((comment:any)=><div key={comment.id} className="rounded-lg border border-white/10 p-3"><div className="flex justify-between text-xs text-blue-300">@{comment.username}{user&&(user.username.toLowerCase()===username.toLowerCase()||user.username.toLowerCase()===comment.username.toLowerCase())&&<button type="button" onClick={async()=>{try{await api.deleteProfileComment(username,comment.id);setCommunity((c:any)=>({...c,comments:c.comments.filter((x:any)=>x.id!==comment.id)}));setCommunityError('');}catch(e){setCommunityError(e instanceof Error?e.message:'Unable to delete comment.');}}} className="text-rose-400">Delete</button>}</div><p className="mt-1 whitespace-pre-wrap text-sm text-slate-200">{comment.body}</p></div>)}{!community?.comments?.length&&<p className="text-sm text-slate-500">No comments yet.</p>}</div>
            {user && user.username.toLowerCase()!==username.toLowerCase() && community?.canInteract && <form className="mt-4 flex gap-2" onSubmit={async e=>{e.preventDefault();try{const r=await api.addProfileComment(username,commentText);setCommunity((c:any)=>({...c,comments:[r.comment,...(c?.comments||[])]}));setCommentText('');setCommunityError('');}catch(err){setCommunityError(err instanceof Error?err.message:'Unable to post comment.');}}}>
              <input value={commentText} onChange={e=>setCommentText(e.target.value)} maxLength={500} disabled={!user} placeholder="Write a comment…" aria-label="Write a comment" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black px-3 py-2 text-sm text-white"/>
              <button type="submit" disabled={!commentText.trim()} className="rounded-lg bg-[#168BFF] px-4 text-xs font-semibold text-white disabled:opacity-40">Post</button>
            </form>}
            {!user&&<p className="mt-2 text-xs text-slate-500"><button type="button" onClick={()=>onNavigate('/login')} className="text-blue-400 underline">Sign in</button> to like or comment.</p>}
            {user && user.username.toLowerCase()===username.toLowerCase() && <p className="mt-2 text-xs text-slate-500">You cannot like or comment on your own profile.</p>}
          </>}
          {communityError&&<p className="mt-2 text-xs text-rose-400">{communityError}</p>}
        </div>
        {!!community?.showcase?.length&&<div className="mt-4 rounded-2xl border border-white/10 bg-[#0F1116] p-5 text-white"><h2 className="font-semibold">Profile Showcase</h2><div className="mt-3 grid gap-3 sm:grid-cols-2">{community.showcase.map((item:any)=><article key={item.id} className="rounded-lg border border-white/10 p-3"><h3 className="text-sm font-semibold">{item.title}</h3><p className="mt-1 text-xs text-slate-400">{item.description}</p><p className="mt-2 text-[11px] text-slate-500">{String(item.snapshot?.fontFamily||'VEXRA')} · {String(item.snapshot?.profileEffect||'none')}</p>{user&&<button type="button" onClick={async()=>{try{await api.useShowcaseTemplate(item.id);setCommunityError('Template applied. Open your dashboard to review and save your profile.');}catch(e){setCommunityError(e instanceof Error?e.message:'Unable to apply template.');}}} className="mt-3 rounded-lg bg-[#168BFF] px-3 py-2 text-xs font-semibold text-white">Use Template</button>}</article>)}</div></div>}
      </section>}
    </div>
  );
}
