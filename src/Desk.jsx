import {locale,t} from './i18n'
import React,{useEffect,useState} from 'react'
import {Check, ShieldAlert} from 'lucide-react'
import {Indicators} from './Indicators'
import {JourneyCurve} from './JourneyCurve'
import {MoreActions} from './MoreActions'
import {money,stages} from '../stages.js'
import {FlowDetails} from './FlowDetails'
import {StepForm} from './StepForm'
import './cycle.css'

const steps=['Demande','Accord','Organisation','Intervention','Facture','Encaissement']
const groups=['Bons ciblés','Autres visites','Revue SAV','Impayés','À renouveler','Sans proposition','Date à préciser','Déjà proposés']
const help={
 'Bons ciblés':'Lyon · Dépannages résolus, hors contrat identifié, sans facture retrouvée à 42 jours. Le tarif théorique reste à vérifier.',
 'Revue SAV':'Pièce à commander, devis à faire, intervention non résolue ou durée ou résultat à confirmer. Le SAV vérifie la suite avant toute facturation.',
 'Autres visites':'Visites résolues sans référence directe de facture. Contrôler les prestations incluses, les forfaits et les factures groupées avant toute émission.',
 'Impayés':'Factures échues dans les exports. Confirmer le solde en banque. Un litige bloque toute relance.',
 'À renouveler':'Contrats à reconduction expresse dans le mois précédant leur échéance ou en retard. Les propositions automatiques apparaissent dans Mes dossiers.',
 'Sans proposition':'Contrats échus depuis décembre 2025, sans offre retrouvée dans la boîte contrats. Vérifier les autres canaux avant de proposer un renouvellement.',
 'Date à préciser':'La date de fin manque dans le contrat actif. Renseigner une échéance vérifiée pour préparer le renouvellement un mois avant.',
 'Déjà proposés':'Une proposition figure dans les courriels sortants de la boîte contrats. Vérifier la réponse avant toute nouvelle démarche.'
}
const fmt=d=>d?new Date(d).toLocaleDateString(locale()):''
const number=n=>(n||0).toLocaleString(locale())
const label=c=>c.blocked?'Suspendu':stages[c.step][0]

function Journey({c,onDemo}){
 const stage=stages[c.step][2]
 const renew=c.origin?.startsWith('ct/')
 const start=renew||c.reopened?0:c.step==='triage'?3:c.origin?.startsWith('debt/')?5:c.origin?4:0
 const names=renew?['Contrat','Proposition','Réponse']:steps
 const current=renew?({renewal:0,offer:1,response:2,closed:3})[c.step]:stage
 const stopped=c.outcome==='Offre refusée'?2:c.outcome==='Sans facturation justifiée'?5:99
 const roles=['SAV','Devis ou contrat','Planning et stock','Technicien','Facturation','Comptabilité']
 return <section className="journey">
   <div className="journeyLabel">{c.id?c.kind+' · '+c.id:'Parcours client'}{c.id&&<b>{label(c)}</b>}{onDemo&&<button className="journeyDemo" onClick={onDemo}>See all 14 steps →</button>}</div>
   <div className="track" style={{'--stage-count':names.length}}>
    <JourneyCurve count={names.length} current={current} start={start} stopped={stopped}/>
    {names.map((name,i)=>{
     const state=i<start||i>=stopped?'outside':i<current?'done':i===current?'here':''
     return <div key={name} className={state} aria-current={state==='here'?'step':undefined}><span>{i+1}{state==='done'&&<i><Check size={12}/></i>}</span>
      <b>{name}</b><small>{i<start?'Hors reprise':i>=stopped?'Sans objet':state==='done'?'Traité':i===current?c.blocked?'Suspendu':stages[c.step][1]:renew?'Contrats':roles[i]}</small></div>
   })}</div>
   {c.id&&!renew&&(!c.origin||c.reopened)&&<div className="fork">{c.cover||'Couverture à vérifier'} ·
    {c.needsQuote==null?'Devis selon besoin':c.needsQuote?'Avec devis':'Sans devis'} ·
    {c.dispute?'Litige en cours':c.result==='À reprendre'?'Reprise technique':c.part?'Pièce · '+c.part:'Suivi de la prestation'}</div>}
   <FlowDetails c={c}/>
 </section>
}

// L’API conserve les codes de prestation et les durées originales.
function readableTitle(title){
 return (title||'').replace(/^(DEP|INS|ENT|MAI)\b/,code=>({DEP:'Dépannage',INS:'Installation',ENT:'Entretien',MAI:'Maintenance'})[code])
 .replace(/(\d+) min\b/,(_,mins)=>mins<60?mins+' min':Math.floor(mins/60)+' h'+(mins%60?' '+String(mins%60).padStart(2,'0'):''))
 .replace(/\bnon_resolu\b/g,'non résolu').replace(/\bresolu\b/g,'résolu').replace(/\bpiece_a_commander\b/g,'pièce à commander').replace(/\bdevis_a_faire\b/g,'devis à faire')
}

function Recovery({desk,group,setGroup,take,busy,search,setSearch,offset,page,who,setRole,auth}){
 const [chosen,select]=useState(null)
 const owner=item=>item.held?'Responsable SAV':item.key.startsWith('ct/')?'Responsable contrats':item.key.startsWith('job/')?'Facturation':'Comptabilité'
 return <section className="workCard recovery">
  <div className="stickyQueue"><div className="queueTabs">{groups.map(g=><button key={g} className={group===g?'marked':''} disabled={busy} onClick={()=>{select(null);setGroup(g)}}>{g} <b>{number(desk.counts[g])}</b></button>)}</div>
  <div className="split"><div><b>{number(desk.matches)} dossiers</b>{!!desk.totals[group]&&<small>File complète · {money(desk.totals[group])} {group==='Impayés'?'TTC':'HT'}</small>}</div>
  <label className="find"><input aria-label="Filtrer la file" placeholder="Référence ou client" value={search} onChange={e=>setSearch(e.target.value)}/></label></div></div>
  <p>{help[group]}</p>
  {group==='Impayés'&&<p><b>{number(desk.noFollow)} sans relance enregistrée · {number(desk.unknown)} suivis inconnus.</b> Priorité aux premiers contacts, par solde décroissant. Les dossiers en cours restent dans Mes dossiers.</p>}
  {group==='Autres visites'&&<p>Cette recherche large inclut les visites contractuelles, les reprises et les bons sans référence commune. Le nombre de lignes ne mesure aucune perte certaine.</p>}

  {desk.items.map(item=><div key={item.key} className="queueRow">
   <div><b>{item.id}</b><small>{item.site} · {item.client} {item.when&&'· '+fmt(item.when)}</small></div>
   <div>{readableTitle(item.title)}<small>{item.anniversary&&'Dernier renouvellement le '+fmt(item.anniversary)+' · vérifier la date de fin'}{item.offered&&'Proposition du '+fmt(item.offered)}</small></div>
   <strong>{item.amount!=null?money(item.amount):'À vérifier'}</strong>
   {group!=='Déjà proposés'&&<button className="ghost" disabled={busy} onClick={()=>select(item.key)}>{group==='Date à préciser'?'Renseigner':'Examiner'}</button>}
   {chosen===item.key&&<form className="caseTake" onSubmit={e=>{e.preventDefault();take(item,Object.fromEntries(new FormData(e.currentTarget)))}}>
     {group==='Date à préciser'&&<FieldDate/>}
     {who===owner(item)?<><span>{owner(item)}</span>
     <button className="primary" disabled={busy}>{busy?'Traitement…':group==='Date à préciser'?'Programmer':item.key.startsWith('ct/')?'Préparer avec l’IA':'Ouvrir le dossier'}</button></>:
     auth.user?<small>Revue réservée au métier {owner(item)}</small>:<button type="button" className="ghost" onClick={()=>setRole(owner(item))}>Déclarer mon métier · {owner(item)}</button>}
   </form>}
  </div>)}
  {!desk.items.length&&<p>Aucun dossier dans cette sélection.</p>}
  {desk.matches>50&&<div className="split"><button disabled={!offset} onClick={()=>page(offset-50)}>Précédent</button><span>{offset+1} – {offset+desk.items.length}</span><button disabled={offset+50>=desk.matches} onClick={()=>page(offset+50)}>Suivant</button></div>}
 </section>
}
function FieldDate(){return <label>Échéance vérifiée <input type="date" name="when" required/></label>}

export function Desk({site,flow,who,setRole,post,token,setBusy,busy,navigate,jump,auth,home}){
 const [desk,setDesk]=useState(),[id,setId]=useState(flow===-1?jump.reference||'':''),[group,groupBy]=useState(jump.group||'Bons ciblés')
 const [search,query]=useState(flow===-2?jump.reference:''),[offset,page]=useState(0),[resources,setResources]=useState({})
 const [message,tell]=useState(''),[error,warn]=useState(''),[tick,refresh]=useState(0),[filter,setFilter]=useState(jump.keyword?'Tous':'Ouverts')
 const [demo,guide]=useState(false)
 const [keyword,setKeyword]=useState(jump.keyword||'')
 const recovery=flow===-2
 const c=id==='new'?{step:'intake'}:desk?.current?.id===id?desk?.current:null
 const request=async(body,signal)=>(await post('cycle',{site,flow:0,...body},signal)).json()
 useEffect(()=>{
   const abort=new AbortController()
   const timer=setTimeout(async()=>{
    try{
      const data=await request({action:'read',id,group,search,offset},abort.signal)
      if(!abort.signal.aborted&&recovery&&search===jump.reference&&search&&!data.matches){
        const found=data.cases.find(x=>x.invoice===search||x.subject.startsWith(search+' · '))
        if(found){select(found.id);return}
        if(group==='Sans proposition'){groupBy('Déjà proposés');return}
      }
      if(!abort.signal.aborted)setDesk(data)
      if(data.current&&['identify','qualify','stock','plan','reserve'].includes(data.current.step)){
        const res=await request({action:'resources',id},abort.signal)
        if(!abort.signal.aborted)setResources(res)
      }
    }catch(e){if(!abort.signal.aborted)warn(e.message)}
   },search?180:0)
   return ()=>{clearTimeout(timer);abort.abort()}
 },[id,site,flow,tick,group,search,offset])
 function select(key){
   if(key===''&&jump.reference&&jump.reference!=='new'){home(-1);return}
   setId(key);setResources({});tell('');warn('');navigate(-1);window.scrollTo(0,0)
 }
 function view(g){
   groupBy(g);page(0);query('');setId('');navigate(-2);warn('');tell('')
 }
 async function lookup(client,equipment){
   try{const r=await request({action:'resources',id,client,equipment});setResources(r);return r}
   catch(e){warn(e.message)}
 }
 async function perform(task){
   if(busy)return
   setBusy(true);warn('');tell('')
   try{await task();refresh(t=>t+1)}
   catch(e){warn(e.message)}
   finally{setBusy(false)}
 }
 async function send(action,form={},key){
   return perform(async()=>{
    const result=await request({action,id,revision:desk.revision,form,key})
    if(result.id){
      setDesk(undefined);select(result.id)
    }else tell('Renouvellement programmé pour le '+fmt(result.scheduled))
   })
 }
 function take(item,form){
   const role=item.held?'Responsable SAV':item.key.startsWith('ct/')?'Responsable contrats':item.key.startsWith('job/')?'Facturation':'Comptabilité'
   if(who!==role){warn('Choisissez le métier « '+role+' » pour prendre ce dossier.');return}
   send(form.when?'expiry':'take',form,item.key)
 }
 const cases=(desk?.cases||[]).filter(x=>(filter==='Tous'||(filter==='Clôturés'?x.step==='closed':filter==='Suspendus'?x.blocked:x.step!=='closed'))&&[x.id,x.client,x.subject,x.invoice].join(' ').toLowerCase().includes(keyword.toLowerCase()))
 const counts=desk?.counts||{}
 return <article className="desk">
   <div className="split deskTop">
     <div><h1>{recovery?'À régulariser':id==='new'?'Nouvelle demande':id?'Dossier client':'De l’appel à l’encaissement'}</h1>
    <p>{recovery?'Contrôler le travail réalisé, les impayés et les échéances.':id?c?.subject||'Enregistrer la demande et désigner le prochain intervenant.':'Suivre chaque intervention jusqu’au règlement du solde.'}</p></div>
     <div className="deskActions">
       <button className="ghost callLaunch" onClick={()=>home(-11)}><span aria-hidden="true">▶</span> Run call demo</button>
       <MoreActions>
       <button className="ghost" onClick={()=>guide(!demo)}>Guide du pilote</button>
       <button className="ghost" onClick={()=>window.open("/presentation.html","_blank","noopener")}>Présentation</button>
       {!auth.user&&<button className="ghost" title="Partager cet espace par lien" aria-label="Partager" onClick={()=>perform(async()=>{await navigator.clipboard.writeText(location.origin+'/#espace='+token);tell('Lien copié. Toute personne disposant de ce lien peut modifier cet espace.')})}>Partager</button>}
       <button className="ghost" disabled={busy} title="Actualiser" aria-label="Actualiser" onClick={()=>{warn('');refresh(t=>t+1)}}>Actualiser</button>
       <button className="ghost" disabled={busy} onClick={()=>home(-10)}>Importer un fichier</button>
       <button className="ghost" onClick={()=>home(-8)}>Journal et mesures</button>
       </MoreActions>
       {id&&!recovery?<button className="ghost" disabled={busy} onClick={()=>select('')}>Retour</button>:<button className="primary" disabled={busy} onClick={()=>select('new')}>Nouvelle demande</button>}
     </div>
   </div>
   {demo&&<Guide view={view} home={home} guide={guide}/>}
   {error&&<div role="alert" className="error"><ShieldAlert size={18}/>{error}<button onClick={()=>{warn('');refresh(t=>t+1)}}>Actualiser</button></div>}
   {message&&<div className="notice" role="status">{message}</div>}
   {!desk?<p role="status">Lecture de l’espace…</p>:recovery?
     <Recovery {...{desk,group,take,busy,search,offset,page,who,setRole,auth}} setGroup={view} setSearch={s=>{query(s);page(0)}}/>:
     id&&c?<><Journey c={c}/>
       {auth.user&&c.id&&c.step!=='closed'&&<div className="assign">
        <b>{c.owner?.name||'À attribuer'} · {stages[c.step][1]}</b>
        {(auth.user.admin||auth.user.role===stages[c.step][1])&&<select aria-label="Responsable du dossier" value={c.owner?.login||''} onChange={e=>{const login=e.target.value;perform(async()=>{await request({action:'assign',id,revision:desk.revision,login})})}} disabled={busy}>
          <option value="" disabled>Attribuer à…</option>
          {auth.members.filter(m=>m.role===stages[c.step][1]&&(!m.tech||m.tech===c.tech)).map(m=><option key={m.login} value={m.login}>{m.name}</option>)}
        </select>}
        {auth.user.admin&&<button className="link" onClick={()=>home(-9)}>Gérer l’équipe</button>}
       </div>}
       <div className="caseGrid">
       <StepForm key={id+desk.revision} {...{c,site,who,setRole,busy,send,resources,lookup,post,auth}} credits={desk.credits}/>
       {id==='new'?<section className="workCard"><h2>Parcours prévu</h2><p>Le SAV confirme le client et le contrat. Le chef technique vérifie le diagnostic proposé par l’IA.</p>
         <p>Un devis est obligatoire en installation. Une reprise conserve les visites précédentes. Une prestation couverte peut être clôturée avec justificatif.</p><p>Le règlement est confirmé par la comptabilité sur justificatif bancaire.</p></section>:
       <section className="workCard"><h2>Historique</h2><p>{c.site} · {c.client} · {c.equipment||c.source} {c.tech&&' · '+c.tech}</p>
         <div className="events">{[...c.events].reverse().map((e,i)=><div key={i} className={e.role.startsWith('gpt-')?'agentEvent':''}><small>{new Date(e.at).toLocaleString(locale())} · {e.role}{e.actor&&e.actor!==e.role?' · '+e.actor:''}</small><b>{e.action}</b><p>{e.detail}</p></div>)}</div></section>}
     </div></>:id?<p>Dossier indisponible. Actualisez la sélection.</p>:<>
      <Indicators desk={desk} site={site} view={view}/>
      {site==='Ensemble'&&<div className="proofLinks" role="navigation" aria-label="Explore case evidence">
       <span>Explore the data</span>
       <a href="/#billing-check">Visit to verify</a>
       <a href="/#disputed-invoice">Disputed invoice</a>
       <a href="/#renewal-check">Missed renewal</a>
       <a href="/architecture.html">AI architecture ↗</a>
       <a href="/presentation.html#pilot">Pilot pricing ↗</a>
      </div>}
      <Journey c={{step:'intake'}} onDemo={()=>home(-11)}/>
      <section className="workCard">
       <div className="split"><h2>Mes dossiers</h2><label className="find"><input placeholder="Client, facture ou dossier" value={keyword} onChange={e=>setKeyword(e.target.value)}/></label></div>
       <div className="queueTabs">{['Ouverts','Suspendus','Clôturés','Tous'].map(f=><button className={f===filter?'marked':''} key={f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
       {cases.map(x=><button className="caseLine" key={x.id} onClick={()=>select(x.id)}><span><b>{x.subject}</b><small>{x.id} · {x.site} · {x.client} · {fmt(x.updated)}</small></span><span>{label(x)}<small>{x.step==='closed'?money(x.paid)+' TTC reçus':x.owner?.name||stages[x.step][1]}</small></span></button>)}
       {!cases.length&&<div className="none">{desk.cases.length?'Aucun dossier pour cette sélection.':'Commencez par un appel ou reprenez une visite à vérifier.'}<button onClick={()=>view('Bons ciblés')}>Explorer les dossiers à régulariser </button></div>}
       <div className="kpis"><span>À facturer <b>{desk.pending}</b></span><span>Facturé HT <b>{money(desk.invoiced)}</b></span><span>Encaissé TTC <b>{money(desk.collected)}</b></span><span>Marge directe à la clôture <b>{money(desk.margins)}</b></span></div>
      </section>
      {(desk.meanDelay!=null||desk.renewed>0)&&<p>{desk.meanDelay!=null&&'Délai moyen de la saisie à la clôture des appels réglés · '+desk.meanDelay+' min. '}Contrats signés · {money(desk.renewed)} HT/an</p>}
      <button className="future" onClick={()=>view(counts['À renouveler']?'À renouveler':'Date à préciser')}>{desk.planned} programmé(s) · {counts['À renouveler']||0} à préparer · {counts['Date à préciser']||0} échéances à préciser</button>
     </>}
 </article>
}

function Guide({view,home,guide}){
 function go(fn){guide(false);fn()}
 return <section className="workCard guide">
  <div className="split"><h2>Pourquoi Brévane perd de l’argent</h2><button onClick={()=>guide(false)}>Fermer</button></div>
  <p>Une visite terminée peut rester sans facture, une échéance sans suivi et un contrat sans proposition. À effectif constant, l’équipe doit savoir qui reprend chaque dossier et sur quelle preuve le clôturer.</p>
  <div className="queueTabs">
   <button onClick={()=>go(()=>home(-11))}>Suivre un appel</button>
   <button onClick={()=>go(()=>view('Bons ciblés'))}>Contrôler un bon</button>
   <button onClick={()=>go(()=>view('Impayés'))}>Rédiger une relance</button>
   <button onClick={()=>go(()=>view('Sans proposition'))}>Préparer une offre</button>
  </div>
  <p>Pour suivre le dépannage, ouvrez une demande, sélectionnez le métier indiqué et utilisez les références de votre dossier. Chaque décision alimente le journal. Le magasin réserve la pièce, le technicien documente son passage, la facturation vérifie le bon puis la comptabilité confirme chaque crédit bancaire.</p>
  <p>Pour tester les exports du cas, examinez le bon LY25-6159 à Lyon ou recherchez LY-F2026-00910 dans les impayés. Cette facture impose une revue SAV avant relance. Les brouillons restent dans l’espace.</p>
  <p>La file des contrats croise les renouvellements et les courriels sortants. Pour chaque échéance confirmée, la préparation démarre un mois avant le terme. Les montants des dossiers ouverts restent distincts des versements confirmés.</p>
  <a className="pitchLink" href="/presentation.html#pilot" target="_blank" rel="noreferrer">€1,200 initial review · €4,800 pilot cap, excl. VAT →</a>
  <p>Objectif de poursuite : couvrir le coût du pilote et le temps interne par la marge supplémentaire et les coûts évités constatés. Comparer les périodes à charge équivalente. Le recouvrement améliore la trésorerie et se mesure séparément.</p>
 </section>
}
