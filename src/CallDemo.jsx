import {locale,t} from './i18n'
import React,{useEffect,useRef,useState} from 'react'
import {stages,money} from '../stages.js'
import {agents,labels,path,callAPI,createWorkspace,loadCall,prepareStep} from './callScenario'
import {FlowDetails} from './FlowDetails'
import './call.css'

const exerciseKey='brevan-exercice-v1'
const modeKey='brevan-drafting-mode'
const initial=()=>({c:{step:'intake',events:[],paid:0},revision:0,day:null,resources:null})
const titles=['Demande','Accord','Organisation','Intervention','Facture','Encaissement']

function CallMap({c}){
 const index=path.indexOf(c.step==='dispute'?'balance':c.step)
 const current=Math.min(stages[c.step][2],5)
 return <section className="callPath" aria-label="Du premier appel au règlement">
  {titles.map((title,i)=>{
    const active=current===i&&c.step!=='closed'
    const complete=current>i||c.step==='closed'
    return <div key={title} aria-current={active?'step':undefined} className={complete?'past':active?'present':''}>
      <span>{complete?'✓':i+1}</span><b>{title}</b>
      <small>{path.filter(k=>stages[k][2]===i).map(k=>c.step==='dispute'&&k==='balance'?'dispute':k).map(k=><em key={k} className={k===c.step?'now':path.indexOf(k)<index?'traced':''}>{labels[k]}</em>)}</small>
    </div>
  })}
 </section>
}

function AgentOutput({c}){
 const items=Object.entries(agents).filter(([,agent])=>c[agent[3]]).reverse()
 if(!items.length)return null
 return <section className="outputs">
  <h2>Documents et analyses transmis</h2>
  {items.map(([key,[name,model,,field]],index)=>{
   const event=c.events.find(e=>e.detail===c[field])
   return <details key={key} open={index===0}><summary>{name}<small>{event?.role?.startsWith('gpt')?event.role:'Saisie manuelle'}</small></summary><p>{c[field]}</p></details>
  })}
 </section>
}

function listen(){
 const voice=new SpeechSynthesisUtterance(t(prepareStep(initial().c,null,null,false).description))
 voice.lang=locale()
 window.speechSynthesis.cancel()
 window.speechSynthesis.speak(voice)
}

export function CallDemo({home}){
 const [workspace,setWorkspace]=useState(()=>sessionStorage.getItem(exerciseKey)||createWorkspace())
 const [snapshot,setSnapshot]=useState(initial)
 const [playing,setPlaying]=useState(false)
 const [useAI,setAI]=useState(()=>sessionStorage.getItem(modeKey)!=='manual')
 const [pending,setPending]=useState(false)
 const [error,setError]=useState('')
 const [ready,setReady]=useState(false)
 const lock=useRef(false)
 const stageRef=useRef(null)
 const traceRef=useRef(null)
 const {c,resources,day,revision}=snapshot
 const step=prepareStep(c,day,resources,useAI)
 const agent=agents[c.step]
 const closed=c.step==='closed'
 const number=path.indexOf(c.step==='dispute'?'balance':c.step)+1

 useEffect(()=>{
  let stopped=false
  sessionStorage.setItem(exerciseKey,workspace)
  loadCall(workspace).then(data=>{
   if(!stopped){setSnapshot(data);setReady(true)}
  }).catch(err=>{if(!stopped)setError(err.message)})
  return ()=>{stopped=true;window.speechSynthesis?.cancel()}
 },[workspace])

 useEffect(()=>{sessionStorage.setItem(modeKey,useAI?'ai':'manual')},[useAI])
 // Keep the decision visible below the sticky map when an action or a reload changes the case.
 useEffect(()=>{
  if(!ready||!c.id)return
  const stage=stageRef.current
  const map=stage?.closest('.callDemo')?.querySelector('.callPath')
  if(!map)return
  const top=stage.getBoundingClientRect().top
  const inset=map.offsetHeight+22
  if(top<inset||top>inset+32)window.scrollBy({top:top-inset,behavior:'instant'})
  if(traceRef.current)traceRef.current.scrollTop=0
 },[ready,c.id,c.step,c.events.length])

 async function proceed(dispute=false){
  if(lock.current||!ready||closed)return
  lock.current=true;setPending(true);setError('')
  try{
   const result=await callAPI(workspace,{id:c.id,revision,action:dispute?'dispute':c.id?'advance':'new',role:step.role,form:dispute?{note:'Litige pédagogique sur la prestation'}:step.form})
   const data=await loadCall(workspace,result.id)
   setSnapshot(data)
   if(data.c.step==='closed'||dispute)setPlaying(false)
  }catch(err){
   setPlaying(false);setError(err.message)
   // Si l’écriture a réussi mais que la réponse a été perdue, relire avant toute nouvelle validation.
   const latest=await loadCall(workspace,c.id).catch(()=>null)
   if(latest)setSnapshot(latest)
   else setReady(false)
  }finally{setPending(false);lock.current=false}
 }
 useEffect(()=>{
  if(!playing||!ready||pending||closed)return
  const timer=setTimeout(()=>proceed(),2200)
  return ()=>clearTimeout(timer)
 },[playing,ready,pending,closed,snapshot,useAI])

 function reset(){
  window.scrollTo(0,0)
  setPlaying(false);setReady(false);setError('');setSnapshot(initial());setWorkspace(createWorkspace())
 }
 const latest=c.events.at(-1)
 const lastDocument=Object.values(agents).map(a=>c[a[3]]).filter(Boolean).at(-1)
 return <article className="callDemo">
  <div className="callTop">
   <div><h1>Du premier appel au règlement</h1>
   <p>Exercice isolé · Paris · Dépannage {c.id&&<b>· {c.id}</b>}</p></div>
   <div className="rowActions"><a href="/architecture.html" target="_blank" rel="noreferrer">Architecture IA</a>
    <a href="/presentation.html#pilot" target="_blank" rel="noreferrer">Pilot pricing</a>
    {c.id&&<button className="ghost" onClick={reset} disabled={pending}>Recommencer</button>}</div>
  </div>
  <CallMap c={c}/>
  <div className="callColumns">
   <section className="callStage" ref={stageRef} aria-busy={pending}>
    <div className="callMeta"><span>{closed?'14 / 14 · Complete':c.step==='dispute'?'Payment on hold':'Step '+number+' / '+(path.length-1)}</span><b>{pending?'En cours…':step.role}</b></div>
    <h2 aria-live="polite">{closed?'Solde réglé':stages[c.step][0]}</h2>
    <p className={c.id?'':'speech'}>{c.id?step.description:<>“{step.description}”</>}</p>
    {!c.id&&typeof window.speechSynthesis!=='undefined'&&<button className="listen" onClick={listen}>Écouter l’appel simulé</button>}
    {agent&&<div className="agentWork"><b>{useAI?'Agent IA · '+agent[0]+' · '+agent[1]:'Rédaction manuelle · exemple fourni'}</b><p>Données reprises · {agent[2]}</p></div>}
    {lastDocument&&['diagnosis','approval','control','invoice'].includes(c.step)&&<blockquote>{lastDocument}</blockquote>}
    {c.step==='dispute'&&<div className="agentWork">Collection paused. The service desk must resolve the dispute before accounting can match a payment.</div>}
    {resources&&c.part&&<div className="available">{c.part} · {resources.stock} disponibles {c.reserved?'après réservation':'en magasin'}</div>}
    {closed&&<div className="outcome"><span>Réglé TTC<b>{money(c.paid)}</b></span><span>Marge simulée<b>{money(c.margin)}</b></span></div>}
    {closed&&<div className="settlement"><b>Balance {money(c.total-c.paid)}</b><span>{money(c.net)} before tax − {money(c.net-c.margin)} direct costs = {money(c.margin)} direct margin</span><small>{c.invoice} · {c.events.length} recorded events · Simulated payment</small></div>}
    {error&&<div className="error" role="alert">{error} {ready&&agent&&useAI?'Vous pouvez continuer avec le texte manuel.':''}<button onClick={()=>location.reload()}>Relire le dossier</button></div>}
    {!closed&&<fieldset className="mode" disabled={pending||playing}>
     <legend>Mode de rédaction</legend>
     <button aria-pressed={useAI} onClick={()=>setAI(true)}>Agents IA</button>
     <button aria-pressed={!useAI} onClick={()=>setAI(false)}>Sans IA</button>
    </fieldset>}
    <div className="callActions">
     {closed?<><button className="primary" onClick={reset}>Rejouer l’appel</button><button className="ghost" onClick={()=>home(-1,'new')}>Nouvelle demande</button></>:<>
     <button className="primary" disabled={!ready||pending||playing} onClick={()=>proceed()}>{pending?agent&&useAI?'L’agent rédige…':'Enregistrement…':c.id?step.action:'Décrocher et créer le dossier'}</button>
     <button className="ghost" disabled={!ready||pending&&!playing} onClick={()=>setPlaying(!playing)}>{playing?'Pause':c.id?'Lecture automatique':'Lancer toute la démo'}</button>
     {c.step==='balance'&&<button className="ghost" disabled={pending||playing} onClick={()=>proceed(true)}>Simuler un litige</button>}
     </>}
    </div>
    <small>Appel, décisions humaines, prix et règlement simulés. Le serveur exécute les contrôles et enregistre chaque étape dans cet espace d’essai. {useAI?'Les étapes IA utilisent le service réel.':'Aucun appel IA dans ce mode.'}</small>
   </section>
   <section className="callTrace">
    <h2>Journal du dossier</h2>
    <p>{c.events.length?'Du plus récent au plus ancien':'Le premier événement sera enregistré au décrochage.'}</p>
    <ol ref={traceRef}>{[...c.events].reverse().map((e,i)=><li key={e.at+i}><b>{e.action}</b><small>{e.role} · {new Date(e.at).toLocaleTimeString(locale())}</small><details open={e===latest}><summary>Voir la trace</summary><p>{e.detail}</p></details></li>)}</ol>
    {!c.id&&<div className="whatNext"><strong>{useAI?'Four AI handoffs':'Four manual examples'}</strong>{Object.values(agents).map(([name,model])=><div key={name}>{name}<small>{useAI?model:'Manual'}</small></div>)}<p>Le SAV confirme le client. Le technicien valide le travail et la comptabilité vérifie le crédit.</p></div>}
   </section>
  </div>
  <AgentOutput c={c}/>
  <FlowDetails c={c}/>
 </article>
}
