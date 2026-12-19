// Un dossier synthétique dans un espace aléatoire. Toutes les rédactions utilisent
// le mode manuel. Aucune requête de génération, aucun envoi et aucun paiement réel.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'

const base=process.env.BREVANE_URL||'https://brevane-kaoly.vercel.app'
const workspace=randomBytes(32).toString('hex')
const headers={'Content-Type':'application/json','x-workspace':workspace,Origin:base}
const site='Ensemble'
const sav='Responsable SAV',lead='Chef technique',warehouse='Magasinier'
const billing='Facturation',finance='Comptabilité',sales='Administration des ventes'
let revision=0,id
async function api(action,role,form={},extra={},status=200,route='cycle'){
 const response=await fetch(base+'/api/'+route,{method:'POST',headers,body:JSON.stringify({site,flow:0,revision,action,role,form,id,...extra})})
 const result=await response.json()
 assert.equal(response.status,status,action+' · '+(result.error||response.status))
 if(status===200 && result.revision!=null)revision=result.revision
 return result
}
const read=()=>api('read')
async function advance(role,form,step){
 await api('advance',role,form)
 const {current}=await read()
 assert.equal(current.step,step)
 return current
}

const guarantees=await api('read',undefined,{}, {flow:8},200,'data')
assert.equal(guarantees.report.rows.length,22)
assert.equal(guarantees.report.archive.filter(r=>r.label.startsWith('refus')).length,25)
assert(!guarantees.report.rows.some(r=>r.id==='GAR-00001'))
console.log('Garanties · 22 en attente et 25 refusées archivées')

const initial=await read()
const {day}=initial
const request={site:'Paris',kind:'Dépannage',channel:'Appel',subject:'Test isolé du parcours de dépannage',client:'CLI-19454'}
id=(await api('new',sav,request)).id
assert(id)
await api('new',sav,request,{revision:0},409)
await advance(sav,{client:request.client,equipment:'EQ-214795'},'qualify')
await advance(sav,{priority:'P3',cover:'Hors contrat',coverProof:'Vérification manuelle isolée',manual:'Vérifier le régulateur et le cycle de dégivrage.'},'diagnosis')
await advance(lead,{diagnosis:'Contrôler le régulateur',needsQuote:'oui'},'quote')
await advance(sales,{quote:'165',manual:'Vérification du régulateur et réglage.'},'approval')
await advance(sales,{note:'Accord interne de test'},'stock')
await advance(warehouse,{part:'POMPE-GLA-100'},'plan')
await advance('Planificateur',{tech:'E052',day,start:'09:10',end:'09:56',available:true},'reserve')
await api('advance',finance,{checked:true},{},409)
await advance(warehouse,{checked:true},'visit')
console.log('Demande, contrôle de version, devis, planning et réservation vérifiés')
await advance('Technicien',{minutes:'46',result:'Résolu',report:'Remplacement de la pompe et essai de contrôle.',cost:'55',manual:'Contrôle du rapport et de la durée effectué.'},'control')
await advance(lead,{checked:true},'billing')
const prices={checked:true,net:'165',total:'198',due:day,note:'Test de facturation manuelle',manual:'Intervention et main-d’œuvre selon devis.'}
const invoice=await advance(billing,prices,'invoice')
const reference='TEST-'+randomBytes(6).toString('hex').toUpperCase()
await advance(billing,{checked:true,invoice:reference,finalText:invoice.invoiceDraft},'balance')
const balance=async()=>api('work',undefined,{}, {view:'bills',filter:'Toutes',search:reference})
assert.equal((await balance()).items[0].rest,19800)
await api('dispute',finance,{note:'Contrôle de la référence de facturation'})
await advance(sav,{note:'Vérification terminée par le SAV'},'balance')
const partial={payment:'98',when:day,bank:'TEST-A',checked:true}
await advance(finance,partial,'balance')
assert.equal((await balance()).items[0].rest,10000)
await api('advance',finance,partial,{},409)
const closed=await advance(finance,{...partial,payment:'100',bank:'TEST-B'},'closed')
assert.equal(closed.paid,19800)
assert.equal(closed.margin,11000)
assert.equal((await balance()).items[0].rest,0)
console.log('Facture, litige, solde partiel, doublon refusé, clôture et marge vérifiés')
const working=await api('work',undefined,{}, {view:'sales',filter:'À relancer'})
const quote=working.items.find(r=>!r.caseId)
assert(quote)
const action={view:'sales',id:quote.id,op:'follow'}
await api('operate',sales,{proof:'Exemple interne sans aucun envoi',message:'Test de suivi du devis.'},action)
const after=await api('work',undefined,{}, {view:'sales',filter:'À relancer',search:quote.id})
assert(!after.items.some(r=>r.id===quote.id))
console.log('Relance consignée, devis retiré de la file du jour')
