import React, { useCallback, useEffect, useState } from 'react';
import { Search, Users, UserPlus, UserCheck, UserX, ShieldBan, ShieldCheck, RefreshCw, Clock3, Circle } from 'lucide-react';
import { api } from '../../lib/api';

type Friend = { userId: string; username: string; friendsSince: string; online: boolean | number };
type RequestEntry = { id: string; userId: string; username: string; createdAt: string };
type Blocked = { userId: string; username: string; blockedAt: string };
type SearchUser = { userId: string; username: string; online: boolean | number; isFriend: boolean | number; requestSent: boolean | number; requestReceived: boolean | number };
type FriendsData = { friends: Friend[]; incoming: RequestEntry[]; outgoing: RequestEntry[]; blocked: Blocked[] };
type View = 'friends' | 'requests' | 'blocked';

const panelClass = 'rounded-2xl border border-white/[0.08] bg-[#0D1016]';
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm font-medium text-[#DCE3EF] transition hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-40';
const online = (value: boolean | number) => value === true || value === 1;

export function FriendsPanel() {
  const [data, setData] = useState<FriendsData>({ friends: [], incoming: [], outgoing: [], blocked: [] });
  const [view, setView] = useState<View>('friends');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try { setData(await api.getFriends()); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load friends.'); }
    finally { if (!silent) setLoading(false); }
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(() => refresh(true), 30000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const search = async (event: React.FormEvent) => {
    event.preventDefault();
    if (query.trim().replace(/^@/, '').length < 2) { setResults([]); setError('Enter at least 2 characters to search.'); return; }
    setSearching(true); setError(''); setNotice('');
    try { setResults((await api.searchFriendsUsers(query.trim())).users); }
    catch (e) { setError(e instanceof Error ? e.message : 'Search failed.'); }
    finally { setSearching(false); }
  };

  const action = async (key: string, task: () => Promise<unknown>, message: string) => {
    setBusy(key); setError(''); setNotice('');
    try { await task(); setNotice(message); await refresh(true); if (query.trim().length >= 2) setResults((await api.searchFriendsUsers(query.trim())).users); }
    catch (e) { setError(e instanceof Error ? e.message : 'Action failed.'); }
    finally { setBusy(''); }
  };

  const person = (username: string, userId: string, status?: boolean | number) => (
    <div className="flex min-w-0 items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-sky-400/20 bg-sky-400/10 text-sm font-semibold text-sky-200">{username.slice(0,1).toUpperCase()}</div>
      <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">@{username}</p>{status !== undefined && <p className={`mt-0.5 flex items-center gap-1.5 text-xs ${online(status) ? 'text-emerald-300' : 'text-[#8993A5]'}`}><Circle size={7} fill="currentColor"/>{online(status) ? 'Online' : 'Offline'}</p>}</div>
    </div>
  );

  const count = data.friends.length;
  return <section className="mx-auto w-full max-w-5xl space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><div className="mb-2 flex items-center gap-2 text-sky-300"><Users size={18}/><span className="text-xs font-semibold uppercase tracking-[0.18em]">Social Hub</span></div><h1 className="text-2xl font-semibold text-white">Friends</h1><p className="mt-1 text-sm text-[#929BAD]">Find people, manage friend requests and see who is online.</p></div>
      <button type="button" className={buttonClass} onClick={() => refresh()} disabled={loading}><RefreshCw size={15}/>Refresh</button>
    </div>

    <form onSubmit={search} className={`${panelClass} flex flex-col gap-2 p-3 sm:flex-row`}>
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/[0.08] bg-black/20 px-3"><Search size={17} className="shrink-0 text-[#778399]"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search by username..." maxLength={32} className="w-full bg-transparent py-3 text-sm text-white outline-none placeholder:text-[#687386]"/></div>
      <button type="submit" disabled={searching} className="rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-[#06111B] transition hover:bg-sky-400 disabled:opacity-50">{searching?'Searching…':'Search users'}</button>
    </form>

    {results.length>0&&<div className={`${panelClass} divide-y divide-white/[0.06]`}><div className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#8993A5]">Search results</div>{results.map(user=><div key={user.userId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">{person(user.username,user.userId,user.online)}<div className="flex flex-wrap gap-2">{online(user.isFriend)?<span className="self-center text-xs text-emerald-300">Already friends</span>:online(user.requestSent)?<span className="self-center text-xs text-[#9BA6B8]">Request sent</span>:online(user.requestReceived)?<span className="self-center text-xs text-sky-300">Sent you a request</span>:<button type="button" className={buttonClass} disabled={!!busy} onClick={()=>action('send-'+user.userId,()=>api.sendFriendRequest(user.userId),'Friend request sent.')}><UserPlus size={15}/>Add friend</button>}<button type="button" className={`${buttonClass} text-rose-300`} disabled={!!busy} onClick={()=>{if(window.confirm(`Block @${user.username}?`))void action('block-'+user.userId,()=>api.blockFriendUser(user.userId),'User blocked.');}}><ShieldBan size={15}/><span className="hidden sm:inline">Block</span></button></div></div>)}</div>}
    {error&&<p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-sm text-rose-300">{error}</p>}
    {notice&&<p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-sm text-emerald-300">{notice}</p>}

    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {[{id:'friends' as const,label:'Friends',value:data.friends.length,icon:Users},{id:'requests' as const,label:'Requests',value:data.incoming.length+data.outgoing.length,icon:UserPlus},{id:'blocked' as const,label:'Blocked',value:data.blocked.length,icon:ShieldBan}].map(item=><button type="button" key={item.id} onClick={()=>setView(item.id)} className={`rounded-xl border p-3 text-left transition sm:p-4 ${view===item.id?'border-sky-400/40 bg-sky-400/[0.08]':'border-white/[0.08] bg-[#0D1016] hover:bg-white/[0.04]'}`}><div className="flex items-center justify-between gap-1"><item.icon size={16} className={view===item.id?'text-sky-300':'text-[#8993A5]'}/><span className="text-lg font-semibold tabular-nums text-white">{item.value}</span></div><p className="mt-2 truncate text-xs font-medium text-[#AAB3C2] sm:text-sm">{item.label}</p></button>)}
    </div>

    <div className={`${panelClass} overflow-hidden`}>
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-4"><h2 className="font-semibold text-white">{view==='friends'?'Your Friends':view==='requests'?'Friend Requests':'Blocked Users'}</h2><span className="text-xs text-[#8993A5]">{view==='friends'?count:view==='requests'?data.incoming.length+data.outgoing.length:data.blocked.length} total</span></div>
      {loading?<div className="p-8 text-center text-sm text-[#8993A5]">Loading Social Hub…</div>:view==='friends'?data.friends.length===0?<div className="p-8 text-center"><Users className="mx-auto mb-3 text-[#667085]" size={28}/><p className="text-sm font-medium text-white">No friends yet</p><p className="mt-1 text-xs text-[#8993A5]">Search for a username above to add your first friend.</p></div>:<div className="divide-y divide-white/[0.06]">{data.friends.map(friend=><div key={friend.userId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">{person(friend.username,friend.userId,friend.online)}<div className="flex gap-2"><button type="button" className={buttonClass} disabled={!!busy} onClick={()=>{if(window.confirm(`Remove @${friend.username} from your friends?`))void action('remove-'+friend.userId,()=>api.removeFriend(friend.userId),'Friend removed.');}}><UserX size={15}/> <span className="hidden sm:inline">Remove</span></button><button type="button" className={`${buttonClass} text-rose-300`} disabled={!!busy} onClick={()=>{if(window.confirm(`Block @${friend.username}? This also removes the friendship.`))void action('block-'+friend.userId,()=>api.blockFriendUser(friend.userId),'User blocked.');}}><ShieldBan size={15}/><span className="hidden sm:inline">Block</span></button></div></div>)}</div>:view==='requests'?<div className="divide-y divide-white/[0.06]">{data.incoming.length===0&&data.outgoing.length===0?<p className="p-8 text-center text-sm text-[#8993A5]">No pending friend requests.</p>:<>{data.incoming.map(request=><div key={request.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">{person(request.username,request.userId)}<div className="flex gap-2"><button type="button" className="rounded-xl bg-sky-500 px-3 py-2 text-xs font-semibold text-[#06111B]" disabled={!!busy} onClick={()=>action('accept-'+request.id,()=>api.respondFriendRequest(request.id,'accepted'),'Friend request accepted.')}><UserCheck size={14} className="inline mr-1"/>Accept</button><button type="button" className={buttonClass} disabled={!!busy} onClick={()=>action('reject-'+request.id,()=>api.respondFriendRequest(request.id,'rejected'),'Friend request rejected.')}><UserX size={14}/>Reject</button></div></div>)}{data.outgoing.map(request=><div key={request.id} className="flex items-center justify-between gap-3 px-4 py-3">{person(request.username,request.userId)}<span className="flex items-center gap-1.5 text-xs text-[#8993A5]"><Clock3 size={14}/>Pending</span></div>)}</>}</div>:data.blocked.length===0?<p className="p-8 text-center text-sm text-[#8993A5]">You haven't blocked anyone.</p>:<div className="divide-y divide-white/[0.06]">{data.blocked.map(user=><div key={user.userId} className="flex items-center justify-between gap-3 px-4 py-3">{person(user.username,user.userId)}<button type="button" className={buttonClass} disabled={!!busy} onClick={()=>action('unblock-'+user.userId,()=>api.unblockFriendUser(user.userId),'User unblocked.')}><ShieldCheck size={15}/>Unblock</button></div>)}</div>}
    </div>
    <p className="text-center text-[11px] text-[#667085]">Online presence updates automatically about every 30 seconds.</p>
  </section>;
}
