import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Save } from 'lucide-react';
import { api } from '../../lib/api';

export type NavigationItemConfig = { id: string; label: string; icon: string; visible: boolean };
export type NavigationGroupConfig = {
  id: string; label: string; dropdownLabel?: string;
  items: NavigationItemConfig[];
};
const DEFAULTS: NavigationGroupConfig[] = [
  { id: 'workspace', label: 'Main', items: [{ id: 'overview', label: 'Overview', icon: 'LayoutDashboard', visible: true }] },
  { id: 'discover', label: 'Discover', items: [
    { id: 'shop', label: 'Shop', icon: 'Coins', visible: true },
    { id: 'friends', label: 'Friends', icon: 'Users', visible: true },
    { id: 'clans', label: 'Clans', icon: 'ShieldCheck', visible: true },
  ] },
  { id: 'customize', label: 'Personalization', dropdownLabel: 'Personalizează', items: [
    { id: 'editor', label: 'Profile', icon: 'UserCog', visible: true }, { id: 'look', label: 'Look', icon: 'Palette', visible: true },
    { id: 'backgrounds', label: 'Background', icon: 'Image', visible: true }, { id: 'effects', label: 'Effects', icon: 'MousePointer', visible: true },
    { id: 'music', label: 'Music', icon: 'Music', visible: true }, { id: 'links', label: 'Links', icon: 'Link2', visible: true },
    { id: 'widgets', label: 'Widgets', icon: 'LayoutGrid', visible: true },
  ]},
  { id: 'community', label: 'Community', items: [
    { id: 'christmas-tree', label: 'Christmas Tree', icon: 'TreePine', visible: true },
    { id: 'lucky-wheel', label: 'Lucky Wheel', icon: 'Gift', visible: true },
  ]},
  { id: 'account', label: 'Account', dropdownLabel: 'Setări', items: [
    { id: 'analytics', label: 'Statistici', icon: 'BarChart3', visible: true }, { id: 'settings', label: 'Account Settings', icon: 'Settings', visible: true },
    { id: 'badges', label: 'Insigne', icon: 'Award', visible: true }, { id: 'custom-domains', label: 'Domains', icon: 'Globe', visible: true },
  ]},
  { id: 'administration', label: 'Administration', items: [{ id: 'admin-panel', label: 'Admin Panel', icon: 'Shield', visible: true }] },
];
const mergeNavigationGroups = (saved: NavigationGroupConfig[] | null): NavigationGroupConfig[] => {
  if (!saved?.length) return DEFAULTS;
  const discoverDefault = DEFAULTS.find(group => group.id === 'discover')!;
  const discoverSource = saved.flatMap(group => ['discover', 'shop', 'social-hub', 'clans'].includes(group.id) ? group.items : []);
  const discoverItems = discoverDefault.items.map(item => ({ ...item, ...(discoverSource.find(candidate => candidate.id === item.id) ?? {}) }));
  const merged: NavigationGroupConfig[] = [];
  let discoverAdded = false;
  for (const group of saved) {
    if (['social-hub', 'clans'].includes(group.id)) continue;
    if (group.id === 'shop' || group.id === 'discover') {
      if (!discoverAdded) {
        const savedDiscover = saved.find(candidate => candidate.id === 'discover');
        merged.push({ ...discoverDefault, label: savedDiscover?.label || (group.id === 'discover' ? group.label : 'Discover'), items: discoverItems });
        discoverAdded = true;
      }
      continue;
    }
    merged.push(group.id === 'account' ? { ...group, items: group.items.filter(item => item.id !== 'clans') } : group);
  }
  if (!discoverAdded) {
    const workspaceIndex = merged.findIndex(group => group.id === 'workspace');
    merged.splice(workspaceIndex >= 0 ? workspaceIndex + 1 : merged.length, 0, { ...discoverDefault, items: discoverItems });
  }
  for (const group of DEFAULTS) if (!merged.some(item => item.id === group.id)) merged.push(group);
  return merged;
};
const inputClass = 'w-full rounded-lg border border-white/10 bg-[#0B0D12] px-3 py-2 text-sm text-white outline-none focus:border-sky-400/50';
export function OwnerNavigationManagerSection() {
  const [groups, setGroups] = useState<NavigationGroupConfig[]>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  useEffect(() => { api.getNavigationConfig().then(r => setGroups(mergeNavigationGroups(r.groups))).catch(() => setGroups(DEFAULTS)).finally(() => setLoading(false)); }, []);
  const updateGroup = (index: number, patch: Partial<NavigationGroupConfig>) => setGroups(prev => prev.map((g,i)=>i===index?{...g,...patch}:g));
  const moveGroup = (index:number, delta:number) => setGroups(prev => { const next=[...prev]; const target=index+delta; if(target<0||target>=next.length)return prev; [next[index],next[target]]=[next[target],next[index]]; return next; });
  const updateItem = (gi:number, ii:number, patch:Partial<NavigationItemConfig>) => setGroups(prev=>prev.map((g,i)=>i===gi?{...g,items:g.items.map((item,j)=>j===ii?{...item,...patch}:item)}:g));
  const moveItem = (gi:number,ii:number,delta:number) => setGroups(prev=>prev.map((g,i)=>{if(i!==gi)return g;const items=[...g.items],to=ii+delta;if(to<0||to>=items.length)return g;[items[ii],items[to]]=[items[to],items[ii]];return {...g,items};}));
  const moveItemToGroup = (gi:number,ii:number,targetId:string) => setGroups(prev=>{const next=prev.map(g=>({...g,items:[...g.items]}));const source=next[gi],target=next.find(g=>g.id===targetId);if(!source||!target||source.id===targetId)return prev;const [item]=source.items.splice(ii,1);target.items.push(item);return next;});
  const save = async () => { setSaving(true);setFeedback('');try{await api.updateNavigationConfig(groups);setFeedback('Navigation saved and published for all users.');}catch(e){setFeedback(e instanceof Error?e.message:'Unable to save navigation.');}finally{setSaving(false);} };
  if(loading)return <div className="p-8 text-sm text-[#9EA6B5]">Loading navigation settings…</div>;
  return <section className="space-y-5">
    <div><h1 className="text-2xl font-semibold text-white">Navigation Manager</h1><p className="mt-1 text-sm text-[#9EA6B5]">Rename, reorder and organize the workspace sidebar. Page destinations remain unchanged.</p></div>
    {groups.map((group,gi)=><div key={group.id} className="rounded-xl border border-white/10 bg-[#0F1116] p-4 space-y-3">
      <div className="flex items-center gap-2"><input aria-label="Category name" className={inputClass} value={group.label} maxLength={40} onChange={e=>updateGroup(gi,{label:e.target.value})}/>
        <button type="button" title="Move category up" onClick={()=>moveGroup(gi,-1)} className="rounded-lg border border-white/10 p-2 text-white"><ArrowUp size={16}/></button>
        <button type="button" title="Move category down" onClick={()=>moveGroup(gi,1)} className="rounded-lg border border-white/10 p-2 text-white"><ArrowDown size={16}/></button>
      </div>
      {group.dropdownLabel!==undefined&&<input aria-label="Dropdown name" className={inputClass} value={group.dropdownLabel} maxLength={40} placeholder="Dropdown label" onChange={e=>updateGroup(gi,{dropdownLabel:e.target.value})}/>}
      {group.items.map((item,ii)=><div key={item.id} className="grid grid-cols-1 gap-2 rounded-lg border border-white/[0.06] bg-black/20 p-3 md:grid-cols-[1fr_130px_auto_auto_auto] md:items-center">
        <input aria-label={item.id+' label'} className={inputClass} value={item.label} maxLength={40} onChange={e=>updateItem(gi,ii,{label:e.target.value})}/>
        <select aria-label="Move to category" className={inputClass} value={group.id} onChange={e=>moveItemToGroup(gi,ii,e.target.value)}>{groups.map(g=><option key={g.id} value={g.id}>In: {g.label}</option>)}</select><select aria-label="Icon" className={inputClass} value={item.icon} onChange={e=>updateItem(gi,ii,{icon:e.target.value})}>{['LayoutDashboard','Coins','Shield','ShieldCheck','Users','UserCog','Palette','Image','MousePointer','Music','Link2','LayoutGrid','TreePine','Gift','BarChart3','Settings','Award','Globe'].map(icon=><option key={icon} value={icon}>{icon}</option>)}</select>
        <label className="flex items-center gap-2 text-xs text-[#C4C9D4]"><input type="checkbox" checked={item.visible} onChange={e=>updateItem(gi,ii,{visible:e.target.checked})}/> Visible</label>
        <button type="button" title="Move item up" onClick={()=>moveItem(gi,ii,-1)} className="rounded-lg border border-white/10 p-2 text-white"><ArrowUp size={15}/></button>
        <button type="button" title="Move item down" onClick={()=>moveItem(gi,ii,1)} className="rounded-lg border border-white/10 p-2 text-white"><ArrowDown size={15}/></button>
      </div>)}
    </div>)}
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[#8993A5]">Item IDs and routes are locked to protect existing page functionality.</p><button type="button" disabled={saving} onClick={save} className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Save size={16}/>{saving?'Saving…':'Save Navigation'}</button></div>
    {feedback&&<p role="status" className="text-sm text-emerald-300">{feedback}</p>}
  </section>;
}
