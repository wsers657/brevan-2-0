import base from './data/base.json' with {type:'json'}
import {analyse,merge} from './engine.js'
import {stages,branches,money,previousMonth,today} from './stages.js'

export class CaseError extends Error {}
function check(ok,message){
  if(!ok) throw new CaseError(message)
}
function text(value,label='Champ',max=600){
  check(typeof value==='string' && value.trim() && value.length<=max,label+' à compléter ('+max+' caractères maximum).')
  return value.trim()
}
function date(value){
  const day=text(value,'Date',10)
  check(/^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day),'Date incorrecte.')
  return day
}
function euros(value,zero=false){
  check(/^\d{1,8}([.,]\d{1,2})?$/.test(String(value)),'Montant en euros requis, deux décimales au maximum.')
  const cents=Math.round(Number(String(value).replace(',','.'))*100)
  check(zero||cents>0,'Le montant doit être positif.')
  return cents
}
function one(value,list){
  check(list.includes(value),'Sélection manquante ou obsolète.')
  return value
}
const includesSite=(s,agency)=>s==='Ensemble'||s===agency
const index=Object.fromEntries(base.missing.map(([id,,,minutes])=>[id,6900+4300*Math.max(2,Math.ceil(minutes/30))]))
const idFor=(prefix)=>prefix+'-'+crypto.randomUUID().slice(0,12).toUpperCase()
const byCase=(state,id)=>state.cases?.find(x=>x.id===id)
const stockIndex=c=>c.site==='Paris'?0:1
const reference=(db,c)=>db.shops[c.part]?.[stockIndex(c)]||0
const isDue=(r,day)=>r[3]==='expresse' && r[6]==='actif' && r[5] && previousMonth(r[5])<=day
const missingDate=r=>r[3]==='expresse' && r[6]==='actif' && !r[5]

function queue(state,scope,filter){
  const db=merge(state),day=today()
  const opened=new Set((state.cases||[]).flatMap(c=>[c.origin,c.invoice?'debt/'+c.invoice:null]))
  const show=(id,site)=>includesSite(scope,site)&&!opened.has(id)
  const rows=[]
  for(const [id,site,when,client,kind,minutes,result] of db.toCheck){
    if(!show('job/'+id,site)||state.invoiced?.[id])continue
    const held=String(result).toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'')!=='resolu'||minutes<=0
    const amount=!held&&!state.toCheck?.[id]?index[id]:undefined
    rows.push({key:'job/'+id,id,site,client,when,kind,minutes,result,amount,held,
      group:held?'Revue SAV':amount?'Bons ciblés':'Autres visites',title:kind+' · '+minutes+' min · '+result})
  }
  const held=new Set(analyse(6,scope,state).rows.map(r=>r.id))
  for(const id of Object.keys(db.contested))if(!state.cleared?.[id])held.add(id)
  for(const [id,site,when,amount,count,job] of db.debt){
    if(!show('debt/'+id,site)||amount<=0)continue
    rows.push({key:'debt/'+id,id,site,when,amount,job,count,client:state.owners?.[id]||db.debtOwners[id],held:held.has(id),
      group:'Impayés',title:held.has(id)?'Litige à lever':count===''?'Suivi inconnu':count+' relance(s)'})
  }
  for(const r of db.contracts){
    const [id,site,formula,mode,amount,when,status]=r
    if(mode!=='expresse'||!show('ct/'+id,site))continue
    let group
    if(missingDate(r))group='Date à préciser'
    else if(isDue(r,day))group='À renouveler'
    else if(status==='échu non renouvelé'&&when>='2025-12-01')
      group=db.offers[id]?'Déjà proposés':'Sans proposition'
    if(group) rows.push({key:'ct/'+id,id,site,when,amount,formula,group,title:formula,offered:db.offers[id],client:state.owners?.[id]||db.contractOwners[id],anniversary:db.anniversaries[id]})
  }
  return filter?rows.filter(filter):rows
}
export function readDesk(state,body){
  const {site,search='',group='Bons ciblés'}=body
  const term=String(search).trim().toLowerCase()
  const cases=(state.cases||[]).filter(c=>includesSite(site,c.site))
  const counts={},items=[],totals={}
  const pending=[]
  let matches=0
  for(const item of queue(state,site)){
    counts[item.group]=(counts[item.group]||0)+1
    if(item.amount)totals[item.group]=(totals[item.group]||0)+item.amount
    if(item.group===group&&[item.client,item.id,item.title].join(' ').toLowerCase().includes(term)){
      pending.push(item)
      matches++
    }
  }
  // Les litiges et le suivi manquant ne sont jamais assimilés à une première relance.
  const priority=row=>row.held?3:row.count==='0'?0:row.count===''?2:1
  pending.sort((a,b)=>priority(a)-priority(b)||(b.amount||0)-(a.amount||0)||a.when.localeCompare(b.when))
  const offset=Math.max(0,Number(body.offset)||0)
  items.push(...pending.slice(offset,offset+50))
  const current=cases.find(c=>c.id===body.id)
  const debts=merge(state).debt.filter(r=>includesSite(site,r[1]))
  const renewals=cases.filter(c=>c.outcome==='Contrat renouvelé')
  const durations=cases.filter(c=>c.outcome==='Règlement confirmé'&&!c.origin).map(c=>Date.parse(c.updated)-Date.parse(c.events[0].at))
  const summary=cases.map(({id,site,step,client,subject,updated,blocked,kind,invoice,paid,total,owner})=>({id,site,step,client,subject,updated,blocked,kind,invoice,paid,total,owner}))
  const credits=current?.step==='balance'?Object.values(state.credits||{}).filter(r=>r[3]===current.invoice&&!state.cases.some(c=>c.payments.some(p=>p.ref===r[0]))):[]
  return {cases:summary,current,credits,items,counts,matches,totals,revision:state.revision||0,day:today(),
    noFollow:debts.filter(r=>r[4]==='0').length,unknown:debts.filter(r=>r[4]==='').length,
    outstanding:debts.reduce((n,r)=>n+r[3],0),overdue:debts.length,
    renewed:renewals.reduce((n,c)=>n+c.quote,0),
    meanDelay:durations.length?Math.round(durations.reduce((a,b)=>a+b)/durations.length/60000):null,
    invoiced:cases.filter(c=>c.invoice&&!c.origin?.startsWith('debt/')).reduce((n,c)=>n+c.net,0),
    margins:cases.filter(c=>c.margin!=null).reduce((n,c)=>n+c.margin,0),
    pending:cases.filter(c=>c.step==='billing'||c.step==='invoice').length,
    collected:cases.reduce((sum,c)=>sum+(c.paid||0),0),
    planned:merge(state).contracts.filter(r=>includesSite(site,r[1])&&r[6]==='actif'&&r[3]==='expresse'&&r[5]&&!isDue(r,today())).length}
}
export function resources(state,body){
  const db=merge(state),c=byCase(state,body.id)
  check(c,'Dossier introuvable.')
  const client=String(body.client||c.client||'').trim(),asset=db.assetsById[body.equipment]
  const owner=client||asset?.[0]
  const assets=owner?Object.entries(db.assetsById).filter(([,r])=>r[0]===owner).map(([id,r])=>[id,r[2],r[3]]):[]
  const history=owner?[...(state.cases||[]).filter(x=>x.client===owner&&x.id!==c.id).map(x=>[x.updated.slice(0,10),x.id,x.kind,stages[x.step][0]]),...(db.recent[owner]||[])].slice(0,6):[]
  const parts=Object.entries(db.shops).map(([ref,q])=>[ref,q[stockIndex(c)],db.prices[ref]?.[0]])
  const staff=Object.entries(db.staff).filter(([,r])=>r[0]===c.site).map(([id,r])=>[id,r[1]])
  const contracts=db.contracts.filter(r=>(state.owners?.[r[0]]||db.contractOwners[r[0]])===owner).map(r=>[r[0],r[2],r[6],r[5]])
  return {owner,assets,history,contracts,parts,staff,stock:c.part?reference(db,c):null}
}
function record(c,role,action,detail){
  c.updated=new Date().toISOString()
  c.events.push({at:c.updated,role,action,detail})
}
function open(state,site,kind,subject){
  const c={id:idFor('BR'),site,kind,subject,step:'identify',events:[],visits:[],payments:[],paid:0}
  state.cases??=[]
  state.cases.unshift(c)
  return c
}
function fromQueue(state,item){
  const c=open(state,item.site,item.group,item.id+' · '+item.title)
  Object.assign(c,{client:item.client,origin:item.key,source:item.id,when:item.when,estimate:item.amount})
  if(item.key.startsWith('job/')){
    c.step=item.held?'triage':'billing'
    c.report=item.title+' · '+item.id+' · '+item.when
  }else if(item.key.startsWith('debt/')){
    c.step=item.held?'dispute':'balance'
    c.invoice=item.id
    c.total=item.amount
    c.due=item.when
    c.job=item.job
    if(item.held)c.dispute=base.contested[item.id]?'Contestation détectée dans la messagerie le '+base.contested[item.id]+'. Vérifier l’échange client.':'Écart sur un retour sous contrat.'
  }else{
    c.step='renewal'
    c.formula=item.formula
  }
  return c
}
function schedule(state,c,form,db){
  const tech=text(form.tech,'Technicien',30),day=date(form.day)
  const start=form.start,end=form.end
  check([start,end].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t))&&start<end&&day>=today(),'Choisir un jour et un créneau valides à partir d’aujourd’hui.')
  check(db.staff[tech]?.[0]===c.site&&form.available,'Confirmer la disponibilité, les habilitations et le trajet du technicien de cette agence.')
  check(!db.work[tech+day]||db.work[tech+day]==='travail','Indisponibilité dans le planning RH.')
  for(const p of db.plans){
    if(p[6]!==tech||p[2]!==day)continue
    const [a,b]=p[3].split('-')
    check(end<=a||start>=b,'Conflit avec '+p[0]+' sur ce créneau.')
  }
  c.slot=start+'-'+end
  c.day=day
  c.tech=tech
  c.job=c.id+'-V'+(c.visits.length+1)
  state.plans??={}
  state.plans[c.job]=[c.job,c.site,day,c.slot,c.kind,c.priority,tech,'planifiee',c.part,c.equipment]
}
function release(state,c){
  if(c.reserved){
    state.shops[c.part][stockIndex(c)]++
    c.reserved=false
  }
  if(c.job&&state.plans?.[c.job])state.plans[c.job]=null
  delete c.job
  delete c.tech
  delete c.day
  delete c.slot
}
function close(c,reason){
  c.step='closed'
  c.outcome=reason
}
async function draft(c,type,ai){
  const orders={
    intake:'Agent SAV. Résume la demande et propose les contrôles du diagnostic préliminaire, sans diagnostic certain.',
    control:'Agent contrôle. Compare le rapport au diagnostic et à la demande. Signale les incohérences à vérifier avant facturation ou propose le prochain contrôle.',
    quote:'Agent devis. Rédige une proposition de prestation courte avec le périmètre validé et les réserves utiles. Le prix est ajouté séparément.',
    invoice:'Agent facturation. Rédige uniquement le libellé précis des travaux justifiés pour la facture. Aucun prix ni supplément.',
    reminder:'Agent recouvrement. Rédige un bref courriel courtois de relance en anglais, sous réserve d’un paiement déjà effectué. Demande une date de règlement. Le montant et la référence sont joints.',
    renewal:'Agent contrats. Rédige un courriel de proposition de renouvellement de maintenance. Demande un accord écrit sans promettre le maintien du prix. La formule et son tarif de référence sont joints.'
  }
  const facts={activité:c.kind,demande:c.subject,matériel:c.assetType,urgence:c.priority,couverture:c.cover,
    diagnostic:c.diagnosis,rapport:c.report,résultat:c.result,justification:c.coverProof,pièce:c.part,formule:c.formula,échéance:c.due||c.when,
    avisSAV:c.advice,contrôle:c.check,visites:c.visits.slice(-3).map(v=>v.report)}
  const out=await ai(orders[type],facts)
  let heading=''
  if(type==='quote')heading='Quote '+c.id+' · '+money(c.quote)+' excl. VAT'
  if(type==='invoice')heading='Draft invoice · '+(c.job||c.source)+' · '+money(c.net)+' excl. VAT · '+money(c.total)+' incl. VAT'
  if(type==='reminder')heading='Payment for '+c.invoice+' · outstanding '+money(c.total-c.paid)+' incl. VAT · due '+c.due
  if(type==='renewal')heading='Renewal of '+c.source+' · '+c.formula+' · expires '+c.when+' · previous annual fee '+money(c.estimate)+' excl. VAT'
  const result=[heading,out.message.replace(/^(?:Objet|Subject)\s*:.*\n+/i,'')].filter(Boolean).join('\n')
  record(c,out.model,out.manual?'Traitement manuel sans IA':orders[type].split('.')[0]+' · '+out.tokens+' jetons',result)
  return result
}
export async function execute(state,body,ai){
  const {role,action,form={}}=body
  if(form.manual && !body.automatic && action==='advance'){
    const message=text(form.manual,'Traitement manuel',600)
    ai=async()=>({message,model:role,tokens:0,manual:true})
  }
  const db=merge(state)
  let c=byCase(state,body.id)
  if(action==='new'){
    check(role==='Responsable SAV','Choisissez le métier Responsable SAV.')
    c=open(state,one(form.site,['Paris','Lyon']),one(form.kind,branches),text(form.subject,'Demande'))
    c.channel=one(form.channel,['Appel','Courriel','Sur place'])
    c.client=String(form.client||'').trim().slice(0,50)
    record(c,role,c.channel+' · '+c.kind,c.subject)
    return c
  }
  if(action==='take'||action==='expiry'){
    const item=queue(state,'Ensemble',row=>row.key===body.key)[0]
    check(item,'Dossier déjà ouvert ou source actualisée.')
    check(item.group!=='Déjà proposés','Une proposition existe déjà dans la messagerie.')
    if(action==='expiry'){
      check(role==='Responsable contrats'&&item.group==='Date à préciser','Échéance réservée au responsable contrats.')
      const r=[...db.contracts.find(r=>r[0]===item.id)]
      r[5]=date(form.when)
      state.contracts={...state.contracts,[item.id]:r}
      item.when=r[5]
      if(!isDue(r,today()))return {id:null,scheduled:previousMonth(r[5])}
    }
    check(item.when,'Confirmer la date de fin du contrat.')
    c=fromQueue(state,item)
    check(role===stages[c.step][1],'Choisissez le métier '+stages[c.step][1]+'.')
    record(c,body.automatic?'Échéancier':role,'Reprise depuis les exports',c.subject+' · '+item.when)
    if(c.step==='renewal'){
      c.proposal=await draft(c,'renewal',ai)
      c.step='offer'
    }
    return c
  }
  check(c&&c.step!=='closed','Dossier inaccessible ou déjà clos.')
  const [title,required]=stages[c.step]
  check(role===required,'Choisissez le métier '+required+'.')
  const note=()=>text(form.note,'Justification')
  const next=(step,detail,actionTitle=title)=>{
    record(c,role,actionTitle,detail)
    c.step=step
    delete c.blocked
    return c
  }
  if(action==='block'){
    c.blocked=note()
    record(c,role,'Dossier suspendu',c.blocked)
    return c
  }
  if(action==='resume'&&c.blocked)return next(c.step,note(),'Blocage levé')
  check(!c.blocked,'Lever le blocage avant de continuer.')
  if(action==='back'){
    const destination={qualify:'identify',diagnosis:'qualify',quote:'diagnosis',approval:'quote',stock:'diagnosis',plan:'stock',reserve:'stock',visit:'stock',control:'visit',invoice:'billing',offer:'renewal'}[c.step]
    check(destination,'Retour indisponible.')
    if(['reserve','visit'].includes(c.step))release(state,c)
    return next(destination,note(),'Retour · '+stages[destination][0])
  }
  if(action==='exclude'&&['billing','triage','approval','response'].includes(c.step)){
    close(c,['billing','triage'].includes(c.step)?'Sans facturation justifiée':'Offre refusée')
    return next('closed',note(),c.outcome)
  }
  if(action==='dispute'&&c.step==='balance'){
    delete c.reminder
    c.dispute=note()
    return next('dispute',c.dispute,'Recouvrement suspendu')
  }
  if(action==='remind'&&c.step==='balance'){
    check(!base.contested[c.invoice]||state.cleared?.[c.invoice],'Revue SAV nécessaire avant relance.')
    check(c.due<today()&&c.paid<c.total,'Le solde doit être échu.')
    check(c.lastFollow!==today(),'Une relance a déjà été consignée aujourd’hui.')
    check(!c.reminder,'Un brouillon existe déjà. Consigner son traitement avant une nouvelle relance.')
    c.reminder=await draft(c,'reminder',ai)
    return next('balance',c.invoice,'Brouillon de relance préparé')
  }
  if(action==='followed'&&c.step==='balance'&&c.reminder){
    const proof=note()
    c.lastFollow=today()
    c.followCount=(c.followCount||0)+1
    delete c.reminder
    return next('balance',proof,'Relance externe confirmée')
  }
  check(action==='advance','Action indisponible.')
  switch(c.step){
    case 'triage': {
      const decision=one(form.decision,['reprise','contrôle'])
      const proof=note()
      if(decision==='reprise'){
        c.kind=one(form.kind,branches)
        c.reopened=true
        return next('identify','Reprise du bon '+c.source+' · '+proof)
      }
      check(form.checked,'Vérifier la prestation effectivement réalisée.')
      c.report+=' · Avis SAV · '+proof
      return next('billing',proof)
    }
    case 'identify': {
      c.client=text(form.client,'Référence client',50)
      c.equipment=text(form.equipment,'Équipement',60)
      const asset=db.assetsById[c.equipment]
      if(asset)check(asset[0]===c.client&&asset[1]===c.site,'Cet équipement est rattaché à un autre client ou site.')
      c.assetType=asset?.[2]||text(form.assetType,'Description du matériel')
      c.contract=asset?.[3]||''
      return next('qualify',[c.client,c.equipment,c.assetType,c.contract].filter(Boolean).join(' · '))
    }
    case 'qualify':
      c.priority=one(form.priority,['P1','P2','P3'])
      c.cover=one(form.cover,['Hors contrat','Inclus au contrat','Couverture partielle'])
      c.coverProof=text(form.coverProof,'Justification de couverture')
      if(c.kind==='Maintenance')check(c.contract||form.contract,'Préciser le contrat de maintenance.')
      if(form.contract)c.contract=text(form.contract,'Contrat',60)
      c.advice=await draft(c,'intake',ai)
      return next('diagnosis',c.priority+' · '+c.cover+' · '+c.coverProof)
    case 'diagnosis':
      c.diagnosis=text(form.diagnosis,'Diagnostic')
      if(c.linkedQuote){
        c.needsQuote=false
        return next('stock',c.diagnosis+' · accord du devis '+c.linkedQuote+' · '+c.agreement)
      }
      c.needsQuote=c.kind==='Installation'||one(form.needsQuote,['oui','non'])==='oui'
      if(!c.needsQuote){
        delete c.quote
        delete c.proposal
        c.agreement=text(form.agreement,'Référence de l’accord ou du contrat')
      }
      return next(c.needsQuote?'quote':'stock',c.diagnosis+(c.needsQuote?' · devis requis':' · accord existant '+c.agreement))
    case 'quote':
      c.quote=euros(form.quote)
      c.proposal=await draft(c,'quote',ai)
      return next('approval',money(c.quote)+' HT')
    case 'approval':
      c.agreement=note()
      return next('stock',c.agreement)
    case 'stock':
      c.part=String(form.part||'').trim()
      check(!c.part||Object.hasOwn(db.shops,c.part)&&reference(db,c)>0,'Stock local insuffisant. Corriger le besoin ou importer le réassort.')
      return next('plan',c.part?c.part+' · '+reference(db,c)+' en stock':'Aucune pièce requise')
    case 'plan':
      schedule(state,c,form,db)
      return next(c.part?'reserve':'visit',c.tech+' · '+c.day+' · '+c.slot+' · '+c.job)
    case 'reserve': {
      check(form.checked&&reference(db,c)>0,'Confirmer la présence de la pièce. Si indisponible, revenir au stock.')
      const qty=[...db.shops[c.part]]
      qty[stockIndex(c)]--
      state.shops={...state.shops,[c.part]:qty}
      c.reserved=true
      return next('visit',c.part+' · quantité restante '+qty[stockIndex(c)])
    }
    case 'visit':
      check(c.day<=today(),'Le passage est prévu le '+c.day+'. Replanifier si nécessaire.')
      c.report=text(form.report,'Compte rendu')
      c.minutes=Number(form.minutes)
      check(Number.isInteger(c.minutes)&&c.minutes>0&&c.minutes<=1440,'Durée sur site invalide.')
      c.cost=euros(form.cost,true)
      c.result=one(form.result,['Résolu','À reprendre'])
      c.check=await draft(c,'control',ai)
      return next('control',c.report+' · '+c.result+' · '+c.minutes+' min · coûts '+money(c.cost)+' HT')
    case 'control': {
      check(form.checked,'Contrôler le bon, la durée et les pièces.')
      check(c.kind!=='Installation'||form.acceptance,'Confirmer la réception des travaux.')
      if(c.kind==='Installation') c.acceptance=text(form.acceptance,'Réception')
      c.visits.push({job:c.job,tech:c.tech,part:c.part,day:c.day,report:c.report,cost:c.cost,minutes:c.minutes,result:c.result})
      c.reserved=false
      state.plans[c.job]=null
      if(c.result==='À reprendre')return next('stock','Reprise liée à '+c.job)
      return next('billing','Bon vérifié · '+c.job)
    }
    case 'billing': {
      check(form.checked,'Vérifier couverture, doublons, forfaits et facture groupée.')
      const proof=note()
      check(c.cover!=='Inclus au contrat'||form.extra,'Justifier toute prestation supplémentaire acceptée par le client.')
      check(!state.invoiced?.[c.job||c.source],'Une facture existe déjà pour ce bon. Justifier la clôture.')
      c.net=euros(form.net)
      c.total=euros(form.total)
      check(c.total>=c.net,'Le TTC est inférieur au HT.')
      c.due=date(form.due)
      check(c.due>=today(),'Une nouvelle facture ne peut pas être émise avec une échéance passée.')
      if(c.quote&&c.net>c.quote)check(form.extra,'Dépassement du devis. Justifier l’accord complémentaire du client.')
      if(!c.visits.length)c.externalCost=euros(form.cost,true)
      c.invoiceDraft=await draft(c,'invoice',ai)
      return next('invoice',proof+(form.extra?' · '+text(form.extra):'')+' · échéance '+c.due)
    }
    case 'invoice': {
      check(form.checked&&!state.invoiced?.[c.job||c.source],'Vérifier le brouillon et les factures existantes.')
      c.invoice=text(form.invoice,'Référence émise',60)
      c.invoice=c.invoice.toUpperCase()
      check(/^[A-Z0-9][A-Z0-9._/-]*$/.test(c.invoice)&&!db.billNumbers.includes(c.invoice)&&!Object.hasOwn(state.debt||{},c.invoice)&&!state.cases.some(x=>x!==c&&x.invoice===c.invoice),'Numéro déjà utilisé ou invalide.')
      check(c.due>=today(),'Échéance passée. Revenir au contrôle de facturation.')
      c.issued=today()
      c.finalText=text(form.finalText,'Libellé',1400)
      state.invoiced={...state.invoiced,[c.job||c.source]:c.invoice}
      if(c.reopened)state.invoiced[c.source]=c.invoice
      return next('balance',c.invoice+' · '+c.finalText)
    }
    case 'dispute':
      state.cleared={...state.cleared,[c.invoice]:true}
      delete c.dispute
      return next('balance',note())
    case 'balance': {
      const amount=euros(form.payment),ref=text(form.bank,'Référence bancaire',100).toUpperCase(),when=date(form.when)
      check(form.checked&&when<=today()&&(!c.issued||when>=c.issued)&&amount<=c.total-c.paid,'Contrôler la banque, la date et le solde restant.')
      check(!state.cases.some(x=>x.payments.some(p=>p.ref===ref)),'Référence bancaire déjà rapprochée.')
      c.payments.push({amount,ref,when})
      c.paid+=amount
      delete c.reminder
      if(c.paid===c.total){
        close(c,'Règlement confirmé')
        if(c.net!=null)c.margin=c.net-(c.externalCost??c.visits.reduce((sum,v)=>sum+v.cost,0))
      }
      return next(c.step,ref+' · '+when+' · '+money(amount)+' TTC',c.outcome||'Versement partiel')
    }
    case 'renewal':
      c.proposal=await draft(c,'renewal',ai)
      return next('offer',c.source)
    case 'offer':
      c.proposal=text(form.finalText,'Proposition',1400)
      c.quote=euros(form.quote)
      return next('response',c.proposal+' · '+money(c.quote)+' HT/an')
    case 'response': {
      const r=[...db.contracts.find(r=>r[0]===c.source)]
      r[5]=date(form.when)
      check(r[5]>today()&&r[5]>c.when,'Préciser la nouvelle échéance future.')
      r[4]=c.quote
      r[6]='actif'
      state.contracts={...state.contracts,[r[0]]:r}
      c.origin+='@'+c.when
      close(c,'Contrat renouvelé')
      return next('closed',note()+' · '+r[5],c.outcome)
    }
    default: throw new CaseError('Étape inconnue.')
  }
}
