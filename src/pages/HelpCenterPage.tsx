import React,{useEffect,useMemo,useState} from 'react';
import {ArrowLeft,ArrowRight,BookOpen,FileText,LifeBuoy,Search,Sparkles} from 'lucide-react';
import './help-center.css';
type Article={id:string;slug:string;title:string;summary:string;category:string;content:string;featured:boolean;published:boolean;updatedAt:string};
export function HelpCenterPage({onNavigate}:{onNavigate:(path:string)=>void}){
 const [articles,setArticles]=useState<Article[]>([]),[active,setActive]=useState<Article|null>(null),[query,setQuery]=useState(''),[category,setCategory]=useState('All articles'),[loading,setLoading]=useState(true);
 useEffect(()=>{fetch('/api/help/articles').then(r=>r.ok?r.json():Promise.reject()).then(d=>{const a=d.articles||[];setArticles(a);const slug=decodeURIComponent(location.pathname.split('/').filter(Boolean)[1]||'');if(slug)setActive(a.find((x:Article)=>x.slug===slug)||null)}).catch(()=>setArticles([])).finally(()=>setLoading(false))},[]);
 const categories=useMemo(()=>['All articles',...Array.from(new Set(articles.map(a=>a.category)))],[articles]);
 const filtered=articles.filter(a=>(category==='All articles'||a.category===category)&&(a.title+' '+a.summary+' '+a.content).toLowerCase().includes(query.toLowerCase()));
 const open=(a:Article)=>{history.pushState({},'','/help/'+a.slug);setActive(a);scrollTo(0,0)};
 const home=()=>{history.pushState({},'','/help');setActive(null);scrollTo(0,0)};
 return <main className="hc"><header className="hc-top"><button className="hc-brand" onClick={()=>onNavigate('/')}> <b>V</b><span>VEXRA<small>HELP CENTER</small></span></button><div><button onClick={()=>onNavigate('/')}>Back to VEXRA</button><a href="mailto:support@vexra.wtf"><LifeBuoy size={15}/> Contact support</a></div></header>
 {active?<section className="hc-article"><button className="hc-back" onClick={home}><ArrowLeft size={15}/> All articles</button><small>{active.category}</small><h1>{active.title}</h1><p className="hc-summary">{active.summary}</p><div className="hc-body">{active.content.split('\n').map((line,i)=>line.trim()?<p key={i}>{line}</p>:<br key={i}/>)}</div><a href="mailto:support@vexra.wtf">Still need help? Contact support <ArrowRight size={14}/></a></section>:<>
 <section className="hc-hero"><span><Sparkles size={13}/> VEXRA KNOWLEDGE BASE</span><h1>How can we <em>help?</em></h1><p>Find answers, explore guides, and get the most out of VEXRA.</p><label><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search articles and guides..."/></label></section>
 <section className="hc-content"><div className="hc-heading"><div><small>EXPLORE THE DOCS</small><h2>{query?'Search results':'Browse all articles'}</h2></div><span>{filtered.length} articles</span></div><nav className="hc-cats">{categories.map(c=><button className={category===c?'active':''} key={c} onClick={()=>setCategory(c)}>{c}</button>)}</nav><div className="hc-list">{loading?<p>Loading documentation…</p>:filtered.length?filtered.map(a=><button key={a.id} onClick={()=>open(a)}><FileText size={18}/><span><b>{a.title}</b><small>{a.summary}</small></span><ArrowRight size={16}/></button>):<p>No articles found. Try another search.</p>}</div></section>
 <footer className="hc-footer"><BookOpen size={19}/> Official VEXRA documentation <a href="mailto:support@vexra.wtf">Contact support</a></footer></>}
 </main>
}