import {locale,t} from './i18n'
import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Activity, Check, X, LoaderCircle, PauseCircle, TriangleAlert, CheckCircle2} from 'lucide-react'
import {MoreActions} from './MoreActions'
import {catalog,groups} from '../catalog.js'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './style.css'
import {Suite} from './Suite'
import {FlowDetails} from './FlowDetails'
import './theme.css'
const session={login:''}

type Gate={phase:string;role:string;question:string}
type Row={options?:string[];candidate?:string;tech?:string;id:string;site:string;label:string;value:string;detail:string;action:string;time?:string;blocked?:boolean;collision?:boolean;ref?:string;here?:number;away?:number;kit?:number;gates?:Gate[];terrain?:boolean;held?:boolean}
type Step={title:string;text:string;time:number;ok?:boolean}
type Review={phase:string;choice:string;created:number}
type Run={id:string;steps:Step[];item:string;reviews:Review[];gates?:Gate[];ai:{model:string;tokens:number;message:string}}
type Report={rows:Row[];archive?:Row[];metrics:[string,string|number][];files:{file:string;rows:number;sha:string}[];url:string;a:string;b:string}
type Hist={id:string;created:number}
const time=(n:number)=>new Date(n).toLocaleTimeString(locale())
const stamp=(n:number)=>new Date(n).toLocaleDateString(locale())+' · '+time(n)
const shared=location.hash.match(/espace=([a-f0-9]{64})/)?.[1]
if(shared){localStorage.setItem('brevane-workspace',shared);history.replaceState(null,'',location.pathname)}
const token=localStorage.getItem('brevane-workspace')||Array.from(crypto.getRandomValues(new Uint8Array(32))).map(b=>b.toString(16).padStart(2,'0')).join('')
localStorage.setItem('brevane-workspace',token)
const roles=['Planificateur','Magasinier','Chef technique','Administration des ventes','Responsable contrats','Facturation','Responsable SAV','Comptabilité','Achats','Direction','Technicien']
let role=localStorage.getItem('brevane-role')||''
type Imp={id:string;at:number;role?:string;name:string;label:string;rows:number;added:number;changed:number;removed:number;unchanged:number;rejected:number;errors:{line:number;reason:string}[];flows:{flow:number;name:string;before:[string,string|number][];after:[string,string|number][]}[];ai:{message?:string;error?:string;model?:string}}
type Entry={at:number;role?:string;kind:string;text:string}
type Measure={flow:number;name:string;accepted:number;refused:number;amounts:Record<string,number>;median:number|null}
const euro=(n:number)=>(n/100).toLocaleString(locale(),{style:'currency',currency:'EUR'})
async function post(path:string,body:object,signal?:AbortSignal){
 const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','x-workspace':token,'x-member':session.login},body:JSON.stringify({...body,role:role||undefined}),signal})
 if(!res.ok)throw Error((await res.json()).error||'Service indisponible.')
 return res
}
function App(){
 return <Suite {...{post,token,Board,session}} updateRole={(next:string)=>{role=next}}/>
}
function Board({site,flow,busy,B,who,home,me}:{me?:any;site:string;flow:number;busy:boolean;B:(v:boolean)=>void;who:string;home:(target:number,reference:string,group:string,options?:{demo:boolean})=>void}){
 const meta=catalog[flow]
 const [report,R]=useState<Report>(),[history,H]=useState<Hist[]>([]),[run,U]=useState<Run>(),[steps,T]=useState<Step[]>([]),[selected,A]=useState(''),[error,E]=useState(''),[modal,D]=useState(''),[query,Q]=useState(''),[filter,L]=useState('Tous'),[limit,N]=useState(12),[running,G]=useState(false),[baseline,Z]=useState<[string,string|number][]|null>(null),[notes,O]=useState<string[]>([]),[imp,I]=useState<Imp>(),[journal,J]=useState<{log:Entry[];imports:Imp[];measures:Measure[];formats:string[]}>(),[pick,P]=useState('')
 const rows=report?.rows||[]
 const active=rows.find(r=>r.id===selected)
 const current=run?.item===selected?run:undefined
 const shown=running||error?steps:current?.steps||[]
 const reviews=current?.reviews||[]
 const gates:Gate[]=current?.gates||active?.gates||[{phase:'review',role:String(meta.role),question:'Retenir cette proposition pour revue métier ?'}]
 const refused=reviews.find(r=>r.choice==='no')
 const next=gates.find(g=>!reviews.some(r=>r.phase===g.phase))
 const closed=!!refused||(!!current&&!next)
 const accepted=closed&&!refused
 const role=next?.role||String(meta.role),mine=who===role
 const refusedBy=refused&&gates.find(g=>g.phase===refused.phase)?.role
 const filtered=rows.filter(r=>(filter==='Tous'||(filter==='Conflits'?r.collision:filter==='Remplaçants'?!!(r as any).candidate:filter==='Stock local'?r.blocked&&Number(r.here)>0:r.blocked))&&Object.values(r).join(' ').toLowerCase().includes(query.toLowerCase()))
 function restore(data:{report:Report;last?:Run;history:Hist[];baseline?:[string,string|number][]|null}){
   R(data.report);Z(data.baseline||null);H(data.history);U(data.last);T([]);A(data.report.rows.find(r=>r.id===data.last?.item)?.id||data.report.rows[0]?.id||'');Q('');L('Tous');D('');E('')
 }
 useEffect(()=>{
   const abort=new AbortController()
   post('data',{site,flow},abort.signal).then(r=>r.json()).then(restore).catch(e=>{if(!abort.signal.aborted)E(e.message)})
   return ()=>abort.abort()
 },[])
 async function execute(){
   if(!active)return
   E('');G(true);B(true);U(undefined);T([])
   try{
    const res=await post('run',{flow,site,item:selected})
    const reader=res.body!.pipeThrough(new TextDecoderStream()).getReader()
    let buffer='',complete=false
    while(true){
     const {value,done}=await reader.read()
     if(done)break
     buffer+=value
     const lines=buffer.split('\n');buffer=lines.pop()!
     for(const line of lines){
       const event=JSON.parse(line)
       if(event.error)throw Error(event.error)
       if(event.steps)T(event.steps)
       if(event.last){
         const last=event.last as Run
         U(last);T(last.steps);H(old=>[{id:last.id,created:last.steps.at(-1)!.time},...old].slice(0,20));complete=true
       }
     }
    }
    if(!complete)throw Error('Flux interrompu. Consultez l’historique avant de réessayer.')
   }catch(e){E((e as Error).message)}finally{B(false);G(false)}
 }
 async function review(choice:string){
   if(!current)return
   B(true)
   try{
    const out=await (await post('review',{flow,site,item:selected,run:current.id,phase:next?.phase,choice})).json()
    U({...current,reviews:out.reviews});E('');O(out.notes||[])
    if(out.notes?.length){const data=await (await post('data',{flow,site})).json();R(data.report);Z(data.baseline||null)}
   }catch(e){E((e as Error).message)}finally{B(false)}
 }
 async function plan(body:object){
   B(true)
   try{const out=await (await post('plan',{flow,site,item:selected,...body})).json();R(out.report);Z(out.baseline);O(out.notes);E('')}catch(e){E((e as Error).message)}finally{B(false)}
 }
 async function upload(file?:File){
   if(!file)return
   if(file.size>1000000){E('Fichier trop lourd (1 Mo maximum).');return}
   B(true);I(undefined)
   try{const out=await (await post('import',{flow,site,name:file.name,text:await file.text()})).json();I(out);E('');const data=await (await post('data',{flow,site})).json();R(data.report);Z(data.baseline||null)}
   catch(e){E((e as Error).message);D('')}finally{B(false)}
 }
 async function openJournal(){
   D('journal')
   try{J(await (await post('journal',{flow,site})).json())}catch(e){E((e as Error).message)}
 }
 function share(){
   const link=location.origin+'/#espace='+token
   navigator.clipboard?.writeText(link).then(()=>O(['Lien de l’espace copié. Toute personne qui l’ouvre voit cet historique et peut décider selon le métier qu’elle déclare.']),()=>O(['Lien de l’espace : '+link]))
 }
 async function recall(id:string){
   B(true)
   try{restore(await (await post('data',{flow,site,run:id})).json())}catch(e){D('');E((e as Error).message)}finally{B(false)}
 }
 const steps0=meta.stages as string[]
 const machine=['Données','Périmètre · '+meta.group,...steps0,'Conseil IA']
 const names=[...machine,...gates.map(g=>g.role)]
 const hints=['GitHub officiel',String(report?.a||meta.name),...steps0,'Proposer la suite',...gates.map(g=>g.question)]
 const state=error?'Interrompu':running?'En cours':closed?accepted?'Validé':'Refusé':current?'À valider':'Prêt à lancer'
 const detail=Number(modal)
 const proof=shown[detail]
 return <React.Fragment><article>
 <div className="title"><div><h1>{meta.name}</h1><p>{meta.goal}</p></div><div className="buttons">
 <button className="ghost" onClick={()=>home(-1,"","",{demo:true})}>Démo</button>
 <MoreActions><button className="ghost" title="Importer un fichier" disabled={busy} onClick={()=>{I(undefined);D('import')}}><span>Importer</span></button>
 <button className="ghost" title="Journal et mesures de l’espace" onClick={openJournal}><span>Journal</span></button>
 {!me&&<button className="ghost" title="Partager l’espace" onClick={share}><span>Partager</span></button>}
 <button className="ghost" title="Offre pilote" onClick={()=>D('offer')}><span>Offre pilote</span></button>
 <button className="ghost" title="Historique" disabled={busy} onClick={()=>D('history')}><span>Historique</span></button>
 </MoreActions><button className="primary" disabled={!active||busy} onClick={execute}>{running&&<LoaderCircle className="spin" size={18}/>}{running?'Exécution…':'Exécuter le flux'}</button></div></div>
 {notes.length>0&&<div className="notice" role="status"><CheckCircle2 size={18}/><div>{notes.map(n=><p key={n}>{n}</p>)}</div><button onClick={()=>O([])}>OK</button></div>}
 {error&&<div role="alert" className="error"><TriangleAlert size={18}/>{error}<button onClick={()=>location.reload()}>Recharger</button></div>}
 <div className="panel map">
 <div className="toolbar"><h3>Flux de travail</h3><span className={'status '+(error||closed&&!accepted?'red':current&&!closed?'amber':'')}>{running?<Activity/>:closed&&accepted?<CheckCircle2/>:current&&!closed?<PauseCircle/>:null}{state}</span>
 <span className="count" aria-live="polite">{shown.length+reviews.length} / {names.length} étapes</span><button className="source" onClick={()=>D('source')}>Sources</button></div>
 <div className="scroll"><div className={'pipe'+(running?' live':'')}>
 {names.map((name,i)=>{
   const gate=i>=machine.length?gates[i-machine.length]:undefined
   const decision=gate&&reviews.find(r=>r.phase===gate.phase)
   const done=gate?!!decision:!!shown[i],live=running&&shown.length===i,warn=!gate&&shown[i]?.ok===false
   const no=decision?.choice==='no',waiting=!!gate&&!!current&&!closed&&next?.phase===gate.phase
   const label=gate?(decision?(no?'Refus':'Accord')+' · '+time(decision.created):waiting?'En attente':gate.question):shown[i]?.text||hints[i]
   return <button key={i} onClick={()=>D(String(i))} className={'node'+(gate?' gate':'')+(done?' done':'')+(warn?' warn':'')+(no?' no':'')+(live?' now':'')+(waiting?' wait':'')} title={label}>
    <span className="tile">{i+1}{done?<i>{no?<X/>:warn?<TriangleAlert/>:<Check/>}</i>:live?<i><LoaderCircle className="spin"/></i>:null}</span>
    <strong>{name}</strong>{(done||waiting||live)&&<small>{i===machine.length-1&&done?'Avis enregistré':label}</small>}
    {gate&&current&&<em>{i===names.length-1?'Oui → validé':'Oui → suite'} · Non → bloqué</em>}
   </button>
 })}
 </div></div>
 <div className="trace"><b>{running?'En cours':current?'Exécution':'Sélection'}</b><span>{running?(shown.at(-1)?.text||'Vérification de la source…'):current?stamp(current.steps.at(-1)!.time)+' · '+current.item+' · '+state:active?active.id+' · '+active.site+' · '+active.label:report?'Aucun dossier sur ce périmètre':'Chargement…'}</span>
 {shown.length>0&&<button onClick={()=>D('trace')}>Détail des étapes</button>}</div>
 </div>
 <FlowDetails key={selected} board={{names,shown,gates,reviews,active,current,notes,meta,hints,running,closed,accepted,flow,error}}/>
 <div className="metrics">{report?.metrics.map(([k,v],i)=><button key={k} className={filter===k?'focus':''} disabled={busy} onClick={()=>L(i===0||flow!==0?'Tous':k)}><small>{k}</small><b>{typeof v==='number'?v.toLocaleString(locale()):v}</b>{baseline&&String(baseline[i]?.[1])!==String(v)&&<em className="delta">exports : {typeof baseline[i][1]==='number'?baseline[i][1].toLocaleString(locale()):baseline[i][1]}</em>}</button>)}</div>
 {flow===8&&<div className="claimArchive">{['Refusées','Acceptées'].map(group=>{
   const archived=report?.archive?.filter(r=>r.label.startsWith(group==='Refusées'?'refus':'accept'))||[]
   return <details key={group}><summary>{group} · {archived.length}</summary>
   {archived.map(r=><p key={r.id}><b>{r.id} · {r.label}</b> · {r.value}<small>{r.site} · {r.detail}</small></p>)}</details>
 })}</div>}
 <div className="lower">
 <div className="panel results"><div className="head"><h3>{flow===0?'Interventions':'Dossiers'} <em>{filtered.length}</em></h3>
 <label><input aria-label="Rechercher un dossier" placeholder="Rechercher…" value={query} onChange={e=>{Q(e.target.value);N(12)}}/></label></div>
 {flow===0&&<div className="filters">{['Tous','Conflits','Remplaçants','Attentes','Stock local'].map(f=><button key={f} onClick={()=>L(f)} className={filter===f?'on':''}>{f}</button>)}</div>}
 <div className="table"><div className="tr th"><span>Dossier</span><span>{flow<2?'Ressource':'Référence'}</span><span>État</span></div>
 {filtered.slice(0,limit).map(r=><button className={'tr '+(selected===r.id?'selected':'')} key={r.id} disabled={busy} onClick={()=>{A(r.id);E('');T([])}}>
 <span><b>{r.id}</b><small>{r.site}{r.time?' · '+r.time:''}</small></span><span>{r.value}</span><span><mark className={r.collision?'red':r.blocked?'amber':''}>{r.label}</mark></span></button>)}
 {!filtered.length&&<p className="empty">{!report?'Lecture des exports…':(flow===5||flow===6)&&site==='Paris'?'Cette règle de rapprochement ne trouve des dossiers qu’à Lyon.':'Aucun dossier trouvé.'}</p>}
 {filtered.length>limit&&<button className="more" onClick={()=>N(limit+40)}>Afficher la suite </button>}</div>
 </div>
 {active&&<section className="panel case">
 <h3> {active.id}</h3>
 <p>{active.detail}</p>
 {[4,5,7].includes(flow)&&<button disabled={busy} className="primary" onClick={()=>home(-2,active.id,flow===4?'Sans proposition':flow===5?'Bons ciblés':'Impayés')}>Suivre ce dossier </button>}
 {active.ref&&<div className="part"><b> {active.ref}</b><div>{active.site} <strong>{active.here??'?'}</strong> · {active.site==='Paris'?'Lyon':'Paris'} <strong>{active.away??'?'}</strong>{active.kit!==undefined?' · Véhicule '+active.kit:''}</div><small>Quantités déclarées, à confirmer sur place</small></div>}
 {flow===0&&<div className="edit"><b> Modifier le planning</b>
 {active.options?.length?<div className="buttons"><select aria-label="Technicien" value={pick} onChange={e=>P(e.target.value)}><option value="">{active.tech} · choisir un remplaçant libre</option>{active.options.map(t=><option key={t} value={t}>{t}{t===active.candidate?' · proposé':''}</option>)}</select>
 <button className="ghost" disabled={busy||!pick||who!=='Planificateur'} onClick={()=>plan({tech:pick.split(' ')[0]})}>Réaffecter</button></div>:<small>Aucun collègue du même poste libre sur ce créneau.</small>}
 {active.blocked&&<button className="ghost" disabled={busy||who!=='Magasinier'} onClick={()=>plan({reserve:true})}>Réserver la pièce {active.ref}</button>}
 <small>Réaffecter : rôle Planificateur. Réserver : rôle Magasinier. Le changement s’applique à tous les flux de l’espace.</small></div>}
 {current&&!refused&&<p><b>Action proposée</b> · {active.action}</p>}
 <div className="advice"><b>{current?'Avis IA · '+current.ai.model.split('-202')[0]:'Action proposée'}</b><p>{refused?'Proposition bloquée par '+refusedBy+'. Corriger la cause puis relancer une analyse.':current?.ai.message||active.action}</p></div>
 {refused&&<div className="decision"><b>{meta.role}</b><p>{refusedBy} a refusé. Après correction (recomptage, réception, litige levé), relancer l’analyse crée une nouvelle exécution. Le refus reste dans l’historique.</p>
 <div className="buttons"><button disabled={busy} className="ghost" onClick={execute}>Relancer après correction</button></div></div>}
 {current&&!closed&&next&&<div className="decision"><b>{role}</b><p>{next.question}</p>
 <div className="buttons"><button disabled={busy||!mine} className="yes" onClick={()=>review('yes')}><Check size={16}/>{next.phase==='review'?'Valider':'Confirmer'}</button><button disabled={busy||!mine} className="ghost" onClick={()=>review('no')}><X size={16}/>Refuser</button></div>
 {!mine&&<small>Choisissez le métier « {role} » en haut de page pour décider.</small>}</div>}
 {current&&reviews.map(r=><p key={r.phase} className="audit">{gates.find(g=>g.phase===r.phase)?.role||r.phase} · {r.choice==='yes'?'Accord':'Refus'} · {time(r.created)}</p>)}
 {!current&&<button className="wide" disabled={busy} onClick={execute}>Analyser ce dossier</button>}
 <small>Décisions partagées dans l’espace. Aucun envoi ni changement dans les logiciels métier.</small>
 </section>}
 </div>
 </article>
 {modal&&<div className="overlay" onClick={()=>D('')}><section className="dialog" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
 <button className="close" aria-label="Fermer" onClick={()=>D('')}><X size={20}/></button>
 <h2>{modal==='import'?'Importer un export':modal==='journal'?'Journal et mesures de l’espace':modal==='offer'?'Projet de contrat · pilote de six semaines':modal==='history'?'Historique · '+site:modal==='source'?'Sources officielles':modal==='trace'?'Journal du flux':names[detail]}</h2>
 {modal==='import'?<>
 <p>Déposez un CSV au format officiel des interventions réalisées ou planifiées, stocks, devis, contrats, garanties ou factures Sage et EBP. Chaque ligne est contrôlée et rapprochée par identifiant. Le journal conserve le résultat et l’analyse IA.</p>
 <label className="file"><input type="file" accept=".csv,text/csv" disabled={busy} onChange={e=>upload(e.target.files?.[0])}/>{busy?'Analyse en cours…':'Choisir un fichier CSV'}</label>
 {imp&&<ImportView imp={imp}/>}</>:modal==='journal'?<>
 {!journal?<p>Chargement…</p>:<>
 <h3>Mesures</h3>
 <p>Uniquement à partir des décisions enregistrées : dossiers validés ou refusés, montants des exports concernés, délai entre l’analyse et la décision finale. Ce ne sont pas des gains encaissés.</p>
 {!journal.measures.length&&<p>Aucune décision finale pour l’instant.</p>}
 {journal.measures.map(m=><div className="line" key={m.flow}><span>{m.name} · {m.accepted} validé(s), {m.refused} refusé(s){m.median!==null?' · délai médian '+Math.round(m.median/1000)+' s':''}</span><b>{Object.entries(m.amounts).map(([u,n])=>euro(n)+' '+u).join(' · ')||'—'}</b></div>)}
 <h3>Imports</h3>
 {!journal.imports.length&&<p>Aucun fichier importé.</p>}
 {journal.imports.map(x=><details key={x.id}><summary>{stamp(x.at)} · {x.label} · {x.name}{x.role?' · '+x.role:''}</summary><ImportView imp={x}/></details>)}
 <h3>Actions</h3>
 {!journal.log.length&&<p>Aucune action enregistrée.</p>}
 {journal.log.map((e,i)=><p className="audit" key={i}>{stamp(e.at)} · {e.role||'rôle non déclaré'} · {e.text}</p>)}</>}</>:modal==='offer'?<>
 <p><b>Proposition commerciale à valider par le binôme.</b> Prix hors taxes fixé par l’équipe. Il ne provient ni du jeu Brévane ni d’un fournisseur.</p>
 {[['Mise en correspondance des exports et droits','1 200 €'],['Planning, stock et contrôle des doubles affectations','1 600 €'],['Vérification des contrats et dossiers de facturation','1 200 €'],['Formation et revue de fin de pilote','500 €'],['Enveloppe maximale hébergement, stockage et IA','300 €'],['Plafond du pilote','4 800 € HT']].map(([k,v])=><div className="line" key={k}><span>{k}</span><b>{v}</b></div>)}
 <p>Une agence, six semaines. Option après pilote sur accord exprès : 350 € HT par mois, dont 100 € de consommation plafonnée. Raccordements directs à Sage et EBP, autres métiers et déplacements chiffrés à part.</p>
 <p>Critère de poursuite : sur une période comparable, au moins 4 800 € de contribution additionnelle et de dépenses évitées, constatés et non projetés. Aucun gain n’est garanti. Les dépenses importantes restent soumises à l’accord de l’administratrice.</p></>:modal==='history'?<>{!history.length&&<p>Aucune exécution enregistrée pour cette sélection.</p>}{history.map(h=><button className="line" key={h.id} disabled={busy} onClick={()=>recall(h.id)}>{stamp(h.created)} · {h.id.slice(0,8)}</button>)}</>:modal==='source'?<>
 <p>Situation au 30 novembre 2026. Planning du 1ᵉʳ au 5 décembre. Instantané des exports Brévane, sans synchronisation avec les logiciels métier.</p>
 {report?.files.map(f=><a target="_blank" rel="noreferrer" className="line" href={report.url+f.file} key={f.file}>{f.file} · {f.rows.toLocaleString(locale())} lignes </a>)}</>:modal==='trace'?<>
 {shown.map(s=><div key={s.title} className="log"><b>{s.ok===false?'⚠':'✓'} {s.title} · {time(s.time)}</b><p>{s.text}</p></div>)}
 {reviews.map(r=><p key={r.phase}>{gates.find(g=>g.phase===r.phase)?.role||r.phase} · {r.choice==='yes'?'Accord':'Refus'} · {time(r.created)}</p>)}
 {!closed&&<p>{error|| (running?'En cours…':'Validation attendue · '+role)}</p>}</>:<>
 <b>{proof?(proof.ok===false?'⚠ Point à vérifier · ':'✓ Terminé · ')+time(proof.time):detail>=machine.length?state:'À exécuter'}</b><p>{proof?.text||hints[detail]}</p>
 {detail>=machine.length&&<p>Validations dans l’ordre : {gates.map(g=>g.role).join(' puis ')}. Un refus bloque la proposition.</p>}
 {detail===machine.length-1&&current&&<small>{current.ai.model} · {current.ai.tokens} jetons</small>}
 {detail===0&&<button className="ghost" onClick={()=>D('source')}>Voir les exports</button>}</>}
 </section></div>}
 </React.Fragment>
}
function ImportView({imp}:{imp:Imp}){
 return <div className="import">
 <p><b>{imp.label}</b> · {imp.rows} lignes · {imp.added} ajoutées · {imp.changed} modifiées · {imp.removed} retirées · {imp.unchanged} identiques · {imp.rejected} refusées</p>
 {imp.errors.map(e=><p key={e.line} className="audit">Ligne {e.line} refusée : {e.reason}</p>)}
 {imp.flows.map(f=><div key={f.flow}><b>{f.name}</b>{f.after.map(([k,v],i)=><div className="line" key={k}><span>{k}</span><b>{String(f.before[i][1])===String(v)?String(v):f.before[i][1]+' → '+v}</b></div>)}</div>)}
 <div className="advice"><b>Analyse IA{imp.ai.model?' · '+imp.ai.model.split('-202')[0]:''}</b><p>{imp.ai.message||imp.ai.error}</p></div>
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
