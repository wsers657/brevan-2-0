import base from './data/base.json' with {type:'json'}
// db = exports officiels + données de l’espace (imports, réaffectations, réservations), recalculé à chaque appel.
let db=base,cleared=new Set()
import {catalog} from './catalog.js'
const euro=n=>(n/100).toLocaleString('fr-FR',{style:'currency',currency:'EUR'})
const sum=(list,i)=>list.reduce((s,r)=>s+r[i],0)
const date=d=>d?d.split('-').reverse().join('/'):'Non daté'
const row=(id,site,label,value,detail,action,extra={})=>({id,site,label,value,detail,action,...extra})
// explain() n'est pas sérialisé : le serveur l'appelle pour le seul dossier exécuté.
const step=(title,text,ok=true)=>({title,text,ok})
const review=role=>[{phase:'review',role,question:'Retenir cette proposition pour revue métier ?'}]
const result=(rows,a,b,metrics)=>({rows,a,b,metrics})
const matches=(site,s)=>site==='Ensemble'||s===site
const select=(key,site)=>db[key].filter(r=>matches(site,r[1]))
const key=p=>p[6]+p[2]+p[3]
const span=h=>h.split('-').map(t=>{const [a,b]=t.split(':');return a*60+Number(b)})
const overlap=(x,y)=>{const [a,b]=span(x),[c,e]=span(y);return a<e&&c<b}
const stock=(ref,site)=>{const s=db.shops[ref];return s?[s[site==='Paris'?0:1],s[site==='Paris'?1:0]]:[null,null]}
function planning(site,conflictsOnly=false){
 const plans=select('plans',site), slots=new Map()
 for(const p of db.plans) slots.set(key(p),[...slots.get(key(p))||[],p])
 const conflicts=new Set(),waiting=plans.filter(p=>p[7]==='en_attente_piece')
 const local=waiting.filter(p=>stock(p[8],p[1])[0]>0).length
 const rows=plans.map(p=>{
   const [id,s,d,h,type,priority,tech,status,ref,equip]=p
   const other=slots.get(key(p)).filter(q=>q!==p)
   if(other.length) conflicts.add(key(p))
   const [here,away]=stock(ref,s)
   const blocked=status==='en_attente_piece', collision=other.length>0
   const kit=db.vans.find(v=>v[0]===tech&&v[1]===ref)
   const options=Object.keys(db.staff).sort().filter(t=>t!==tech&&db.staff[t][0]===s&&db.staff[t][1]===db.staff[tech]?.[1]&&db.work[t+d]==='travail'&&!db.plans.some(q=>q!==p&&q[6]===t&&q[2]===d&&overlap(q[3],h)))
   const candidate=options[0]
   const move=collision&&other.some(q=>q[5]<priority||q[5]===priority&&q[0]<id)
   const suggestion=move?(candidate?'Étudier '+candidate+' sur ce créneau, même poste et libre dans l’export. Vérifier habilitation, trajet et accord.':'Chercher un autre créneau avec le client.'):
      collision?'Préserver la priorité et revoir le créneau concurrent.':'Vérifier la disponibilité et le rendez-vous.'
   const action=(blocked?(here?'Faire compter la pièce. ':away?'Étudier un transfert intersite. ':'Vérifier le délai fournisseur. '):'')+suggestion
   return row(id,s,collision?'Double affectation':blocked?'Attente pièce':status==='en_cours'?'En cours':'Planifiée',tech+' · '+priority,
    date(d)+' · '+h+' · '+type+' · '+equip+' · '+(db.work[tech+d]||'disponibilité inconnue')+(collision?' · Même créneau que '+other.map(q=>q[0]+' '+q[5]).join(', '):''),
    action,{time:date(d)+' · '+h,collision,options,status,tech,blocked,ref,here,away,kit:kit?.[2],rank:Number(collision)*4+Number(blocked)*2+Number(here>0),candidate:move?candidate:null,
    gates:blocked?[{phase:'stock',role:'Magasinier',question:'La pièce a-t-elle été vérifiée et réservée pour ce dossier ?'},...review('Planificateur')]:review('Planificateur'),
    explain:()=>[
     step('Créneau',date(d)+' · '+h+' · '+tech+' · '+(db.work[tech+d]||'disponibilité inconnue'),db.work[tech+d]==='travail'),
     step('Conflit',collision?'Même créneau que '+other.map(q=>q[0]+' '+q[5]).join(', '):'Aucun autre dossier sur ce créneau',!collision),
     step('Pièce',(ref||'Aucune pièce')+(blocked?' · en attente':'')+' · '+s+' '+(here??'?')+' · autre agence '+(away??'?'),!blocked||here>0),
     step('Véhicule',kit?'Véhicule de '+tech+' : '+kit[2]+' / '+kit[3]+' '+ref:'Aucune ligne de kit pour '+(ref||'cette pièce'),!blocked||!!kit&&kit[2]>0),
     step('Remplaçant',move?(candidate?candidate+' · même poste, présent, aucun créneau qui chevauche':'Aucun collègue libre trouvé'):collision?'Ce dossier garde la priorité':'Non nécessaire',!move||!!candidate)
    ]})
 }).sort((a,b)=>b.rank-a.rank||a.id.localeCompare(b.id))
 const list=conflictsOnly?rows.filter(r=>r.collision):rows
 return result(list,plans.length+' visites · '+conflicts.size+' créneaux partagés',
   conflictsOnly?list.filter(r=>r.candidate).length+' alternatives à vérifier':local+' sur '+waiting.length+' attentes avec stock local',
   [['Visites',plans.length],['Conflits',conflicts.size],['Attentes',waiting.length],['Stock local',local],['Remplaçants',rows.filter(r=>r.candidate).length]])
}
function kits(site){
 const vans=db.vans.filter(r=>db.staff[r[0]]&&matches(site,db.staff[r[0]][0]))
 const rows=vans.filter(r=>r[2]<r[3]).map(([t,ref,q,target])=>{
   const s=db.staff[t][0],[here,away]=stock(ref,s)
   return row(t+' · '+ref,s,'Kit incomplet',q+' / '+target,'Magasin local '+here+' · autre agence '+away,
     here>=target-q?'Contrôler le stock physique puis proposer '+(target-q)+' unité(s).':'Vérifier les réservations et le délai de réassort.',{ref,here,away,gates:review('Magasinier'),
     explain:()=>[step('Kit',t+' · '+ref+' · '+q+' / '+target,false),step('Magasin local',s+' · '+(here??'?'),here>0),step('Autre agence',(s==='Paris'?'Lyon':'Paris')+' · '+(away??'?'),away>0),
      step('Réassort',here>=target-q?(target-q)+' unité(s) disponibles localement':away>0?'Transfert intersite à étudier':'Délai fournisseur à vérifier',here>=target-q)]})
 })
 const ok=rows.filter(r=>r.here>0).length
 return result(rows,vans.length+' lignes de kits',ok+' avec stock local positif',[['Lignes',vans.length],['Sous cible',rows.length],['Stock local',ok]])
}
function reports(site){
 const list=select('reports',site)
 const rows=list.map(([id,s,d,type,min,res,text])=>row(id,s,min<=0?'Durée incohérente':!text?'Rapport absent':'Non résolu',
   min+' min',date(d)+' · '+type+' · '+res,'Faire confirmer la durée, le diagnostic et la suite par le technicien.',{gates:review('Chef technique'),
   explain:()=>[step('Bon',id+' · '+date(d)+' · '+type),step('Durée',min+' min',min>0),step('Compte rendu',text?'Présent':'Absent',!!text),step('Résultat',res.replaceAll('_',' '),res!=='non_resolu')]}))
 return result(rows,'Bons terminés uniques sur 12 mois',rows.length+' à revoir',[['À revoir',rows.length],['Durée ≤ 0',list.filter(r=>r[4]<=0).length],['Sans texte',list.filter(r=>!r[6]).length]])
}
function quotes(site){
 const list=select('quotes',site),silent=list.filter(r=>r[5]==='sans_reponse')
 const origin=new Map(db.requests.map(r=>[r[4],r]))
 const rows=list.filter(r=>['sans_reponse','a_envoyer'].includes(r[5])).sort((a,b)=>b[2].localeCompare(a[2])).map(([id,s,d,sent,n,state])=>row(id,s,sent?'Sans réponse':'À préparer',euro(n)+' HT',
   'Demandé le '+date(d)+' · '+(sent?'envoi le '+date(sent):'envoi non renseigné'),
   sent?'Vérifier la validité du prix et les derniers échanges avant relance.':'Compléter le contenu, le prix et la durée de validité avant envoi.',{gates:review('Administration des ventes'),terrain:origin.has(id),amount:n,unit:'HT',
   explain:()=>{const o=origin.get(id);return [step('Demande',id+' · '+date(d)),step('Envoi',sent?'Envoyé le '+date(sent)+' · sans réponse':'Non envoyé',!!sent),step('Montant',euro(n)+' HT'),
    step('Origine terrain',o?'Demandé lors de '+o[0]+' le '+date(o[2])+' ('+o[3]+')':'Aucune intervention liée')]}}))
 const field=rows.filter(r=>r.terrain).length
 return result(rows,list.length+' demandes sur 12 mois',silent.length+' sans réponse · '+field+' nées sur le terrain',[['Demandes',list.length],['Sans réponse',silent.length],['Nées sur le terrain',field],['Offres sans réponse HT',euro(sum(silent,4))]])
}
function contracts(site){
 const list=select('contracts',site).filter(r=>r[5]>='2025-12-01'&&r[5])
 const due=list.filter(r=>r[3]==='expresse'&&r[6]==='échu non renouvelé')
 return result(due.map(([id,s,f,,n,d])=>row(id,s,f,euro(n)+' HT','Expiré le '+date(d)+' · reconduction expresse','Rechercher un nouveau contrat et vérifier l’accord écrit avant toute offre.',{gates:review('Responsable contrats'),amount:n,unit:'HT',
  explain:()=>[step('Contrat',id),step('Formule',f+' · '+euro(n)+' HT par an'),step('Échéance','Expiré le '+date(d),false),step('Reconduction','Expresse · aucun renouvellement enregistré',false)]})),
  list.length+' fins connues depuis décembre 2025',due.length+' expirés à revoir',[['Expirés à revoir',due.length],['Anciens tarifs annuels HT',euro(sum(due,4))]])
}
function missing(site){
 const list=select('missing',site)
 const price=m=>6900+4300*Math.max(2,Math.ceil(m/30))
 return result(list.map(([id,s,d,m])=>row(id,s,'Sans facture repérée',euro(price(m))+' HT',date(d)+' · '+m+' min · hors pièces et majorations','Vérifier les comptes liés, forfaits et factures groupées avant toute émission.',{gates:review('Facturation'),amount:price(m),unit:'HT',
   explain:()=>[step('Bon',id+' · dépannage résolu le '+date(d)+' · '+m+' min'),step('Couverture','Aucun contrat ni équipement couvert pour ce client'),step('Pièces','Aucune pièce saisie'),
    step('Factures J+42','Aucune facture du client dans les 42 jours',false),step('Tarif grille','69 € + '+Math.max(2,Math.ceil(m/30))+' × 43 € = '+euro(price(m))+' HT (grille Lyon 2026)')]})),
   site==='Paris'?'Périmètre limité à Lyon':'DEP en semaine · Lyon',list.length+' sans facture à J+42',[['Bons à vérifier',list.length],['Base théorique HT',euro(list.reduce((a,r)=>a+price(r[3]),0))]])
}
function checks(site){
 const list=select('checks',site)
 const rows=list.map(([id,s,job,ct,f,n,cost,m,d])=>{
   const delta=n-(f==='Premium'?0:cost)
   return row(id,s,'Retour · '+f,euro(delta)+' HT',date(d)+' · '+job+' · '+ct+' · '+m+' min · facture '+euro(n)+' HT · pièces catalogue '+euro(cost)+' HT',
    'Suspendre la relance et contrôler la couverture, les lignes groupées et les contestations. Écart indicatif.',{gates:review('Responsable SAV'),amount:delta,unit:'HT',
    explain:()=>[step('Retour',job+' · '+date(d)+' · '+m+' min'),step('Contrat',ct+' · '+f+' · actif à cette date'),step('Pièces catalogue',f==='Premium'?'Incluses en Premium':euro(cost)+' HT dues'),
     step('Facture',id+' · '+euro(n)+' HT'),step('Écart',euro(delta)+' HT au-delà de la formule',delta===0)]})
 }).filter(r=>r.value!==euro(0)+' HT'&&!cleared.has(r.id))
 return result(rows,list.length+' retours sous contrat',rows.length+' écarts à instruire',[['Rapprochés',list.length],['Écarts',rows.length]])
}
function collection(site){
 const list=select('debt',site),held=new Set(checks(site).rows.map(r=>r.id))
 for(const id of Object.keys(db.contested))if(!cleared.has(id))held.add(id)
 for(const c of db.activeDisputes||[])held.add(c)
 const rows=list.map(([id,s,d,n,count,job])=>row(id,s,held.has(id)?'À suspendre':count===''?'Suivi inconnu':count+' relance(s)',euro(n)+' TTC','Échéance '+date(d)+' · '+(job||'sans bon lié'),
   held.has(id)?'Contrôler le litige, les courriels et la couverture avant toute démarche.':'Rapprocher règlement, contestation et dernière relance avant contact.',{held:held.has(id),amount:n,unit:'TTC',
   gates:held.has(id)?[{phase:'sav',role:'Responsable SAV',question:'L’écart sur ce retour sous contrat est-il levé ?'},...review('Comptabilité')]:review('Comptabilité'),
   explain:()=>[step('Échéance',id+' · '+date(d)+' · '+euro(n)+' TTC',false),step('Relances',count===''?'Suivi inconnu':count+' relance(s)',count!==''),step('Bon lié',job||'Aucun bon lié'),
    step('Litige',held.has(id)?'Écart contractuel ou contestation à instruire':'Aucun écart détecté',!held.has(id))]}))
 return result(rows,list.length+' échéances ouvertes',rows.filter(r=>held.has(r.id)).length+' écarts sur retours',[['Échues',list.length],['Restant TTC',euro(sum(list,3))],['Suivi inconnu',list.filter(r=>r[4]==='').length]])
}
function claims(site){
 const list=select('claims',site),pending=list.filter(r=>r[6]==='en attente')
 const archive=list.filter(r=>r[6]!=='en attente').map(([id,s,job,ref,d,n,state,credit])=>
   row(id,s,state,euro(n)+' HT',date(d)+' · '+job+' · '+ref+' · avoir '+euro(credit),''))
 const report=result(pending.map(([id,s,job,ref,d,n,state,credit])=>row(id,s,state,euro(n)+' HT',date(d)+' · '+job+' · '+ref+' · avoir '+euro(credit),
   'Vérifier les justificatifs et le suivi constructeur.',{gates:review('Achats'),amount:n,unit:'HT',
   explain:()=>[step('Demande',id+' · '+date(d)+' · '+job),step('Pièce',ref+' · '+euro(n)+' HT réclamés'),step('État',state,false),step('Avoir',euro(credit)+' obtenus',credit>0)]})),
  list.length+' demandes',pending.length+' en attente',[['Demandes',list.length],['En attente',pending.length],['Réclamé en attente HT',euro(sum(pending,5))]])
 return {...report,archive}
}
function direction(site){
 const rows=['Paris','Lyon'].filter(s=>matches(site,s)).flatMap(s=>[planning(s),quotes(s),collection(s)].map((synth,i)=>{
  const [label,value]=synth.metrics[[1,2,1][i]]
  return row(s+' · '+label,s,['Capacité','Offres','Trésorerie'][i],String(value),synth.a+' · '+synth.b,['Arbitrer les créneaux.','Revoir les devis sans réponse.','Prioriser les vérifications de règlement.'][i],{gates:review('Direction')})
 }))
 const parts=['Paris','Lyon'].filter(s=>matches(site,s)).map(s=>[s,planning(s),quotes(s),collection(s)])
 for(const r of rows)r.explain=()=>[step('Capacité',parts.map(([s,p])=>s+' : '+p.a).join(' · ')),step('Offres',parts.map(([s,,q])=>s+' : '+q.b).join(' · ')),step('Trésorerie',parts.map(([s,,,c])=>s+' : '+c.a+' · '+c.metrics[1][1]).join(' · '))]
 return result(rows,planning(site).a,collection(site).a,[planning(site).metrics[1],quotes(site).metrics[2],collection(site).metrics[1]])
}
const supervisors=[
 (id,s)=>[planning,kits,reports][id](s),
 (id,s)=>[quotes,contracts][id-3](s),
 (id,s)=>[missing,checks,collection,claims][id-5](s),
 (_,s)=>direction(s)
]
// Fusionne les données de l’espace : une ligne importée remplace celle de même identifiant, null la retire.
export const tables=['plans','quotes','contracts','claims','debt','toCheck']
export function merge(state){
 if(!state)return base
 const out={...base}
 for(const k of tables){
  const o=state[k];if(!o||!Object.keys(o).length)continue
  const seen=new Set()
  out[k]=base[k].map(r=>{seen.add(r[0]);return Object.hasOwn(o,r[0])?o[r[0]]:r}).filter(Boolean)
  for(const [id,r] of Object.entries(o))if(!seen.has(id)&&r)out[k].push(r)
 }
 if(state.shops)out.shops={...base.shops,...state.shops}
 if(state.invoiced)out.missing=base.missing.filter(r=>!state.invoiced[r[0]])
 if(state.cases?.length){
  out.activeDisputes=state.cases.filter(c=>c.dispute&&c.invoice).map(c=>c.invoice)
  const balances=new Map(out.debt.map(r=>[r[0],r]))
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date())
  for(const c of state.cases){
   if(!c.invoice)continue
   if(c.paid===c.total||c.due>=day)balances.delete(c.invoice)
   else {
    const count=balances.get(c.invoice)?.[4]??'0'
    balances.set(c.invoice,[c.invoice,c.site,c.due,c.total-c.paid,c.followCount?String(Number(count)+c.followCount):count,c.job||c.source])
   }
  }
  out.debt=[...balances.values()]
 }
 return out
}
export function analyse(flow,site,state){
 db=merge(state);cleared=new Set(Object.keys(state?.cleared||{}))
 try{
  const meta=catalog[flow], r=supervisors[meta.g](flow,site)
  const files=[...meta.keys].map(k=>db.sources[k])
  return {...r,files,url:db.url}
 }finally{db=base;cleared=new Set()}
}
