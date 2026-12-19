import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../lib/authContext';
import { AuthPages } from './AuthPages';

type CommunityServer = { id: string; name: string; description: string; role: string };
type CommunityChannel = { id: string; name: string; type: 'text'; position: number };
type ChatMessage = {
  id: string;
  content: string;
  createdAt: string;
  author: { id: string; username: string };
};
type DirectConversation = { id:string; updatedAt:string; user:{id:string;username:string}; lastMessage:string };

async function communityRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload.error === 'string' ? payload.error : 'Community request failed.');
  }
  return payload as T;
}

export function CommunityPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, loading } = useAuth();
  const [servers, setServers] = useState<CommunityServer[]>([]);
  const [channels, setChannels] = useState<CommunityChannel[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeServer, setActiveServer] = useState('');
  const [activeChannel, setActiveChannel] = useState('');
  const [draft, setDraft] = useState('');
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [notice, setNotice] = useState('');
  const [showChannels, setShowChannels] = useState(false);
  const [connection, setConnection] = useState<'checking' | 'online' | 'offline'>('checking');
  const [busy, setBusy] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [showDMs, setShowDMs] = useState(false);
  const [conversations, setConversations] = useState<DirectConversation[]>([]);
  const [activeDM, setActiveDM] = useState('');
  const [dmBusy, setDmBusy] = useState(false);

  useEffect(() => {
    const update = () => setConnection(navigator.onLine ? 'online' : 'offline');
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    const handler = (event: Event) => { event.preventDefault(); setInstallPrompt(event); };
    window.addEventListener('beforeinstallprompt', handler);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      window.removeEventListener('beforeinstallprompt', handler);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('invite');
    if (!inviteCode) return;
    let cancelled = false;
    communityRequest<{server: CommunityServer}>(`/api/community/invites/${encodeURIComponent(inviteCode)}/redeem`, { method: 'POST' })
      .then(data => {
        if (cancelled) return;
        setServers(current => current.some(item => item.id === data.server.id) ? current : [...current, data.server]);
        setActiveServer(data.server.id);
        setNotice(`You joined ${data.server.name}.`);
        params.delete('invite');
        const next = params.toString();
        window.history.replaceState({}, '', window.location.pathname + (next ? `?${next}` : '') + window.location.hash);
      })
      .catch(error => { if (!cancelled) setNotice(error instanceof Error ? error.message : 'Invite could not be used.'); });
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    communityRequest<{servers: CommunityServer[]}>('/api/community/servers')
      .then(data => {
        if (cancelled) return;
        setServers(data.servers);
        if (data.servers[0]) setActiveServer(data.servers[0].id);
      })
      .catch(error => { if (!cancelled) setNotice(error.message); });
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (!activeServer) { setChannels([]); setActiveChannel(''); setMessages([]); return; }
    let cancelled = false;
    communityRequest<{channels: CommunityChannel[]}>(`/api/community/servers/${activeServer}/channels`)
      .then(data => {
        if (cancelled) return;
        setChannels(data.channels);
        setActiveChannel(current => data.channels.some(channel => channel.id === current) ? current : (data.channels[0]?.id || ''));
      })
      .catch(error => { if (!cancelled) setNotice(error.message); });
    return () => { cancelled = true; };
  }, [activeServer]);

  useEffect(() => {
    if (!showDMs || !user) return;
    let cancelled = false;
    communityRequest<{conversations:DirectConversation[]}>('/api/community/dms')
      .then(data => { if (!cancelled) setConversations(data.conversations); })
      .catch(error => { if (!cancelled) setNotice(error.message); });
    return () => { cancelled = true; };
  }, [showDMs, user]);

  useEffect(() => {
    if (!showDMs || !activeDM) return;
    let cancelled = false;
    const load = () => communityRequest<{messages:ChatMessage[]}>(`/api/community/dms/${activeDM}/messages`)
      .then(data => { if (!cancelled) setMessages(data.messages); })
      .catch(error => { if (!cancelled) setNotice(error.message); });
    load();
    const id = window.setInterval(load, 5000);
    return () => { cancelled = true; window.clearInterval(id); };
  }, [showDMs, activeDM]);

  useEffect(() => {
    if (showDMs) return;
    if (!activeChannel) { setMessages([]); return; }
    let cancelled = false;
    const loadMessages = () => {
      communityRequest<{messages: ChatMessage[]}>(`/api/community/channels/${activeChannel}/messages`)
        .then(data => { if (!cancelled) setMessages(data.messages); })
        .catch(error => { if (!cancelled) setNotice(error.message); });
    };
    loadMessages();
    // Lightweight polling keeps multiple signed-in clients in sync until realtime transport is added.
    const pollId = window.setInterval(loadMessages, 5000);
    return () => { cancelled = true; window.clearInterval(pollId); };
  }, [activeChannel, showDMs]);

  const server = servers.find(item => item.id === activeServer);
  const channel = channels.find(item => item.id === activeChannel);
  const title = useMemo(() => channel?.name || 'select-a-channel', [channel]);

  const createServer = async () => {
    const name = window.prompt('Name your VEXRA server');
    if (!name?.trim()) return;
    setBusy(true);
    try {
      const data = await communityRequest<{server: CommunityServer; channels: CommunityChannel[]}>('/api/community/servers', {
        method: 'POST', body: JSON.stringify({ name: name.trim() }),
      });
      setServers(current => [...current, data.server]);
      setActiveServer(data.server.id);
      setChannels(data.channels);
      setActiveChannel(data.channels[0]?.id || '');
      setNotice('Your server is ready.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not create server.');
    } finally { setBusy(false); }
  };

  const createInvite = async () => {
    if (!activeServer || inviteBusy) return;
    setInviteBusy(true);
    try {
      const data = await communityRequest<{invite:{code:string;expiresAt:string}}> (`/api/community/servers/${activeServer}/invites`, { method: 'POST' });
      const link = `${window.location.origin}/app?invite=${encodeURIComponent(data.invite.code)}`;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
        setNotice('Invite link copied. It expires in 7 days and allows up to 100 joins.');
      } else {
        window.prompt('Copy this VEXRA invite link:', link);
        setNotice('Invite link created. It expires in 7 days.');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not create invite.');
    } finally { setInviteBusy(false); }
  };

  const startDM = async () => {
    const username = window.prompt('Enter the VEXRA username');
    if (!username?.trim() || dmBusy) return;
    setDmBusy(true);
    try {
      const data = await communityRequest<{conversation:DirectConversation}>('/api/community/dms', {
        method:'POST', body:JSON.stringify({username:username.trim()}),
      });
      setConversations(current => [data.conversation, ...current.filter(item => item.id !== data.conversation.id)]);
      setActiveDM(data.conversation.id);
      setShowDMs(true);
      setMessages([]);
      setNotice('');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not open DM.'); }
    finally { setDmBusy(false); }
  };

  const createChannel = async () => {
    if (!activeServer) return;
    const name = window.prompt('New text channel name');
    if (!name?.trim()) return;
    setBusy(true);
    try {
      const data = await communityRequest<{channel: CommunityChannel}>(`/api/community/servers/${activeServer}/channels`, {
        method: 'POST', body: JSON.stringify({ name: name.trim() }),
      });
      setChannels(current => [...current, data.channel]);
      setActiveChannel(data.channel.id);
      setNotice('Channel created.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not create channel.');
    } finally { setBusy(false); }
  };

  const send = async () => {
    const content = draft.trim();
    if (showDMs) {
      if (!content || !activeDM || busy) return;
      setBusy(true);
      try {
        const data = await communityRequest<{message:ChatMessage}>(`/api/community/dms/${activeDM}/messages`, { method:'POST', body:JSON.stringify({content}) });
        setMessages(current => [...current, data.message]);
        setDraft('');
      } catch (error) { setNotice(error instanceof Error ? error.message : 'DM could not be sent.'); }
      finally { setBusy(false); }
      return;
    }
    if (!content || !activeChannel || busy) return;
    setBusy(true);
    try {
      const data = await communityRequest<{message: ChatMessage}>(`/api/community/channels/${activeChannel}/messages`, {
        method: 'POST', body: JSON.stringify({ content }),
      });
      setMessages(current => [...current, data.message]);
      setDraft('');
      setNotice('');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Message could not be sent.');
    } finally { setBusy(false); }
  };

  const install = async () => {
    if (installPrompt) { await installPrompt.prompt(); setInstallPrompt(null); }
    else setNotice('On iPhone: open this page in Safari, tap Share, then Add to Home Screen.');
  };

  if (loading) return <div className="min-h-screen bg-[#09090d] grid place-items-center text-white">Loading VEXRA…</div>;
  if (!user) return <AuthPages mode="login" onNavigate={onNavigate} />;

  return <main className="vexra-mobile min-h-screen bg-[#09090d] text-[#f4f2fb] flex overflow-hidden">
    <aside className="vxm-servers" aria-label="Servers">
      <button className="vxm-server vxm-home" title="VEXRA Home" onClick={() => { if (servers[0]) setActiveServer(servers[0].id); }}>V</button>
      {servers.map(item => <button key={item.id} className={`vxm-server ${activeServer === item.id ? 'active' : ''}`} title={item.name} onClick={() => { setActiveServer(item.id); setShowChannels(true); }}>{item.name.slice(0, 3).toUpperCase()}</button>)}
      <button className="vxm-server vxm-add" title="Create server" disabled={busy} onClick={createServer}>+</button>
    </aside>
    <section className="vxm-main flex-1 min-w-0 flex flex-col">
      <header className="vxm-topbar"><div><div className="vxm-eyebrow">VEXRA COMMUNITY</div><strong>{showDMs ? (conversations.find(item => item.id === activeDM)?.user.username || 'Direct messages') : (server?.name || 'Your servers')}</strong></div><div className="flex items-center gap-2"><span className={`vxm-status ${connection}`}></span><button className="vxm-iconbtn" onClick={() => void createInvite()} disabled={!activeServer || inviteBusy} aria-label="Create invite link" title="Invite to server">↗</button><button className="vxm-iconbtn" onClick={install} aria-label="Install VEXRA">↓</button><button className="vxm-iconbtn" onClick={() => onNavigate('/dashboard')} aria-label="Open profile">☻</button></div></header>
      <div className="vxm-layout flex-1 min-h-0">
        <nav className={`vxm-channels ${showChannels ? 'vxm-channels-open' : ''}`}>
          <div className="vxm-mobile-server-picker">
            <div className="vxm-mobile-section-label">YOUR SERVERS</div>
            {servers.map(item => <button key={item.id} className={`vxm-mobile-server ${activeServer === item.id && !showDMs ? 'selected' : ''}`} onClick={() => { setActiveServer(item.id); setShowDMs(false); setShowChannels(false); }}><span className="vxm-mobile-server-icon">{item.name.slice(0,1).toUpperCase()}</span><span>{item.name}</span></button>)}
            <button className="vxm-mobile-server vxm-mobile-create" disabled={busy} onClick={createServer}><span className="vxm-mobile-server-icon">＋</span><span>Create server</span></button>
          </div>
          <button className={`vxm-channel ${showDMs ? 'selected' : ''}`} onClick={() => { setShowDMs(true); setActiveDM(''); setMessages([]); }}>✉ <span>Direct messages</span></button>
          {showDMs && <><div className="vxm-channel-head"><span>MESSAGES</span><button disabled={dmBusy} onClick={startDM}>＋</button></div>
            {conversations.map(item => <button key={item.id} className={`vxm-channel ${activeDM === item.id ? 'selected' : ''}`} onClick={() => { setActiveDM(item.id); setMessages([]); setShowChannels(false); }}>@ <span>{item.user.username}</span></button>)}
            {!conversations.length && <div className="vxm-empty">Start a private conversation with ＋.</div>}
          </>}
          {!showDMs && <>
            <div className="vxm-channel-head"><span>CHANNELS</span><button disabled={!activeServer || busy} onClick={createChannel}>＋</button></div>
            <div className="vxm-category">TEXT CHANNELS</div>
            {channels.map(item => <button key={item.id} className={`vxm-channel ${activeChannel === item.id ? 'selected' : ''}`} onClick={() => { setActiveChannel(item.id); setShowChannels(false); }}># <span>{item.name}</span></button>)}
            {!servers.length && <div className="vxm-empty">Create your first server with the + button.</div>}
          </>}
          <div className="vxm-user"><div className="vxm-avatar">{(user.username || 'V').slice(0,1).toUpperCase()}</div><div className="min-w-0"><b>{user.username}</b><small>Online</small></div><button onClick={() => onNavigate('/dashboard')}>⚙</button></div>
        </nav>
        <section className="vxm-chat min-w-0 flex flex-col"><div className="vxm-chathead"><button className="vxm-mobile-menu" onClick={() => setShowChannels(!showChannels)}>☰</button>{showDMs ? <><span className="vxm-hash">@</span><b>{conversations.find(item => item.id === activeDM)?.user.username || 'Select a conversation'}</b><span className="vxm-chat-sub">Private message</span></> : <><span className="vxm-hash">#</span><b>{title}</b><span className="vxm-chat-sub">Community chat</span></>}</div>
          <div className="vxm-messages flex-1">
            {!showDMs && !activeChannel && <div className="vxm-empty">Choose a server or create one to start chatting.</div>}
            {showDMs && !activeDM && <div className="vxm-empty">Choose a conversation or press ＋ to message a VEXRA user.</div>}
            {messages.map(message => <article key={message.id} className="vxm-message"><div className="vxm-message-avatar">{message.author.username.slice(0,1).toUpperCase()}</div><div><div className="vxm-message-meta"><b>{message.author.username}</b><time>{new Date(message.createdAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time></div><p>{message.content}</p></div></article>)}
          </div>
          <form className="vxm-composer" onSubmit={event => { event.preventDefault(); void send(); }}><input value={draft} onChange={event => setDraft(event.target.value)} placeholder={showDMs ? (activeDM ? 'Write a private message…' : 'Choose a conversation first') : (activeChannel ? `Message #${title}` : 'Create or select a server first')} disabled={showDMs ? !activeDM || busy : !activeChannel || busy} /><button className="vxm-send" type="submit" disabled={!draft.trim() || (showDMs ? !activeDM : !activeChannel) || busy}>➤</button></form>
          {notice && <button className="vxm-notice" onClick={() => setNotice('')}>{notice}　×</button>}
        </section>
      </div>
    </section>
  </main>;
}
