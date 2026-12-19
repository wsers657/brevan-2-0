import base from './data/base.json' with {type:'json'}
import {merge,analyse} from './engine.js'
import {readDesk,CaseError,execute} from './cycle.js'
import {stages,today,money} from './stages.js'

const cutoff='2026-11-30'
const days=(later,earlier)=>Math.floor((Date.parse(later)-Date.parse(earlier))/86400000)
const plus=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
const guard=(ok,text)=>{if(!ok)throw new CaseError(text)}
const note=value=>{guard(typeof value==='string'&&value.trim().length>=3&&value.length<=1200,'Préciser le justificatif ou le texte.');return value.trim()}
const scope=(site,branch)=>site==='Ensemble'||site===branch
const find=(row,q)=>!q||[row.id,row.client,row.label,row.job,row.status,row.site].join(' ').toLowerCase().includes(q)
const nfmt=n=>n.toLocaleString('fr-FR')
const groupByAge=n=>n<=30?0:n<=60?1:n<=90?2:3

export function book(state,{site,filter,search='',offset=0,client='',exporting=false,bucket=null}){
 const day=today(),term=String(search).trim().toLowerCase()
 const cases=new Map((state.cases||[]).filter(c=>c.invoice).map(c=>[c.invoice,c]))
 const held=new Set(analyse(6,site,state).rows.map(r=>r.id))
 const age=[0,0,0,0],counts={},totals={},rows=[]
 const summary={age,counts,totals,client}
 const add=(status,n)=>{counts[status]=(counts[status]||0)+1;totals[status]=(totals[status]||0)+n}
 let amount=0
 function consider(row,live){
  const [id,agency,owner,issued,due,paid,net,total,count,job,label]=row
  if(!scope(site,agency)||client&&owner!==client)return
  const c=cases.get(id)
  const rest=paid?0:total-(c?.paid||0)
  const delay=days(live?day:cutoff,due)
  const dispute=rest>0&&!!(c?.dispute||!state.cleared?.[id]&&(base.contested[id]||held.has(id)))
  const status=rest<=0?'Réglées':delay>0?'Échues':'À échoir'
  const value=rest||total
  add('Toutes',total)
  add(status,value)
  if(label==='acompte')add('Acomptes',total)
  if(dispute)add('Litiges',rest)
  if(status==='Échues'){
    age[groupByAge(delay)]+=rest
    if(!dispute&&!c?.followCount&&count==='0'&&!base.lastMail[id])add('À relancer',rest)
  }
  if(filter&&filter!=='Toutes'&&filter!==status&&!(filter==='Litiges'&&dispute)&&!(filter==='Acomptes'&&label==='acompte')&&
    !(filter==='À relancer'&&status==='Échues'&&!dispute&&!c?.followCount&&count==='0'&&!base.lastMail[id]))return
  if(bucket!=null&&(status!=='Échues'||groupByAge(delay)!==bucket))return
  const record={id,site:agency,client:owner,issued,due,paid:paid||c?.payments?.at(-1)?.when,net,total,rest,count,job,label,delay,status,dispute,caseId:c?.id,step:c?.step,partial:c?.paid,mail:base.lastMail[id],contest:base.contested[id],follow:c?.lastFollow,live}
  if(!find(record,term))return
  amount+=value
  rows.push(record)
 }
 for(const r of base.ledger)if(!Object.hasOwn(state.ledger||{},r[0]))consider(r,false)
 for(const r of Object.values(state.ledger||{}))consider(r,true)
 for(const c of cases.values())if(!c.origin?.startsWith('debt/'))consider([c.invoice,c.site,c.client,c.issued||c.updated.slice(0,10),c.due,'',c.net,c.total,'0',c.job||c.source,c.kind],true)
 rows.sort((a,b)=>filter==='Toutes'||filter==='Réglées'?b.issued.localeCompare(a.issued):b.rest-a.rest||b.delay-a.delay)
 const start=Math.max(0,+offset||0)
 return {...summary,amount,length:rows.length,items:rows.slice(start,start+(exporting?2000:30))}
}
function sales(state,site){
 const day=today()
 const result=[]
 for(const [id,agency,requested,sent,price,old] of merge(state).quotes){
   if(!scope(site,agency))continue
   const [client,label,job]=state.sales?.[id]||base.sales[id]||[]
   const change=state.salesActions?.[id]||{}
   const issued=change.sent||sent
   const effective=state.sales?.[id]||change.sent?day:cutoff
   const signed=change.result||old
   const age=issued?days(effective,issued):0
   const status=signed==='accepte'?'Acceptés':signed==='refuse'?'Refusés':!issued||issued>effective?'À envoyer':change.next&&change.next>day||age<2&&!change.last?'En attente':'À relancer'
   result.push({id,site:agency,client,label,job,price,requested,sent:issued,age,status,...change})
 }
 for(const c of state.cases||[]){
   if(!scope(site,c.site)||!c.quote||c.origin?.startsWith('ct/')||c.linkedQuote)continue
   const id=c.id
   const change=state.salesActions?.[id]||{}
   const status=c.step==='approval'?(!change.sent?'À envoyer':change.next>day?'En attente':'À relancer'):c.outcome==='Offre refusée'?'Refusés':c.agreement?'Acceptés':null
   if(status)result.push({id,site:c.site,client:c.client,label:c.diagnosis,price:c.quote,caseId:id,status,requested:c.events[0].at.slice(0,10),...change})
 }
 return result
}
function calls(state,site){
 return [...Object.values(state.callbacks||{}),...base.calls].filter(r=>scope(site,r[1])).map(([id,agency,date,client,wait,motive])=>{
  const action=state.phoneActions?.[id]||{}
  return {id,site:agency,client,date,wait,label:motive||'Appel manqué',status:action.caseId?'En dossier':action.proof?'Traités':client?'À rappeler':'À identifier',...action}
 })
}
function page(rows,{filter,offset=0,search=''}){
 const counts={},items=[],q=search.trim().toLowerCase()
 for(const row of rows){
   counts[row.status]=(counts[row.status]||0)+1
   if((!filter||filter==='Tous'||row.status===filter)&&find(row,q))items.push(row)
 }
 counts.Tous=rows.length
 return {counts,length:items.length,items:items.slice(+offset,+offset+30)}
}
export function overview(state,body,user){
 const {site,view}=body,revision=state.revision||0
 if(view==='bills')return {revision,...book(state,body)}
 if(view==='sales')return {revision,...page(sales(state,site).sort((a,b)=>(b.sent||b.requested).localeCompare(a.sent||a.requested)),body)}
 if(view==='phone')return {revision,...page(calls(state,site).sort((a,b)=>b.date.localeCompare(a.date)),body)}
 const cases=(state.cases||[]).filter(c=>scope(site,c.site))
 if(view==='field'){
   const db=merge(state)
   const tasks=cases.filter(c=>c.tech&&['reserve','visit','control'].includes(c.step)&&(!user?.tech||user.tech===c.tech))
   return {revision,items:tasks.map(c=>({id:c.id,client:c.client,day:c.day,slot:c.slot,tech:c.tech,step:c.step,subject:c.subject,asset:c.equipment,part:c.part,reserved:c.reserved,site:c.site,history:db.recent[c.client]||[]})),day:today()}
 }
 if(view==='activity'){
   const metrics=cases.map(c=>({id:c.id,agency:c.site,subject:c.subject,step:c.step,first:c.events[0].at,last:c.updated,issued:c.issued,paid:c.paid,net:c.net,margin:c.margin,closed:c.outcome,visit:c.visits.at(-1)?.day,actions:c.events.filter(e=>!e.role.startsWith('gpt')).length,assists:c.events.filter(e=>e.role.startsWith('gpt')).length}))
   return {revision,metrics,baseline:state.baseline,log:(state.log||[]).slice(0,70),imports:state.imports||[],credits:Object.values(state.credits||{}).map(r=>({ref:r[0],date:r[1],amount:r[2],invoice:r[3],used:(state.cases||[]).some(c=>c.payments.some(p=>p.ref===r[0]))}))}
 }
 const desk=readDesk(state,{site})
 const quotes=sales(state,site).filter(r=>r.status==='À relancer').sort((a,b)=>b.sent.localeCompare(a.sent))
 const phone=calls(state,site).filter(r=>r.status==='À rappeler')
 const ledger=book(state,{site,filter:'À relancer'})
 const tasks=cases.filter(c=>c.step!=='closed').map(c=>({id:c.id,site:c.site,client:c.client,label:c.subject,status:stages[c.step][0],owner:c.owner?.name||stages[c.step][1],blocked:c.blocked,step:c.step}))
 const hot=desk.items.slice(0,6)
 const {age,counts,totals}=ledger
 return {revision,age,counts,totals,phone:phone.length,sales:quotes.length,quotes:quotes.slice(0,6),calls:phone.slice(0,6),bills:ledger.items.slice(0,6),jobs:hot,tasks:tasks.slice(0,6),taskCount:tasks.length,visits:desk.counts['Bons ciblés']||0,visitTotal:desk.totals['Bons ciblés']||0,contracts:desk.counts['Sans proposition']||0,contractTotal:desk.totals['Sans proposition']||0,missing:desk.counts['Date à préciser']||0,paid:desk.collected}
}

export async function modify(state,body,ai,actor){
 const {site,op,role,id,form={}}=body,day=today()
 const requireRole=name=>guard(role===name,'Réservé au métier '+name+'.')
 if(op==='baseline'){
   requireRole('Direction')
   const mins=Number(form.minutes)
   guard(Number.isFinite(mins)&&mins>0&&mins<100000,'Durée de référence invalide.')
   state.baseline={minutes:mins,proof:note(form.proof),day}
   return {text:'Référence de délai enregistrée'}
 }
 if(op.startsWith('phone')){
   requireRole('Responsable SAV')
   const r=calls(state,site).find(r=>r.id===id)
   guard(r&&!r.caseId&&!r.proof,'Appel déjà traité.')
   const proof=note(form.proof)
   const log={proof,actor,day}
   if(op==='phoneOpen'){
     const c=await execute(state,{action:'new',role,form:{channel:'Appel',kind:form.kind,client:r.client,site:r.site,subject:proof}},ai)
     c.call=id
     c.events[0].detail+=' · '+id+' · '+r.date
     log.caseId=c.id
   }else guard(op==='phoneDone','Action inconnue.')
   state.phoneActions={...state.phoneActions,[id]:log}
   return {id:log.caseId,text:id+' · '+(log.caseId?'Appel converti en dossier '+log.caseId:'Rappel traité')+' · '+proof}
 }
 requireRole('Administration des ventes')
 const r=sales(state,site).find(r=>r.id===id)
 guard(r&&!['Acceptés','Refusés'].includes(r.status),'Devis absent ou clôturé.')
 const changes=state.salesActions||={}
 const entry=changes[id]||={}
 const text=id+' · '
 const event=(label,detail)=>{entry.events=[{at:new Date().toISOString(),actor,label,detail},...(entry.events||[])];return {text:text+label}}
 if(op==='draft'){
   guard(r.status==='À relancer','Relance non exigible.')
   const out=await ai('Agent commercial. Rédige une relance de devis courtoise pour demander une réponse ou proposer un échange, sans promettre de délai ou de validité tarifaire. Sans objet, ni signature.',{objet:r.label,agence:r.site,origine:'devis transmis'})
   entry.draft='Hello,\n\n'+out.message+'\n\nQuote '+r.id+' · '+money(r.price)+' excl. VAT · sent on '+r.sent+'\nBrévane Froid & Cuisine'
   entry.model=out.model
   return {...event('Brouillon préparé',out.model),draft:entry.draft,model:entry.model}
 }
 const proof=note(form.proof)
 if(op==='follow'||op==='sent'){
   guard(op==='sent'?r.status==='À envoyer':r.status==='À relancer','État du devis modifié.')
   if(op==='sent')entry.sent=day
   else {entry.last=day;entry.final=note(form.message);entry.count=(entry.count||0)+1}
   entry.next=plus(day,op==='sent'?2:7)
   delete entry.draft
   return event(op==='sent'?'Envoi externe consigné':'Relance externe consignée',proof)
 }
 guard(!r.caseId&&r.status!=='À envoyer'&&['yes','no'].includes(op),'Utiliser le dossier lié ou consigner d’abord la transmission.')
 entry.result=op==='yes'?'accepte':'refuse'
 delete entry.draft
 state.quotes={...state.quotes,[id]:[id,r.site,r.requested,r.sent,r.price,entry.result]}
 if(op==='yes'){
   const c=await execute(state,{action:'new',role:'Responsable SAV',form:{channel:'Courriel',site:r.site,kind:form.kind,subject:'Devis accepté '+id+' · '+r.label,client:r.client}},ai)
   c.events[0]={...c.events[0],role,action:'Accord du devis '+id,detail:proof}
   c.linkedQuote=id;c.agreement=proof;c.quote=r.price;c.proposal=r.label
   entry.caseId=c.id
 }
 return {...event(op==='yes'?'Devis accepté':'Devis refusé',proof),id:entry.caseId}
}
