import {locale,t} from './i18n'
import React,{useEffect,useRef,useState} from 'react'
import {ArrowRight,ArrowUpRight,Download,FileText,Clock3,ReceiptText,ScanLine,CalendarClock,Plus,ChevronLeft,ChevronRight,ChevronDown,PhoneIncoming,FileClock,Search,Check,X,RefreshCw,Copy,Mail,Printer,LoaderCircle,Sparkles,FileInput,CheckCircle2,AlertCircle,ArrowLeft,ArrowUpDown,SquarePlay,ArrowDownLeft,HardHat,CalendarDays,UserRound,ShieldAlert} from 'lucide-react'
import {money,today,branches,stages} from '../stages.js'
import {FlowDetails} from './FlowDetails'
const views={[-3]:'home',[-4]:'bills',[-5]:'sales',[-6]:'phone',[-7]:'field',[-8]:'activity',[-10]:'imports'}
const labels={home:'Vue d’ensemble',bills:'État des comptes',sales:'Relance de devis',phone:'Appels et rappels',field:'Espace terrain',activity:'Journal et mesures',imports:'Imports'}
const subs={home:'Priorités commerciales et suivi de la trésorerie',bills:'Factures Sage et EBP au 30 nov. 2026 et mouvements de cet espace',sales:'Devis des douze derniers mois de l’export et offres de cet espace',phone:'Appels manqués sans rappel décroché sous 24 h ni demande identifiée sous 48 h',field:'Passages planifiés dans vos dossiers',activity:'Suivi des décisions enregistrées dans cet espace',imports:'Mettre à jour vos dossiers à partir d’un export CSV'}
const buckets=['1 à 30 jours','31 à 60 jours','61 à 90 jours','Plus de 90 jours']
const tabs={bills:['Échues','À relancer','À échoir','Réglées','Litiges','Acomptes','Toutes'],sales:['À relancer','À envoyer','En attente','Acceptés','Refusés','Tous'],phone:['À rappeler','À identifier','En dossier','Traités','Tous']}
const fmt=n=>Number(n||0).toLocaleString(locale())
const wholeEuros=new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR',maximumFractionDigits:0,minimumFractionDigits:0})
const num=n=>wholeEuros.format(n/100)
const date=d=>d?d.slice(0,10).split('-').reverse().join('/'):'—'
const short=d=>d?new Date(d.slice(0,10)+'T12:00:00').toLocaleDateString(locale(),{day:'numeric',month:'short',year:'numeric'}):'—'
const filterFor=(view,jump)=>jump.group||tabs[view]?.[0]||''
const roleNames={phone:'Responsable SAV',sales:'Administration des ventes',bills:'Comptabilité'}
const agency=s=>s==='Ensemble'?'Paris et Lyon':s
const wrap=(v)=>'"'+String(v??'').replace(/^[\s]*[=@+\-]/,"'$&").replaceAll('"','""')+'"'
function download(name,blob){
 const url=URL.createObjectURL(blob),link=document.createElement('a')
 link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function csv(name,lines){download(name+'.csv',new Blob(['\ufeff'+lines.map(r=>r.map(wrap).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))}
const amount=n=>(n/100).toFixed(2).replace('.',',')
const dataOf=e=>{e.preventDefault();return Object.fromEntries(new FormData(e.target))}
export function Transfer({message,subject}){
 const [done,D]=useState('')
 function eml(){
  const head='X-Unsent: 1\r\nSubject: =?UTF-8?B?'+btoa(unescape(encodeURIComponent(subject)))+'?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n'
  download('Brevane-brouillon.eml',new Blob([head+message.replaceAll('\n','\r\n')],{type:'message/rfc822'}))
 }
 return <div className="transfer"><button type="button" className="ghost" onClick={async()=>{try{await navigator.clipboard.writeText(message);D('Copié')}catch{D('Copiez le texte manuellement')}}}>{done||'Copier'}</button>
 <button type="button" className="ghost" onClick={eml}>Brouillon .eml</button>
 <button type="button" className="ghost" onClick={()=>{const w=window.open('','_blank');if(!w){D('Autoriser l’impression');return}w.opener=null;w.document.title=subject;const h=w.document.createElement('h2');h.textContent='Brévane  /  '+subject;const p=w.document.createElement('p');p.style.cssText='white-space:pre-wrap;line-height:1.75';p.textContent=message;w.document.body.style.cssText='margin:10%;font:16px sans-serif';w.document.body.append(h,p);w.print()}}>PDF</button></div>
}

export function Tools({auth,site,flow,post,jump,setBusy,busy,who,setRole,home}){
 const view=views[flow]
 const [filter,F]=useState(filterFor(view,jump)),[search,Q]=useState(jump.reference||''),[offset,P]=useState(0),[bucket,K]=useState(jump.bucket??null),[client,C]=useState(jump.client||'')
 const [data,R]=useState(),[tick,T]=useState(0),[loading,L]=useState(true),[error,E]=useState(''),[note,N]=useState(''),[selected,A]=useState(null)
 const params={action:'work',site,flow:0,view,filter,offset,bucket,client,search}
 const reload=()=>T(v=>v+1)
 const req=async(body,signal)=>(await post('cycle',{...params,...body},signal)).json()
 useEffect(()=>{
   const abort=new AbortController()
   L(true)
   const timer=setTimeout(async()=>{
    try{
     const d=view==='imports'?(await (await post('journal',{site,flow:0},abort.signal)).json()):await req({},abort.signal)
     if(!abort.signal.aborted){R(d);E('')}
    }catch(e){if(!abort.signal.aborted)E(e.message)}
    finally{if(!abort.signal.aborted)L(false)}
   },search?175:0)
   return ()=>{clearTimeout(timer);abort.abort()}
 },[filter,offset,bucket,client,search,tick])
 useEffect(()=>{function esc(e){if(e.key==='Escape'&&!busy)A(null)}window.addEventListener('keydown',esc);return ()=>window.removeEventListener('keydown',esc)},[busy])
 async function perform(task){
  if(busy)return
  E('');N('');setBusy(true)
  try{return await task()}catch(e){E(e.message);return null}finally{setBusy(false)}
 }
 async function operate(op,id,form){
  return perform(async()=>{
   const r=await req({action:'operate',op,id,form,revision:data.revision})
   N(r.text);reload()
   if(r.id)home(-1,r.id)
   else if(!r.draft)A(null)
   return r
  })
 }
 async function exportCsv(){
   await perform(async()=>{
    const rows=[['Facture','Agence','Client','Émise','Échéance','HT','TTC','Solde TTC','Statut','Litige']]
    for(let i=0;i<data.length;i+=2000){
     const result=await req({offset:i,exporting:true})
     if(result.revision!==data.revision)throw Error('Données modifiées, actualiser la liste avant export.')
     rows.push(...result.items.map(r=>[r.id,r.site,r.client,r.issued,r.due,amount(r.net),amount(r.total),amount(r.rest),r.status,r.dispute?'Oui':'']))
    }
    csv('Brevane-factures',rows)
   })
 }
 function show(kind,item){A({kind,item});E('');N('')}
 const filterBy=(name,range=null)=>{P(0);F(name);K(range);E('')}
 const openBill=(r)=>perform(async()=>{
   if(r.caseId)return home(-1,r.caseId)
   const result=await req({action:'take',key:'debt/'+r.id,revision:data.revision})
   home(-1,result.id)
 })
 const common={data,show,home,site,who,auth,post,busy,setRole,perform,operate,reload}
 return <article className="workpage">
  <div className="pageTitle">
   <div><h1>{labels[view]}</h1><p>{subs[view]}</p></div>
   <div className="rowActions">
   {view==='home'&&<><a className="pitchLink" href="/presentation.html#pilot" target="_blank" rel="noreferrer">Pilot pricing</a><button className="ghost" onClick={()=>home(-1,'','',{demo:true})}><SquarePlay size={16}/> Run call demo</button></>}
   {view==='bills'&&<button className="ghost" disabled={busy||loading||!data?.length} onClick={exportCsv}>{busy?'Préparation…':'Exporter'}</button>}
   {view!=='home'&&<button className="ghost" title="Actualiser" aria-label="Actualiser" disabled={busy} onClick={reload}><RefreshCw size={15} className={loading?'spin':''}/></button>}
   {['sales','phone','home'].includes(view)&&<button className="primary" onClick={()=>home(-1,'new')}>Nouvelle demande</button>}
   {view==='bills'&&<button className="primary" onClick={()=>home(-10)}>Importer</button>}
   </div>
  </div>
  {error&&!selected&&<div className="error">{error}<button onClick={reload}>Réessayer</button></div>}
  {note&&!selected&&<div className="notice" role="status">{note}</div>}
  {!data?loading?<div className="loading"><LoaderCircle className="spin"/>Ouverture de l’espace…</div>:null:
   view==='home'?<Overview {...common}/>:view==='imports'?<Imports {...common}/>:view==='activity'?<Activity {...common}/>:view==='field'?<Field {...common}/>:<>
    {view==='bills'&&<div className="summaryStrip surface">{['Échues','À échoir','Litiges','Réglées'].map((f,i)=><button onClick={()=>filterBy(f)} key={f}><small>{f} · {fmt(data.counts[f])}</small><strong>{money(data.totals[f]||0)}</strong><small>{i===2?'Incluses dans l’encours':'TTC'}</small></button>)}</div>}
    <section className="surface records">
      <div className="tabs">{tabs[view].map(t=><button key={t} className={filter===t?'current':''} onClick={()=>filterBy(t)}>{t} <small>{fmt(data.counts[t])}</small></button>)}</div>
      <div className="shelf"><label className="finder"><input aria-label="Rechercher" placeholder="Référence, client, objet…" value={search} onChange={e=>{P(0);Q(e.target.value)}}/>{search&&<button aria-label="Effacer" onClick={()=>{Q('');P(0)}}><X size={14}/></button>}</label>
       {view==='bills'&&<select aria-label="Ancienneté du retard" value={bucket??''} onChange={e=>filterBy('Échues',e.target.value===''?null:+e.target.value)}><option value="">Tous les retards</option>{buckets.map((v,i)=><option key={v} value={i}>{v}</option>)}</select>}
       {client&&<button className="chip" onClick={()=>{C('');P(0)}}>Client {client}<X size={14}/></button>}
       <small>{loading?'Actualisation…':fmt(data.length)+' résultats'}</small>
      </div>
      <Rows kind={view} rows={data.items} show={show} pending={loading}/>
      <div className="pager"><span>{data.length?fmt(offset+1)+' – '+fmt(offset+data.items.length)+' sur '+fmt(data.length):'Aucun résultat'}</span>
        <button disabled={!offset||loading} onClick={()=>P(offset-30)}>Précédent</button><button disabled={offset+30>=data.length||loading} onClick={()=>P(offset+30)}>Suivant</button></div>
    </section>
    <p className="footnote">{view==='bills'?'Les factures échues sont calculées au 30 novembre 2026 pour les exports historiques. Les opérations ajoutées utilisent la date du jour. Les règlements importés restent à contrôler.':view==='sales'?'Une offre envoyée sans réponse depuis deux jours est proposée à la relance. Vérifiez sa validité. Après un contact consigné, nouvelle revue à sept jours.':'Aircall · lignes source du 1er décembre 2025 au 30 novembre 2026 et imports. Aucune coordonnée exposée. Un appel ne constitue pas une vente perdue.'}</p>
   </>}
  {selected&&<Drawer key={selected.item.id} {...{...common,...selected,openBill,error,note,close:()=>{A(null);E('')}}}/>}
 </article>
}

function Overview({data:d,show,site,home}){
 const [tab,U]=useState(d.taskCount?'tasks':'bills')
 const due=d.totals['Échues']||0
 const rows=d[tab]||[]
 return <>
  <div className="dashboard">
   <section className="surface balancePanel">
    <div className="blockTitle"><h2>Encours échu</h2><button className="link" onClick={()=>home(-4)}>Voir les factures </button></div>
    <div className="bigNumber">{money(due)} <span>TTC</span></div>
    <p>{fmt(d.counts['Échues'])} factures · {agency(site)}</p>
    <div className="ageBar">{d.age.map((n,i)=>n>0&&<button key={i} style={{width:100*n/due+'%'}} title={buckets[i]+' · '+money(n)} className={'age'+i} onClick={()=>home(-4,'','Échues',{bucket:i})}/>)}</div>
    <div className="ageLegend">{buckets.map((label,i)=><button key={label} onClick={()=>home(-4,'','Échues',{bucket:i})}><span><i className={'age'+i}/>{label}</span><b>{num(d.age[i])}</b></button>)}</div>
   </section>
   <section className="surface priorities">
    <div className="blockTitle"><h2>À traiter</h2><small>{!d.taskCount?'Files de travail':fmt(d.taskCount)+' dossiers ouverts'}</small></div>
    {[['Visites à facturer ?',d.visits,num(d.visitTotal)+' HT à vérifier',()=>home(-2,'','Bons ciblés')],['Devis à relancer',d.sales,'Sans réponse à J+2',()=>home(-5)],['Contrats sans offre',d.contracts,num(d.contractTotal)+' HT / an à vérifier',()=>home(-2,'','Sans proposition')],['Appels à reprendre',d.phone,'Clients identifiés',()=>home(-6)]].map(([name,n,hint,fn])=><button className="taskLink" key={name} onClick={fn}>
     <span>{name}<small>{hint}</small></span><b>{fmt(n)}</b></button>)}
   </section>
  </div>
  <section className="surface records">
   <div className="blockTitle"><h2>Prochaines actions</h2><button className="link" onClick={()=>tab==='bills'?home(-4,'','À relancer'):home({sales:-5,phone:-6,jobs:-2,tasks:-1}[tab])}>Tout voir </button></div>
   <div className="tabs">{[['bills','Factures',d.counts['À relancer']],['jobs','Interventions',d.visits],['sales','Devis',d.sales],['phone','Rappels',d.phone],['tasks','Dossiers',d.taskCount]].map(([key,title,n])=><button className={tab===key?'current':''} key={key} onClick={()=>U(key)}>{title}<small>{fmt(n)}</small></button>)}</div>
   <Rows rows={rows} kind={tab} show={(kind,r)=>kind==='tasks'?home(-1,r.id):kind==='jobs'?home(-2,r.id,'Bons ciblés'):show(kind,r)}/>
   {tab==='bills'&&<small className="recordNote">Premiers contacts à vérifier · zéro relance renseignée, hors litiges, classés par solde.</small>}
  </section>
  <p className="footnote">Situation initiale au 30 novembre 2026 · {agency(site)} · Les montants à vérifier ne sont pas des gains réalisés.</p>
 </>
}

function Rows({kind,rows,show,pending}){
 const titles={bills:['Facture','Client','Échéance','Statut','Montant TTC'],sales:['Devis','Client','Transmission','Statut','Montant HT'],phone:['Appel','Client','Date','Statut','Attente'],tasks:['Dossier','Client','Motif','Étape','Responsable'],jobs:['Intervention','Client','Date','État','Base HT']}
 return <div className="recordsBody">
  <div className="recordRow tableHead">{titles[kind].map(t=><span key={t}>{t}</span>)}<i/></div>
  {rows.map(r=>{
   const bill=kind==='bills',status=r.dispute?'Litige':r.blocked?'Suspendu':r.status||'À vérifier'
   const delay=bill&&status==='Échues'&&r.delay>0
   const positive=['Réglées','Acceptés','Traités','En dossier'].includes(status)
   const text=delay?'Overdue by '+r.delay+(r.delay===1?' day':' days'):({Réglées:'Réglée',Acceptés:'Accepté',Refusés:'Refusé',Traités:'Traité'}[status]||status)
   return <button className="recordRow" key={r.id} disabled={pending} onClick={()=>show(kind,r)}>
    <span><b>{r.id}</b><small>{r.site}</small></span>
    <span>{r.client||'Non identifié'}{kind==='sales'&&<small>{r.label}</small>}</span>
    <span>{kind==='tasks'?r.label:short(r.due||r.sent||r.date||r.when)}</span>
    <span><span className={'pill '+(positive?'good':r.dispute||delay&&r.delay>60||r.blocked?'bad':delay||status==='À relancer'?'warn':'calm')}>{text}</span></span>
    <strong>{kind==='tasks'?r.owner:kind==='phone'?r.wait?r.wait+' s':'—':money(bill?r.rest||r.total:r.price||r.amount)}</strong>

   </button>
  })}
  {!rows.length&&<p className="noRows">{pending?'Actualisation…':'Aucun élément dans cette sélection.'}</p>}
 </div>
}
function Drawer({item:r,kind,close,who,auth,setRole,busy,operate,home,openBill,error,note}){
 const bill=kind==='bills',sales=kind==='sales',phone=kind==='phone'
 const subject=bill?'Payment for invoice '+r.id:'Follow-up on quote '+r.id
 const suggested=sales?'Hello,\n\nHave you had a chance to review quote '+r.id+' for '+t(r.label)+' ('+money(r.price)+' excl. VAT)? We can review the scope or arrange a call to answer any questions.\n\nBrévane Froid & Cuisine':bill?'Hello,\n\nInvoice '+r.id+' was due on '+t(date(r.due))+' and shows '+money(r.rest)+' outstanding including VAT. Could you confirm the expected payment date or let us know if anything needs attention? Please disregard this note if you have already paid.\n\nBrévane Froid & Cuisine':''
 const [draft,D]=useState(r.draft||suggested),[model,M]=useState(r.model),[answer,S]=useState(''),[proof,P]=useState('')
 const role=bill&&r.dispute?'Responsable SAV':roleNames[kind]
 const active=who===role
 const action=(op,form)=>operate(op,r.id,form)
 function row(label,value){return <div className="fact" key={label}><span>{label}</span><b>{value||'—'}</b></div>}
 const kindSelect=<label>Prestation<select name="kind">{branches.map(b=><option key={b} value={b}>{b}</option>)}</select></label>
 return <div className="overlay flyout" onClick={()=>!busy&&close()}>
 <section className="sheet" role="dialog" aria-modal="true" aria-label={r.id} onClick={e=>e.stopPropagation()}>
  <div className="blockTitle"><small>{bill?'Facture':sales?'Devis':'Appel'} · {r.site}</small><button aria-label="Fermer" onClick={close} disabled={busy}><X size={19}/></button></div>
  <h2>{r.id}</h2><p>{r.label} · {r.status}</p>
  {!phone&&<div className="sheetPrice">{money(sales?r.price:r.total)} <small>{sales?'HT':'TTC'}</small></div>}
  {r.client&&<button className="link" onClick={()=>home(-4,'','Toutes',{client:r.client})}>Compte client {r.client} </button>}
  {bill?<>{row('Émission',date(r.issued))}{row('Échéance',date(r.due))}{row('Montant HT',money(r.net))}{row('Solde TTC',money(r.rest))}{row('Intervention',r.job)}{row('Relances de l’export',r.count===''?'Non renseigné':String(r.count))}{r.paid&&row('Dernier versement',date(r.paid))}{(r.mail||r.follow)&&row('Dernier suivi',date(r.follow||r.mail))}{r.contest&&row('Signalement par courriel',date(r.contest))}
   {r.dispute&&<div className="error"><ShieldAlert size={18}/>Relance suspendue. Le SAV doit instruire la contestation ou l’écart de couverture.</div>}
   {r.status==='Échues'&&!r.dispute&&!r.caseId&&<><h3>Proposition avant contrôle</h3><p className="draftText">{suggested}</p><small>Modèle de texte · vérifier le relevé, le dernier contact et les litiges dans le dossier avant tout envoi.</small></>}
   {r.status!=='Échues'&&<small>La date de référence pour l’historique est le 30 novembre 2026. Aucune relance d’une facture non échue ou réglée.</small>}
  </>:sales?<>{row('Demande',date(r.requested))}{row('Transmis',date(r.sent))}{r.next&&row('Prochaine revue',date(r.next))}{r.job&&row('Intervention',r.job)}</>:<>{row('Appel',date(r.date)+' · '+r.date.slice(11,16))}{row('Attente',r.wait?r.wait+' secondes':'—')}{r.proof&&row('Retour',r.proof)}</>}
  <FlowDetails item={r} kind={kind}/>
  {error&&<div role="alert" className="error">{error}</div>}
  {note&&<div className="notice">{note}</div>}
  {r.caseId&&<button className="primary fullButton" onClick={()=>home(-1,r.caseId)}>Voir le dossier </button>}
  {(!r.caseId||sales&&['À envoyer','À relancer'].includes(r.status))&&!(bill&&r.status!=='Échues'||sales&&['Acceptés','Refusés'].includes(r.status)||phone&&r.proof)&&<>
   {active?null:auth.user?<p className="notice">Prochaine action réservée au métier {role}.</p>:<button className="ghost fullButton" onClick={()=>setRole(role)}>Continuer en démo · {role}</button>}
   {bill&&<button className="primary fullButton" disabled={!active||busy} onClick={()=>openBill(r)}>{r.dispute?'Instruire au SAV':'Ouvrir le suivi de paiement'} </button>}
   {phone&&<form className="stack" onSubmit={e=>{const form=dataOf(e);action(e.nativeEvent.submitter.value,form)}}>
    {kindSelect}<label>Résultat du rappel ou demande confirmée<textarea name="proof" maxLength={600} required placeholder="Indiquer le besoin et la suite convenue."/></label>
    <button className="primary" value="phoneOpen" disabled={!active||busy}>Créer le dossier</button>
    <button className="ghost" value="phoneDone" disabled={!active||busy}>Classer avec justificatif</button>
   </form>}
   {sales&&<>
    {r.status==='À relancer'&&<div className="stack">
     <h3>Relance du devis</h3>
     <small>{model?'Rédaction · '+model:'Texte automatique à relire'} · aucun envoi</small>
     <textarea value={draft} rows={8} maxLength={1200} onChange={e=>D(e.target.value)}/>
     <Transfer message={draft} subject={subject}/>
     <button className="primary" disabled={!active||busy} onClick={async()=>{const v=await action('draft');if(v){D(v.draft);M(v.model)}}}>{busy?<LoaderCircle className="spin" size={16}/>:null}Reformuler avec l’IA</button>
    </div>}
    {r.status==='En attente'&&<p>Relance différée. Vérifier la réponse du client avant le prochain contact.</p>}
    <div className="rowActions">
     {r.status==='À envoyer'&&<button className="ghost" disabled={!active||busy} onClick={()=>S('sent')}>Consigner la transmission</button>}
     {r.status==='À relancer'&&<button className="ghost" disabled={!active||busy} onClick={()=>S('follow')}>Consigner une relance</button>}
     {!r.caseId&&r.status!=='À envoyer'&&<><button className="ghost" disabled={!active||busy} onClick={()=>S('yes')}>Accord client</button><button className="ghost" disabled={!active||busy} onClick={()=>S('no')}>Refus</button></>}
    </div>
    {answer&&<form className="stack" onSubmit={e=>action(answer,{...dataOf(e),message:draft})}>
     <label>Justificatif · {{sent:'devis transmis',follow:'relance envoyée hors application',yes:'accord signé',no:'refus client'}[answer]}<textarea name="proof" value={proof} required minLength={3} maxLength={500} onChange={e=>P(e.target.value)}/></label>
     {answer==='yes'&&kindSelect}
     <button className="primary" disabled={!active||busy}>{answer==='yes'?'Créer le dossier accepté':'Enregistrer la décision'}</button>
    </form>}
   </>}
  </>}
  {r.events?.map((e,i)=><div className="eventLine" key={i}><small>{date(e.at)} · {e.actor}</small><b>{e.label}</b><p>{e.detail}</p></div>)}
 </section></div>
}
function Imports({data,post,site,perform,reload,busy,auth}){
 const [result,I]=useState(),input=useRef()
 async function upload(file){
  if(!file)return
  await perform(async()=>{
   if(file.size>1000000)throw Error('Fichier supérieur à 1 Mo.')
   const r=await (await post('import',{site,flow:0,name:file.name,text:await file.text()})).json()
   I(r);reload()
  })
 }
 return <div className="accountGrid">
 <div>
  <section className="surface authForm">
   <h2>Importer un fichier</h2>
   <p>Les colonnes sont rapprochées par leur nom. L’ordre, la casse et les accents peuvent varier. Les lignes en erreur restent hors de l’espace.</p>
   <input type="file" ref={input} accept=".csv,text/csv" hidden onChange={e=>{upload(e.target.files[0]);e.target.value=''}}/>
   <button className="primary" disabled={busy} onClick={()=>input.current.click()}>{busy?<LoaderCircle className="spin" size={16}/>:null}{busy?'Contrôle et analyse…':'Choisir un fichier CSV'}</button>
   <small>UTF-8 · 1 Mo maximum · 5 000 lignes · données de test uniquement</small>
   {result&&<div className="importResult"><h3>{result.label} · {result.name}</h3>
    <p>{result.added} ajouts · {result.changed} corrections · {result.removed} retraits · {result.rejected} rejets</p>
    {result.errors.map(e=><small key={e.line}>Ligne {e.line} · {e.reason}</small>)}
    <p>{result.ai.message||result.ai.error}</p><small>{result.ai.model}</small></div>}
   <h3>Derniers imports</h3>
   {data.imports.map(v=><button key={v.id} className="taskLink" onClick={()=>I(v)}>{v.name}<small>{new Date(v.at).toLocaleDateString(locale())}</small></button>)}
   {!data.imports.length&&<p>Aucun fichier ajouté dans cet espace.</p>}
  </section>
 </div>
 <section className="surface authForm">
  <h2>Modèles à compléter</h2>
  {Object.entries({'Crédits bancaires':['reference','date','montant','facture'],'Appels manqués':['reference','agence','date','client','motif'],'Devis':['devis_id','agence','client_ref','date_demande','date_envoi','origine','objet','montant_ht','statut','date_reponse','redige_par','intervention_liee'],'Stock magasins':['ref','stock_gennevilliers','stock_venissieux','seuil_reappro'],'Factures Paris':['numero','date_facture','client_ref','client_libelle','nature','intervention_id','contrat_id','montant_ht','tva','montant_ttc','date_echeance','date_reglement','nb_relances'],'Factures Lyon':['N° pièce','Date','Code client','Nature','Réf. bon','Total HT','Total TTC','Echéance','Réglée le','Relances']}).map(([name,cols])=><button type="button" className="taskLink" key={name} onClick={()=>csv(name,[cols])}>{name}</button>)}
  <p>Dates au format AAAA-MM-JJ. Utiliser Paris ou Lyon pour les appels, Gennevilliers ou Vénissieux pour les devis. Statuts des devis possibles : a_envoyer, en_attente, sans_reponse, accepte et refuse.</p>
  <p>Crédits bancaires · un crédit positif par ligne, avec une référence unique et le numéro exact de la facture. En équipe, la direction importe, puis la comptabilité rapproche. Aucune connexion directe à la banque.</p>
  <small>Formats pris en charge · {data.formats.join(' · ')}</small>
 </section></div>
}
function Activity({data,who,setRole,auth,busy,operate,home}){
 const settled=data.metrics.filter(r=>r.closed==='Règlement confirmé'&&r.issued)
 const mins=settled.length?Math.round(settled.reduce((s,r)=>s+Date.parse(r.last)-Date.parse(r.first),0)/settled.length/60000):null
 const actual=data.metrics.filter(m=>m.visit&&m.issued)
 const fast=actual.filter(r=>(Date.parse(r.issued)-Date.parse(r.visit))<=86400000).length
 const assistantCount=data.metrics.reduce((n,r)=>n+r.assists,0)
 return <>
 <div className="surface summaryStrip">
  {[[data.metrics.length,'Dossiers créés'],[assistantCount,'Analyses du cycle'],[mins==null?'—':fmt(mins)+' min','Ouverture → règlement'],[fast+' / '+actual.length,'Factures émises à J+1 ou avant']].map(([n,t])=><div key={t}><small>{t}</small><strong>{n}</strong></div>)}
 </div>
 <div className="accountGrid">
  <section className="surface authForm">
   <h2>Historique de l’espace</h2>
   {data.log.slice(0,40).map((e,i)=><div className="eventLine" key={i}><small>{new Date(e.at).toLocaleString(locale())} · {e.actor||e.role}</small><p>{e.text}</p></div>)}
   {!data.log.length&&<p>Les actions de l’équipe seront consignées ici.</p>}
  </section>
  <section className="surface authForm">
   <h2>Comparaison de délai</h2>
   <p>Moyenne entre l’ouverture et la clôture des dossiers facturés et réglés ici. {settled.length} dossier(s) mesuré(s). Une baisse de délai ne chiffre ni le temps de travail économisé ni la rentabilité.</p>
   {data.baseline&&<div className="notice">Référence · {fmt(data.baseline.minutes)} min · {data.baseline.proof}{mins!=null?' · Écart '+fmt(mins-data.baseline.minutes)+' min':''}</div>}
   {who==='Direction'?<form onSubmit={e=>operate('baseline','',dataOf(e))}>
    <label>Délai moyen de référence en minutes<input name="minutes" type="number" min="1" required/></label>
    <label>Période et source comparables<input name="proof" required minLength={3}/></label>
    <button className="ghost" disabled={busy}>Enregistrer la référence</button>
   </form>:!auth.user&&<button className="ghost" onClick={()=>setRole('Direction')}>Renseigner la référence · Direction</button>}
   <button className="ghost" onClick={()=>csv('Brevane-suivi',[['Dossier','Agence','Ouverture','Dernière étape','Émission','Montant reçu TTC','Marge directe HT','Décisions','Analyses'],...data.metrics.map(m=>[m.id,m.agency,m.first,m.last,m.issued,amount(m.paid),m.margin!=null?amount(m.margin):'',m.actions,m.assists])])}>Exporter les mesures</button>
   <h3>Crédits importés · {data.credits.length}</h3>
   {data.credits.slice(0,30).map(c=><button key={c.ref} className="taskLink" onClick={()=>home(-4,c.invoice,'Toutes')}><span>{c.invoice}<small>{date(c.date)} · {c.used?'Rapproché':'À vérifier'}</small></span><b>{money(c.amount)}</b></button>)}
   <button className="link" onClick={()=>home(-10)}>Importer un relevé </button>
  </section>
 </div></>
}
function Field({data,home,auth}){
 const [filter,F]=useState('Tous')
 const items=data.items.filter(r=>filter==='Tous'||r.day===data.day)
 return <section className="surface records">
  <div className="tabs">{['Tous','Aujourd’hui'].map(k=><button className={k===filter?'current':''} onClick={()=>F(k)} key={k}>{k}</button>)}</div>
  {items.map(r=><button className="mission" key={r.id} onClick={()=>home(-1,r.id)}>
   <span><b>{short(r.day)} · {r.slot}</b><small>{r.tech} · {r.site} · {r.client} · {r.asset}</small></span>
   <span>{r.subject}<small>{r.part?(r.part+(r.reserved?' · réservée':' · à réserver')):'Sans pièce'}</small></span>
   <span className="pill calm">{stages[r.step][0]}</span>
  </button>)}
  {!items.length&&<div className="noRows"><h3>Aucun passage dans cette sélection</h3><p>Un dossier affecté au planning apparaît ici jusqu’au contrôle du bon. Le technicien peut dicter son compte rendu à l’étape de visite.</p><button className="ghost" onClick={()=>home(-1)}>Ouvrir les dossiers </button></div>}
 </section>
}
