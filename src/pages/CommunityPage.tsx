import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../lib/authContext';
import { apiRequest } from '../lib/api';
import { AuthPages } from './AuthPages';

type ChatMessage = { id: string; author: string; text: string; time: string; mine?: boolean };
const initialMessages: ChatMessage[] = [
  { id: 'm1', author: 'VEXRA', text: 'Welcome to the community space. Your servers and conversations will live here.', time: 'now' },
  { id: 'm2', author: 'System', text: 'This is the first mobile preview. Server and message APIs are being connected next.', time: 'now' },
];
const servers = [{ id: 'home', label: 'V', name: 'VEXRA Home' }, { id: 'dev', label: 'DEV', name: 'Developers' }, { id: 'friends', label: '✦', name: 'Friends' }];

export function CommunityPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, loading } = useAuth();
  const [activeServer, setActiveServer] = useState('home');
  const [activeChannel, setActiveChannel] = useState('general');
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [notice, setNotice] = useState('');
  const [showChannels, setShowChannels] = useState(false);
  const [connection, setConnection] = useState<'checking' | 'online' | 'offline'>('checking');

  useEffect(() => {
    const update = () => setConnection(navigator.onLine ? 'online' : 'offline');
    update(); window.addEventListener('online', update); window.addEventListener('offline', update);
    const handler = (event: Event) => { event.preventDefault(); setInstallPrompt(event); };
    window.addEventListener('beforeinstallprompt', handler);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); window.removeEventListener('beforeinstallprompt', handler); };
  }, []);

  const title = useMemo(() => activeChannel === 'general' ? 'general' : activeChannel, [activeChannel]);
  const send = () => {
    const text = draft.trim(); if (!text) return;
    setMessages(current => [...current, { id: String(Date.now()), author: user?.username || 'You', text, time: 'now', mine: true }]);
    setDraft(''); setNotice('Preview message added locally. Server sync is not connected yet.');
  };
  const install = async () => {
    if (installPrompt) { await installPrompt.prompt(); setInstallPrompt(null); }
    else setNotice('On iPhone: open this page in Safari, tap Share, then Add to Home Screen.');
  };

  if (loading) return <div className="min-h-screen bg-[#09090d] grid place-items-center text-white">Loading VEXRA…</div>;
  if (!user) return <AuthPages mode="login" onNavigate={onNavigate} />;

  return <main className="vexra-mobile min-h-screen bg-[#09090d] text-[#f4f2fb] flex overflow-hidden">
    <aside className="vxm-servers" aria-label="Servers">
      <button className="vxm-server vxm-home" title="VEXRA Home" onClick={() => setActiveServer('home')}>V</button>
      {servers.slice(1).map(server => <button key={server.id} className={`vxm-server ${activeServer === server.id ? 'active' : ''}`} title={server.name} onClick={() => { setActiveServer(server.id); setShowChannels(true); }}>{server.label}</button>)}
      <button className="vxm-server vxm-add" title="Create server" onClick={() => setNotice('Server creation will be enabled when the community API is connected.')}>+</button>
    </aside>
    <section className="vxm-main flex-1 min-w-0 flex flex-col">
      <header className="vxm-topbar"><div><div className="vxm-eyebrow">VEXRA COMMUNITY</div><strong>{activeServer === 'home' ? 'VEXRA Home' : servers.find(s => s.id === activeServer)?.name}</strong></div><div className="flex items-center gap-2"><span className={`vxm-status ${connection}`}></span><button className="vxm-iconbtn" onClick={install} aria-label="Install VEXRA">↓</button><button className="vxm-iconbtn" onClick={() => onNavigate('/dashboard')} aria-label="Open profile">☻</button></div></header>
      <div className="vxm-layout flex-1 min-h-0">
        <nav className={`vxm-channels ${showChannels ? 'vxm-channels-open' : ''}`}>
          <div className="vxm-channel-head"><span>CHANNELS</span><button onClick={() => setNotice('Channel creation will be enabled with the community API.')}>＋</button></div>
          <div className="vxm-category">TEXT CHANNELS</div>
          {['general','introductions','media'].map(channel => <button key={channel} className={`vxm-channel ${activeChannel === channel ? 'selected' : ''}`} onClick={() => { setActiveChannel(channel); setShowChannels(false); }}># <span>{channel}</span></button>)}
          <div className="vxm-category">VOICE CHANNELS</div>
          <button className="vxm-channel" onClick={() => setNotice('Voice rooms are coming next. Audio calls need the VEXRA realtime voice service.')}>◖ <span>Chill Lounge</span></button>
          <div className="vxm-user"><div className="vxm-avatar">{(user.username || 'V').slice(0,1).toUpperCase()}</div><div className="min-w-0"><b>{user.username}</b><small>Online</small></div><button onClick={() => onNavigate('/dashboard')}>⚙</button></div>
        </nav>
        <section className="vxm-chat min-w-0 flex flex-col"><div className="vxm-chathead"><button className="vxm-mobile-menu" onClick={() => setShowChannels(!showChannels)}>☰</button><span className="vxm-hash">#</span><b>{title}</b><span className="vxm-chat-sub">Community chat</span></div>
          <div className="vxm-messages flex-1">{messages.map(message => <article key={message.id} className="vxm-message"><div className="vxm-message-avatar">{message.author.slice(0,1).toUpperCase()}</div><div><div className="vxm-message-meta"><b>{message.author}</b><time>{message.time}</time></div><p>{message.text}</p></div></article>)}</div>
          <form className="vxm-composer" onSubmit={event => { event.preventDefault(); send(); }}><button type="button" aria-label="Attach" onClick={() => setNotice('Attachments will be available after chat API integration.')}>＋</button><input value={draft} onChange={event => setDraft(event.target.value)} placeholder={`Message #${title}`} /><button className="vxm-send" type="submit" disabled={!draft.trim()}>➤</button></form>
          {notice && <button className="vxm-notice" onClick={() => setNotice('')}>{notice}　×</button>}
        </section>
      </div>
    </section>
  </main>;
}
