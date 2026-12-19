// Données propres à un espace : imports de fichiers, réaffectations, réservations et conséquences des validations.
import {merge,analyse} from './engine.js'
import {catalog} from './catalog.js'
const bad=reason=>{throw Error(reason)}
const agency=s=>({'Vénissieux':'Lyon','Gennevilliers':'Paris'})[s.trim()]||bad('agence inconnue « '+s.slice(0,20)+' »')
const branch=s=>['Paris','Lyon'].includes(s.trim())?s.trim():agency(s)
const amount=s=>{const v=Number(String(s).replace(/[\s\u00a0\u202f]/g,'').replace(',','.'));return Number.isFinite(v)&&String(s).trim()!==''?Math.round(v*100):bad('montant illisible')}
const whole=s=>/^-?\d+$/.test(s.trim())?Number(s):bad('quantité illisible')
const day=s=>{
 s=s.trim();if(!s)return ''
 const checked=d=>Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d?d:bad('date impossible')
 if(/^\d{4}-\d{2}-\d{2}/.test(s))return checked(s.slice(0,10))
 const m=s.split(' ')[0].match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/)
 return m?checked((Number(m[3])%100+2000)+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0')):bad('date illisible')
}
const need=(v,what)=>v.trim()||bad(what+' manquant')
// Une facture n’est retenue que si elle est échue et non réglée à la date d’import ; sinon elle sort du recouvrement.
const debt=(id,site,due,paid,ttc,count,job,ref)=>{const d=day(due)||bad('échéance manquante'),p=day(paid);return d<ref&&(!p||p>ref)?[need(id,'numéro'),site,d,ttc,count.trim(),job.trim()]:null}
// En-têtes exacts des exports officiels du cas : un fichier n’est accepté que s’il a la même structure.
export const kinds={
 t:{label:'Appels manqués',table:'callbacks',flows:[],head:'reference,agence,date,client,motif',
  row:r=>[need(r[0],'appel'),branch(r[1]),day(r[2])||bad('date manquante'),r[3].trim(),'',need(r[4],'motif').slice(0,320)]},
 z:{label:'Crédits bancaires',table:'credits',flows:[],head:'reference,date,montant,facture',
  row:(r,ref)=>{
    const date=day(r[1]),sum=amount(r[2])
    if(!date||date>ref||sum<=0)bad('crédit positif et date de valeur passée ou du jour requis')
    return [need(r[0],'mouvement').toUpperCase(),date,sum,need(r[3],'facture').toUpperCase()]}},
 i:{label:'Bons réalisés Paris',table:'toCheck',flows:[5],head:'intervention_id,date_demande,canal,client_ref,equipement_id,type,priorite,symptome_client,technicien,debut_intervention,trajet_min,duree_sur_site_min,statut,resultat,code_panne,compte_rendu,rapport,contrat_id,intervention_origine,nb_equipements',
  row:r=>completed(r,false)},
 l:{label:'Bons réalisés Lyon',table:'toCheck',flows:[5],head:'N° bon;Date demande;Canal;Code client;Client;Matériel;Type;Prio;Panne signalée;Tech;Date interv;Durée;Etat;Résultat;Observations;Saisi le',
  row:r=>completed(r,true)},
 b:{label:'Interventions planifiées',table:'plans',flows:[0,9],head:'planif_id,date_prevue,creneau_prevu,agence,client_ref,client_nom,equipement_id,type,priorite,technicien,statut,piece_attendue,intervention_origine,notes_dispatch',
  row:(r,_,staff)=>{
   if(!/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(r[2].trim()))bad('créneau illisible')
   if(!staff[r[9].trim()])bad('technicien '+r[9].slice(0,8)+' absent des salariés actifs')
   return [need(r[0],'identifiant'),agency(r[3]),day(r[1])||bad('date manquante'),r[2].trim(),r[7].trim(),r[8].trim(),r[9].trim(),need(r[10],'statut'),r[11].trim(),r[6].trim()]}},
 m:{label:'Stock magasins',table:'shops',flows:[0,1],head:'ref,stock_gennevilliers,stock_venissieux,seuil_reappro',row:r=>[need(r[0],'référence'),[whole(r[1]),whole(r[2]),whole(r[3])]]},
 d:{label:'Devis',table:'quotes',flows:[3,9],head:'devis_id,agence,client_ref,date_demande,date_envoi,origine,objet,montant_ht,statut,date_reponse,redige_par,intervention_liee',
  row:r=>[need(r[0],'identifiant'),agency(r[1]),day(r[3])||bad('date de demande manquante'),day(r[4]),amount(r[7]),need(r[8],'statut')]},
 c:{label:'Contrats de maintenance',table:'contracts',flows:[4],head:'contrat_id,client_ref,formule,date_debut,reconduction,prix_annuel_ht,nb_equipements,date_fin,statut,dernier_renouvellement',
  row:r=>[need(r[0],'identifiant'),r[0].startsWith('CT-LY')?'Lyon':'Paris',r[2].trim(),r[4].trim(),amount(r[5]),day(r[7]),need(r[8],'statut')]},
 g:{label:'Garanties constructeur',table:'claims',flows:[8],head:'demande_id,intervention_id,equipement_id,fabricant,ref_piece,date_demande,montant_reclame_ht,statut,avoir_ht,saisi_par',
  row:r=>[need(r[0],'identifiant'),r[1].startsWith('LY')?'Lyon':'Paris',r[1].trim(),r[4].trim(),day(r[5]),amount(r[6]),need(r[7],'statut'),r[8].trim()?amount(r[8]):0]},
 f:{label:'Factures Paris (Sage)',table:'debt',flows:[7,9],head:'numero,date_facture,client_ref,client_libelle,nature,intervention_id,contrat_id,montant_ht,tva,montant_ttc,date_echeance,date_reglement,nb_relances',
  row:(r,ref)=>debt(r[0],'Paris',r[10],r[11],amount(r[9]),r[12],r[5],ref)},
 y:{label:'Factures Lyon (EBP)',table:'debt',flows:[7,9],head:'n° pièce;date;code client;nature;réf. bon;total ht;total ttc;echéance;réglée le;relances',
  row:(r,ref)=>debt(r[0],'Lyon',r[7],r[8],amount(r[6]),r[9],r[4],ref)}
}
function completed(r,lyon){
 if(r[12].trim().toLowerCase()!=='terminee')bad('visite non terminée')
 const duration=r[11].trim().split('h')
 const minutes=duration.length===2?whole(duration[0])*60+whole(duration[1]):whole(r[11])
 if(minutes<=0)bad('durée à corriger')
 return [need(r[0],'bon'),lyon?'Lyon':'Paris',day(r[lyon?10:9])||bad('date manquante'),need(r[3],'client'),r[lyon?6:5],minutes,r[13]]
}
export function parse(text){
 const t=text.replace(/^\uFEFF/,''),nl=t.search(/\r?\n/),sep=(nl<0?t:t.slice(0,nl)).includes(';')?';':','
 const rows=[];let row=[],cell='',quoted=false
 for(let i=0;i<t.length;i++){
  const c=t[i]
  if(quoted){if(c==='"'){if(t[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=c;continue}
  if(c==='"')quoted=true
  else if(c===sep){row.push(cell);cell=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell=''}
  else cell+=c
 }
 row.push(cell);if(row.some(x=>x.trim()))rows.push(row)
 return {rows,sep}
}
const norm=h=>h.map(x=>x.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'')).join(',')
const headerMap=(head,kind)=>{
 const raw=head.map(h=>norm([h]))
 const required=kind.head.split(/[;,]/).map(h=>norm([h]))
 if(new Set(raw).size!==raw.length)return null
 const idx=required.map(h=>raw.indexOf(h))
 return idx.includes(-1)?null:idx
}
export function importFile(state,text,ref,staff){
 const {rows}=parse(text)
 if(rows.length<2)bad('Fichier vide ou sans ligne de données.')
 const type=Object.keys(kinds).find(k=>headerMap(rows[0],kinds[k]))
 if(!type)bad('Structure non reconnue. Formats acceptés : '+Object.values(kinds).map(k=>k.label).join(', ')+', avec les mêmes colonnes que les exports officiels.')
 const kind=kinds[type],width=rows[0].length,data=rows.slice(1),order=headerMap(rows[0],kind)
 if(data.length>5000)bad('Plus de 5 000 lignes : découper le fichier.')
 const current=merge(state),before=kind.flows.map(f=>analyse(f,'Ensemble',state).metrics)
 const known=kind.table==='shops'?current.shops:['t','z'].includes(type)?(state[kind.table]||{}):Object.fromEntries(current[kind.table].map(r=>[r[0],r]))
 const next={...state,[kind.table]:{...(state[kind.table]||{})}},rejected=[],added=[],changed=[],removed=[],same=[]
 data.forEach((r,i)=>{
  try{
   if(r.length!==width)bad(r.length+' colonnes au lieu de '+width)
   r=order.map(j=>r[j])
   let id,value=kind.row(r,ref,staff)
   const code=r[0].trim()
   if(!code||Object.hasOwn(Object.prototype,code)||code.length>100)bad('référence invalide')
   if(type==='z'){
     if(next.credits[value[0]]||state.cases?.some(c=>c.payments.some(p=>p.ref===value[0])))bad('référence bancaire déjà connue')
     if(!/^[A-Z0-9._/-]{2,100}$/.test(value[0])||!/^[-A-Z0-9./_]{2,60}$/.test(value[3]))bad('référence bancaire ou facture invalide')
   }
   if(type==='t'&&(current.calls.some(c=>c[0]===code)||next.callbacks[code]))bad('appel déjà connu')
   if(type==='d'){
     if(state.salesActions?.[code])bad('devis suivi dans l’espace')
     next.sales={...next.sales,[code]:[need(r[2],'client'),need(r[6],'objet'),r[11]]}
   }
   if(type==='b'&&state.cases?.some(c=>c.job===code))bad('créneau géré par le dossier')
   if(type==='b'&&state.cases?.some(c=>c.tech===value[6]&&c.day===value[2]&&state.plans?.[c.job]&&
      value[3].slice(0,5)<c.slot.slice(6)&&value[3].slice(6)>c.slot.slice(0,5)))bad('créneau déjà réservé par un dossier')
   if(type==='m'&&state.cases?.some(c=>c.part===code&&c.reserved))bad('réservation en cours pour cette pièce')
   if(type==='c'&&state.cases?.some(c=>c.origin==='ct/'+code&&c.step!=='closed'))bad('renouvellement déjà en cours')
   if((type==='f'||type==='y')&&state.cases?.some(c=>c.invoice===code))bad('rapprocher ce règlement dans le dossier ouvert')
   if(type==='c'||type==='f'||type==='y'){
    const client=r[type==='c'?1:2].trim()
    if(client)next.owners={...(next.owners||{}),[code]:client}
   }
   if(type==='f'||type==='y'){
    const paris=type==='f'
    const job=r[paris?5:4].trim()
    const issue=day(r[1]),due=day(r[paris?10:7]),paid=day(r[paris?11:8]),net=amount(r[paris?7:5]),total=amount(r[paris?9:6])
    if(!issue||issue>ref||due<issue||paid&&(paid<issue||paid>ref)||total<=0||net<=0||total<net)bad('dates ou montants incohérents')
    next.ledger={...next.ledger,[code]:[code,paris?'Paris':'Lyon',r[2].trim(),issue,due,paid,net,total,r.at(-1),job,r[paris?4:3].toLowerCase()]}
    if(job)next.invoiced={...(next.invoiced||{}),[job]:code}
   }
   if(kind.table==='toCheck'&&(current.billedJobs.includes(code)||next.invoiced?.[code]))bad('facture déjà liée')
   if(kind.table==='toCheck'&&state.cases?.some(c=>c.job===code||c.origin==='job/'+code))bad('visite déjà suivie dans un dossier')
   if(kind.table==='shops'){[id,value]=value}
   else if(value===null){id=r[0].trim();if(!known[id])return same.push(id);removed.push(id);next[kind.table][id]=null;return}
   else id=value[0]
   const old=known[id]
   if(!old)added.push(id);else if(JSON.stringify(old)!==JSON.stringify(value))changed.push(id);else return same.push(id)
   next[kind.table][id]=value
  }catch(e){rejected.push({line:i+2,reason:e.message})}
 })
 const flows=kind.flows.map((f,i)=>({flow:f,name:catalog[f].name,before:before[i],after:analyse(f,'Ensemble',next).metrics}))
 return {next,summary:{type,label:kind.label,rows:data.length,added:added.length,changed:changed.length,removed:removed.length,unchanged:same.length,rejected:rejected.length,
  examples:{added:added.slice(0,5),changed:changed.slice(0,5),removed:removed.slice(0,5)},errors:rejected.slice(0,5),flows,reference:ref}}
}
// Conséquences d’une validation complète sur les données partagées par les autres flux.
export function consequences(state,flow,row){
 const out={...state},notes=[]
 if(flow===0&&row){
  const plans={...(out.plans||{})},db=merge(state),p=db.plans.find(x=>x[0]===row.id)
  if(p){
   const plan=[...p]
   if(p[7]==='en_attente_piece'){
    const shop=[...(db.shops[p[8]]||[0,0,0])],i=p[1]==='Paris'?0:1
    if(shop[i]>0){shop[i]-=1;out.shops={...(out.shops||{}),[p[8]]:shop};notes.push('Pièce '+p[8]+' réservée au magasin '+p[1]+' ('+(shop[i]+1)+' → '+shop[i]+')')}
    else notes.push('Pièce '+p[8]+' : stock local nul, réservation confirmée hors export (transfert ou fournisseur)')
    plan[7]='planifiee';notes.push(p[0]+' repasse en planifié')
   }
   if(row.candidate){plan[6]=row.candidate;notes.push(p[0]+' réaffecté de '+p[6]+' à '+row.candidate)}
   plans[p[0]]=plan;out.plans=plans
  }
 }
 if(flow===7&&row?.held){out.cleared={...(out.cleared||{}),[row.id]:true};notes.push('Écart levé sur '+row.id+' : retiré de Contrats & litiges, relance de nouveau possible')}
 return {next:out,notes}
}
export function reassign(state,row,tech){
 if(!row.options?.includes(tech))bad(tech+' n’est pas libre sur ce créneau ou n’a pas le même poste.')
 const p=merge(state).plans.find(x=>x[0]===row.id),plan=[...p];plan[6]=tech
 return {next:{...state,plans:{...(state.plans||{}),[p[0]]:plan}},notes:[p[0]+' réaffecté de '+p[6]+' à '+tech]}
}
export function reserve(state,row){
 if(!row.blocked)bad('Ce dossier n’attend pas de pièce.')
 return consequences(state,0,{id:row.id})
}
// Mesures calculées uniquement à partir des décisions enregistrées et des montants des exports.
export function measures(log){
 const by={}
 for(const e of log.filter(e=>e.kind==='decision'&&e.final)){
  const m=by[e.flow]??={flow:e.flow,name:catalog[e.flow].name,accepted:0,refused:0,amounts:{},delays:[]}
  if(e.choice==='yes'){m.accepted++;if(e.amount)m.amounts[e.unit]=(m.amounts[e.unit]||0)+e.amount}else m.refused++
  if(e.delay>0)m.delays.push(e.delay)
 }
 return Object.values(by).map(({delays,...m})=>({...m,median:delays.length?delays.sort((a,b)=>a-b)[delays.length>>1]:null}))
}
