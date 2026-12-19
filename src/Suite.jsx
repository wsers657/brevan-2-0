import {locale,t} from './i18n'
import React,{useEffect,useState} from 'react'
import {Menu, X, UserRound} from 'lucide-react'
import {catalog,groups} from '../catalog.js'
import {CallDemo} from './CallDemo'
import {Desk} from './Desk'
import {Tools} from './Tools'
import {FlowDetails} from './FlowDetails'
import './suite.css'

const roles=['Responsable SAV','Chef technique','Administration des ventes','Planificateur','Magasinier','Technicien','Facturation','Comptabilité','Responsable contrats','Achats','Direction']
const links=[
 [-3,'Priorités','accueil'],[-1,'Mes dossiers','dossiers'],[-2,'À régulariser','revue'],[-4,'État des comptes','factures'],[-5,'Relance de devis','devis'],[-6,'Appels et rappels','appels'],[-7,'Espace terrain','terrain'],[-8,'Journal et mesures','mesures'],[-9,'Mon compte','compte'],[-10,'Imports','imports'],[-11,'Démo d’un appel','demo']
]
const navItem=id=>links.find(l=>l[0]===id)
const navLabels=()=>[...links,...catalog.map(c=>[c.id,c.name,'metier-'+c.id])]
const route=()=>{const hash=location.hash.slice(1).split('?')[0];return (navLabels().find(i=>i[2]===hash)?.[0]??-1)}
// Direct links preselect a record in the same live queues as the workspace.
// Opening a link never starts an AI task or writes to a case.
const evidenceLinks={
 'billing-check':{flow:-2,group:'Bons ciblés',reference:'LY26-3653'},
 'disputed-invoice':{flow:-4,group:'Toutes',reference:'LY-F2026-00910'},
 'renewal-check':{flow:-2,group:'Sans proposition',reference:'CT-IDF-0206'}
}
function getState(){
 const hash=location.hash.slice(1)
 const example=Object.hasOwn(evidenceLinks,hash)?evidenceLinks[hash]:null
 return {flow:example?.flow??route(),jump:{reference:example?.reference||'',group:example?.group||'',key:crypto.randomUUID()}}
}
const account=async(action,body={})=>{
 const res=await fetch('/api/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,action})})
 const v=await res.json()
 if(!res.ok)throw Error(v.error||'Connexion impossible.')
 return v
}
const initials=name=>name.split(/\s+/).slice(0,2).map(p=>p.charAt(0)).join('').toUpperCase()
export function Suite({post,token,Board,session,updateRole}){
 const [{flow,jump},setPage]=useState(getState)
 const [menu,showMenu]=useState(false),[busy,B]=useState(false),[site,S]=useState('Ensemble')
 const [auth,setAuth]=useState(),[who,setWho]=useState(''),[error,E]=useState(''),[lookup,search]=useState(null)
 const [status,setStatus]=useState()
 const me=auth?.user
 function role(name){
  if(me&&me.role!==name)return
  setWho(name);updateRole(name)
  if(!me)localStorage.setItem('brevane-role',name)
 }
 async function start(){
  E('')
  try{
   const a=await account('me')
   session.login=a.user?.login||''
   const name=a.user?.role||localStorage.getItem('brevane-role')||''
   updateRole(name);setWho(name);setAuth(a)
  }catch(e){E(e.message)}
 }
 useEffect(()=>{
  start()
  fetch('/api/version').then(r=>r.json()).then(setStatus).catch(()=>{})
  function back(){setPage(history.state?.flow!=null?history.state:getState());showMenu(false);search(null)}
  function key(e){if(e.key==='Escape'){showMenu(false);search(null)}
   if(e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey)){e.preventDefault();search('')}}
  window.addEventListener('popstate',back);window.addEventListener('keydown',key)
  return ()=>{window.removeEventListener('popstate',back);window.removeEventListener('keydown',key)}
 },[])
 function home(target,reference='',group='',extra={}){
  if(extra.demo)target=-11
  const next={flow:target,jump:{key:crypto.randomUUID(),reference,group,...extra}}
  history.pushState(next,'',extra.demo?'#demo':'#'+navLabels().find(l=>l[0]===target)[2])
  setPage(next);showMenu(false);search(null);window.scrollTo(0,0)
 }
 function chooseSite(s){
  if(site===s)return
  S(s);home(flow)
 }
 // A tool name opens that screen. Only pass unrecognised text to record searches.
 const query=lookup?.trim()||''
 const matches=lookup===null?[]:navLabels().filter(([,name])=>t(name).toLowerCase().includes(query.toLowerCase()))
 const searches=[-1,-4,-5,-6,-2]
 function searchRecords(id){
  if(id===-1)return home(id,'','',{keyword:query})
  const group=id===-4?'Toutes':id===-2?'':'Tous'
  home(id,query,group)
 }
 function submitSearch(){
  if(!query)return
  const exact=matches.find(([,name])=>t(name).toLowerCase()===query.toLowerCase())
  if(exact||matches.length===1)return home((exact||matches[0])[0])
  searchRecords(/^BR-/i.test(query)?-1:/^(DEV|DE|LY-D)/i.test(query)?-5:-4)
 }
 const title=navLabels().find(i=>i[0]===flow)?.[1]
 const link=([id,label])=><button key={id} disabled={busy} aria-current={flow===id?'page':undefined} className={flow===id?'active':''} onClick={()=>home(id)}>{label}</button>
 const common={site,flow,who,setRole:role,post,busy,setBusy:B,jump,home,auth,token}
 if(!auth)return <div className="connecting">{error?<><p>{error}</p><button className="primary" onClick={start}>Réessayer</button></>:<>Brévane · Ouverture de l’espace…</>}</div>
 return <div className={'shell suite '+(menu?'open':'')}>
 {menu&&<button className="shade" aria-label="Fermer" onClick={()=>showMenu(false)}/>}
 <aside id="app-navigation">
  <button className="brand" onClick={()=>home(-1)}>Brévan 2.0</button>
  <nav>
   <button className="navSearch" onClick={()=>search('')}>Rechercher<kbd>Ctrl K</kbd></button>
   <section>{[links[1],links[2],links[0],navItem(-11)].map(link)}</section>
   <section><h4>Outils</h4>{links.slice(3,8).map(link)}{link(navItem(-10))}</section>
   <details open={flow>=0}><summary className="views">Vues métier</summary>
    {groups.map((g,i)=><section key={g}><h4>{g}</h4>{catalog.filter(m=>m.g===i).map(m=>link([m.id,m.name]))}</section>)}</details>
  </nav>
  <button className="accountLink" onClick={()=>home(-9)}><span className="portrait">{me?initials(me.name):"B"}</span><span>{me?.name||'Mon compte'}<small>{me?me.role:'Se connecter'}</small></span></button>
 </aside>
 <main>
  <header>
   <button className="mobile" aria-label="Menu" aria-expanded={menu} aria-controls="app-navigation" onClick={()=>showMenu(true)}><Menu size={20}/></button>
   <div className="breadcrumb">{flow>=0?catalog[flow].group:flow<=-4?'Outils':'Pilotage'}<span aria-hidden="true">/</span><b>{title}</b></div>
   {flow===-11?<a className="pitchLink" target="_blank" rel="noreferrer" href="/presentation.html">Présentation</a>:<><div className="sites">{['Ensemble','Paris','Lyon'].map((s,i)=><button key={s} disabled={busy} className={s===site?'current':''} onClick={()=>chooseSite(s)}>{i===0?'Ensemble':s}</button>)}</div>
   {me?<button className="signed" onClick={()=>home(-9)}>{me.role}</button>:<label className="persona"><select aria-label="Métier de démonstration" value={who} onChange={e=>role(e.target.value)} disabled={busy}><option value="">Choisir mon métier</option>{roles.map(r=><option key={r} value={r}>{r}</option>)}</select></label>}
   </>}
   <button className="mobile" aria-label="Mon compte" onClick={()=>home(-9)}><UserRound size={18}/></button>
  </header>
  {flow===-11?<CallDemo home={home}/>:flow===-9?<AccountPage {...{auth,status,start}}/>:flow===-1||flow===-2?
   <Desk key={site+jump.key} {...common} navigate={id=>{setPage({flow:id,jump});history.replaceState({flow:id,jump},'','#'+navItem(id)[2])}}/>:flow<0?
   <Tools key={site+jump.key} {...common}/>:<Board key={site+flow} {...{site,flow,busy,B,who,home,me}}/>}
 </main>
 {lookup!==null&&<div className="overlay" onClick={()=>search(null)}><div className="dialog palette" role="dialog" aria-label="Recherche rapide" onClick={e=>e.stopPropagation()}>
  <label><input autoFocus value={lookup} placeholder="Client, facture, devis ou outil…" onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')submitSearch()}}/><button aria-label="Fermer" onClick={()=>search(null)}><X size={15}/></button></label>
  {matches.map(([id,name])=><button key={id} onClick={()=>home(id)}>{name}</button>)}
  {query&&<><small>Search records in</small>{searches.map(id=><button key={id} onClick={()=>searchRecords(id)}>{navItem(id)[1]}</button>)}</>}
 </div></div>}
 </div>
}

function AccountPage({auth,status,start}){
 const me=auth.user
 const [mode,setMode]=useState('login'),[busy,wait]=useState(false),[error,E]=useState(''),[info,I]=useState(''),[code,C]=useState('')
 const [role,R]=useState('Responsable SAV')
 const joining=mode==='join'
 async function submit(action,body={}){
  if(busy)return
  E('');I('');wait(true)
  try{
   const r=await account(action,body)
   if(['register','login','logout'].includes(action)){location.replace(location.pathname+'#accueil');location.reload();return}
   if(action==='invite')C(r.code)
   if(action==='password')I('Mot de passe modifié. Les autres sessions ont expiré.')
   if(action==='revoke'){I('Accès retiré.');await start()}
  }catch(e){E(e.message)}finally{wait(false)}
 }
 const send=action=>e=>{e.preventDefault();submit(action,Object.fromEntries(new FormData(e.target)))}
 const password=<label>Nouveau mot de passe<input name="password" autoComplete="new-password" type="password" minLength={15} maxLength={128} required placeholder="15 caractères minimum"/></label>
 const pickRole=<><label>Fonction attribuée<select value={role} name="role" onChange={e=>R(e.target.value)}>{roles.map(x=><option key={x} value={x}>{x}</option>)}</select></label>{role==='Technicien'&&<label>Matricule de planning<input name="tech" required placeholder="Ex. E052"/></label>}</>
 return <article className="workpage">
 <div className="pageTitle"><div><h1>Mon compte</h1><p>{me?'Profil, sécurité et équipe':'Accédez à votre espace depuis un autre appareil.'}</p></div>{me&&<button className="ghost" onClick={()=>submit('logout')}>Déconnexion</button>}</div>
 {error&&<div className="error" role="alert">{error}</div>}{info&&<div className="notice">{info}</div>}
 <div className="accountGrid">
 {!me?<section className="surface authForm">
   <div className="tabs">{[['login','Connexion'],['register','Créer un espace'],['join','Rejoindre']].map(([m,t])=><button key={m} className={mode===m?'current':''} onClick={()=>{setMode(m);E('')}}>{t}</button>)}</div>
   <form key={mode} onSubmit={send(mode==='login'?'login':'register')}>
    {mode!=='login'&&<label>Nom affiché<input name="name" required maxLength={60} autoComplete="name"/></label>}
    <label>Identifiant<input name="login" autoCapitalize="none" autoComplete="username" required pattern="[a-zA-Z0-9._\-]{4,50}" placeholder="Ex. marie.dupont"/></label>
    {mode==='login'?<label>Mot de passe<input name="password" type="password" required autoComplete="current-password"/></label>:password}
    {joining?<label>Code d’invitation<input name="code" required autoComplete="off"/></label>:mode==='register'?pickRole:null}
    <button className="primary" disabled={busy}>{busy?'Connexion…':mode==='login'?'Se connecter':joining?'Rejoindre mon équipe':'Créer mon espace'}</button>
   </form>
 </section>:<section className="surface authForm">
  <h2><span className="portrait">{initials(me.name)}</span>{me.name}</h2><p>@{me.login} · {me.role}{me.admin?' · Propriétaire':''}</p>
  <form onSubmit={send('password')}><label>Mot de passe actuel<input name="current" type="password" required autoComplete="current-password"/></label>{password}<button className="ghost" disabled={busy}>Changer le mot de passe</button></form>
 </section>}
 <section className="surface authForm">
 {me?<><h2>Équipe · {auth.members.length}</h2>
  {auth.members.map(u=><div key={u.login} className="member"><span><b>{u.name}</b><small>@{u.login} · {u.role} {u.tech}</small></span>{me.admin&&!u.admin&&<button type="button" className="ghost" onClick={()=>{if(confirm(t('Retirer l’accès de')+' '+u.name+' ?'))submit('revoke',{login:u.login})}}>Retirer</button>}</div>)}
  {me.admin&&<form onSubmit={send('invite')}>{pickRole}<button className="primary" disabled={busy}>Créer une invitation</button>
  {code&&<><small>À remettre à une seule personne · valable 24 h. Le destinataire choisit « Rejoindre ».</small><input readOnly value={code} onFocus={e=>e.target.select()}/><button type="button" className="ghost" onClick={async()=>{try{await navigator.clipboard.writeText(code);I('Code copié.')}catch{E('Sélectionnez le code pour le copier.')}}}>Copier le code</button></>}</form>}</>:<>
 <h2>Un espace pour votre équipe</h2>
 <p>L’espace de démonstration reste accessible sans compte. Les dossiers créés ici sont séparés de votre espace personnel.</p>
 <p>En créant un espace, vous choisissez une fonction fixe. Invitez ensuite vos collègues avec une fonction par personne. Pour le rapprochement des règlements, la direction importe le relevé et la comptabilité confirme chaque crédit.</p>
 <p>Version pilote. Utilisez uniquement des données de test. Conservez votre identifiant et votre mot de passe, la récupération par e-mail est indisponible.</p></>}
 </section></div>
 <small className="footnote">Brévan 2.0 · {status?.commit||'Version en cours de lecture'} · {status?.ia?'IA configurée':'IA à vérifier'} · {status?.base?'Stockage configuré':'Stockage à vérifier'}</small>
 </article>
}
