// Exécuter uniquement dans des espaces de test. Utilise des appels IA réels.
if (!process.argv.includes('--ia')) throw Error('Ajouter --ia pour autoriser les appels facturés.')
const base=process.env.BREVANE_URL||'https://brevane-kaoly.vercel.app'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
let session=randomBytes(32).toString('hex')
const v=await (await fetch(base+'/api/version')).json()
console.log('Version',v)
let revision=0,id,step
async function api(path,body,expected=200){
  const res=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','x-workspace':session},body:JSON.stringify({site:'Ensemble',flow:0,...body})})
  const raw=await res.text()
  if(res.status!==expected)throw Error(path+' '+body.action+' '+res.status+' '+raw.slice(0,200))
  return JSON.parse(raw)
}
async function call(action,role,form={},extra={},status=200){
 const result=await api('cycle',{id,revision,action,role,form,...extra},status)
 if(status!==200){console.log('refus',result.error);return}
 if(result.id)id=result.id
 if(result.revision!=null)revision=result.revision
 return result
}
async function read(){
 const data=await call('read')
 const c=data.current
 if(c){step=c.step;console.log(step,c.events.slice(-2).map(e=>e.role).join(' → '))}
 return c
}
const go=async(role,form)=>{await call('advance',role,form);return await read()}
const sav='Responsable SAV',stock='Magasinier',tech='Chef technique',acc='Comptabilité',bill='Facturation',ct='Responsable contrats'

for(const run of [
async()=>{
const data=await call('read')
console.log(data.counts,data.totals)
const claims=await api('data',{flow:8})
assert.equal(claims.report.rows.length,22)
assert.equal(claims.report.archive.filter(r=>r.label.startsWith('refus')).length,25)
await api('run',{flow:8,item:'GAR-00001'},409)
console.log('Garanties OK')
const pending=await call('read',undefined,{}, {group:'Revue SAV'})
assert.equal(pending.matches,1366)
const key=pending.items[0].key
await call('take',bill,{}, {key},409)
await call('take',sav,{}, {key})
assert.equal((await read()).step,'triage')
await call('advance',sav,{decision:'contrôle',note:'Vérification isolée'},{},409)
await go(sav,{decision:'reprise',kind:'Dépannage',note:'Visite à reprendre'})
assert.equal(step,'identify')
const body={site:'Paris',kind:'Dépannage',channel:'Appel',subject:'flaque devant la chambre froide + tous les matins',client:'CLI-19454'}
await call('new',sav,body)
await call('new',sav,body,{revision:0},409)
const refs=await call('resources')
assert.ok(refs.assets.some(x=>x[0]==='EQ-214795'))
await go(sav,{client:'CLI-19454',equipment:'EQ-214795'})
await go(sav,{priority:'P3',cover:'Hors contrat',coverProof:'Aucun contrat référencé dans le bon INT-IDF-2024-00079'})
await go(tech,{diagnosis:'Contrôler le dégivrage et le régulateur',needsQuote:'oui'})
await go('Administration des ventes',{quote:'165',manual:'Réglage régulateur, hors remplacement de pièce.'})
await go('Administration des ventes',{note:'Accord interne de test'})
await go(stock,{part:''})
await go('Planificateur',{tech:'E052',day:data.day,start:'09:10',end:'09:56',available:true})
await go('Technicien',{minutes:'46',result:'Résolu',report:'Dégivrage manuel + réglage régulateur, fonctionne. Surveiller.',cost:'0'})
await go(tech,{checked:true})
const prices={checked:true,net:'171',total:'205.2',due:data.day,note:'Tarif export Sage, contrôle technique isolé'}
await call('advance',bill,prices,{},409)
prices.extra='Accord de test pour un complément'
await call('advance',bill,{...prices,due:'2025-01-11'},{},409)
const invoice=await go(bill,prices)
assert.ok(invoice.invoiceDraft)
await call('advance',bill,{checked:true,invoice:'FA2024-000040',finalText:invoice.invoiceDraft},{},409)
await go(bill,{checked:true,invoice:'TEST-FA2024-000040',finalText:invoice.invoiceDraft})
await call('dispute',acc,{note:'Test de suspension'})
await call('remind',acc,{},{},409)
await go(sav,{note:'Contrôle de la référence source FA2024-000040'})
await call('remind',acc,{},{},409)
await call('advance',acc,{payment:'205.20',when:'2025-03-07',bank:'TEST-FA2024-000040',checked:true},{},409)
await call('advance',acc,{payment:'205.21',when:data.day,bank:'TEST-FA2024-000040',checked:true},{},409)
const closed=await go(acc,{payment:'205.2',when:data.day,bank:'TEST-FA2024-000040',checked:true})
assert.equal(closed.step,'closed')
assert.equal(closed.paid,20520)
console.log('OK test isolé, durée et montants de la facture historique, coût technique de test exclu des résultats')

},
async()=>{
const data=await call('read')
const form={site:'Paris',kind:'Dépannage',channel:'Appel',subject:'Glaçons creux sur machine à glace',client:'CLI-18356'}
const opened=await Promise.all([200,200].map(async()=>{const r=await fetch(base+'/api/cycle',{method:'POST',headers:{'Content-Type':'application/json','x-workspace':session},body:JSON.stringify({flow:0,site:'Paris',action:'new',revision:0,form,role:sav})}); return r.status}))
assert.deepEqual(opened.sort(),[200,409])
const initial=await call('read')
id=initial.cases[0].id
const start=async()=>{
 await go(sav,{client:'CLI-18356',equipment:'EQ-201435'})
 await go(sav,{priority:'P2',cover:'Hors contrat',coverProof:'Vérification manuelle de test'})
 await go(tech,{diagnosis:'Contrôle de la pompe',needsQuote:'non',agreement:'Accord de test'})
 await go(stock,{part:'POMPE-GLA-100'})
}
const slot={tech:'E052',day:data.day,start:'08:00',end:'10:00',available:true}
await start()
const first=id
await go('Planificateur',slot)
await call('advance',acc,{checked:true},{},409)
await go(stock,{checked:true})
const qty=async()=> (await call('resources')).stock
assert.equal(await qty(),11)
await call('new',sav,form)
await start()
await call('advance','Planificateur',slot,{},409)
id=first
await call('back','Technicien',{note:'Contrôle du retour de stock'})
assert.equal(await qty(),12)
console.log('Concurrence, rôles, conflit, réservation et restitution OK')
},
async()=>{
const data=await call('read')
assert.equal(data.unknown,234)
assert.equal(data.noFollow,755)
assert.equal(data.outstanding,195057596)
const target='FA2026-015281'
await call('take',acc,{}, {key:'debt/'+target})
const balance=await call('read')
assert.equal(balance.outstanding,data.outstanding)
assert.equal(balance.counts['Impayés'],2347)
await call('dispute',acc,{note:'Test de suspension'})
await call('remind',sav,{}, {},409)
await call('advance',sav,{note:'Vérification isolée de la reprise'})
await call('remind',acc)
assert.ok((await read()).reminder)
await call('followed',acc,{note:'Test isolé sans envoi'})
await call('remind',acc,{},{},409)
console.log('Encours constant, file décrémentée et litige bloquant')
await call('take',bill,{}, {key:'job/LY25-6159'})
assert.equal((await read()).estimate,19800)
await call('advance',bill,{checked:false}, {},409)
await call('take',ct,{}, {key:'ct/CT-IDF-0057'})
assert.equal((await read()).step,'offer')
const shared=await call('read')
assert.equal(shared.cases.length,3)
session=randomBytes(32).toString('hex')
assert.equal((await call('read')).cases.length,0)
console.log('Isolation OK')
}
]){
 session=randomBytes(32).toString('hex')
 revision=0
 id=undefined
 await run()
}
