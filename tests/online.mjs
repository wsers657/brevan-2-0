import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
const base=process.env.BREVANE_URL||'https://brevane-kaoly.vercel.app'
const session=randomBytes(32).toString('hex')
const item='PLAN-2026-0058'
async function call(route,params={},expected=200){
 const response=await fetch(base+'/api/'+route,{method:'POST',headers:{'Content-Type':'application/json','x-workspace':session},body:JSON.stringify({flow:0,site:'Paris',item,...params})})
 const text=await response.text()
 assert.equal(response.status,expected,route+' '+response.status+' '+text.slice(0,100))
 return route==='run'?text.trim().split('\n').map(line=>JSON.parse(line)):JSON.parse(text)
}
assert.equal((await fetch(base)).status,200)
const version=await (await fetch(base+'/api/version')).json()
console.log('Version déployée',version)
assert.ok(version.ia&&version.base,'IA ou base non configurée')
for(let flow=0;flow<10;flow++){
 const counts=[]
 for(const site of ['Ensemble','Paris','Lyon']){
  const {report}=await call('data',{site,flow})
  assert.ok(report.rows.every(r=>site==='Ensemble'||r.site===site))
  counts.push(report.rows.length)
  if(flow===0&&site==='Paris'){
   const mission=report.rows.find(r=>r.id===item)
   assert.ok(mission.collision&&mission.blocked&&mission.here===12&&mission.detail.includes('PLAN-2026-0007'))
  }
 }
 assert.equal(counts[0],counts[1]+counts[2])
 console.log('Flux',flow+1,counts)
}
if(process.argv.includes('--ia')){
 for(const choice of ['no','yes']){
   const events=await call('run')
   const {last,error}=events.at(-1)
   assert.ok(last,error)
   assert.equal(last.steps.length,8)
   assert.ok(last.ai.checked,'avis IA non contrôlé par le serveur')
   console.log(last.ai.model,last.ai.tokens,'jetons ·',events.length,'événements')
   const run=last.id
   await call('review',{run,phase:'review',choice:'yes',role:'Planificateur'},409)
   await call('review',{run,phase:'stock',choice,role:'Planificateur'},403)
   await call('review',{run,phase:'stock',choice,role:'Magasinier'})
   const done=await call('review',{run,phase:'review',choice:'yes',role:'Planificateur'},choice==='no'?409:200)
   if(choice==='yes'){
    assert.ok(done.notes.some(n=>n.includes('réservée'))&&done.notes.some(n=>n.includes('réaffecté')),'conséquences absentes')
    const after=await call('data')
    const mission=after.report.rows.find(r=>r.id===item)
    assert.ok(mission.here===11&&!mission.blocked&&mission.tech!=='E052'&&after.baseline,'planning non mis à jour')
    const {report:stock}=await call('data',{flow:1})
    console.log('Conséquences',done.notes.join(' · '),'· stock Paris',stock.metrics)
   }
   const restored=await call('data',{run})
   assert.equal(restored.last.reviews.length,choice==='no'?1:2)
   assert.equal(restored.last.ai.message,last.ai.message)
   assert.equal((await call('data',{run,site:'Lyon'})).last,null)
   console.log(choice,'historique et isolation vérifiés')
 }
}
if(process.argv.includes('--ia')){
 const text='ref,stock_gennevilliers,stock_venissieux,seuil_reappro\nVEVAP-KAL-100,0,0,2\nX,a,b,c\n'
 const imp=await call('import',{name:'test-stock.csv',text,role:'Magasinier'})
 assert.equal(imp.type,'m');assert.equal(imp.changed,1);assert.equal(imp.rejected,1)
 console.log('Import',imp.label,imp.flows.map(f=>f.name+' '+JSON.stringify(f.before)+' → '+JSON.stringify(f.after)).join(' | '),'· IA :',imp.ai.message||imp.ai.error)
 const journal=await call('journal')
 assert.ok(journal.imports.length===1&&journal.measures.length===1)
 await call('import',{name:'x.csv',text:'a,b\n1,2'},400)
 console.log('Journal',journal.log.length,'entrées')
}
