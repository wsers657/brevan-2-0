import {analyse} from './engine.js'
import {importFile,consequences,reassign,reserve,measures,kinds} from './workspace.js'
import base from './data/base.json' with {type:'json'}
import {catalog} from './catalog.js'
import {storeFor} from './store.js'
import {CaseError,execute,readDesk,resources} from './cycle.js'
import {assistant,persist,prepareDue} from './agents.js'
import {account,identity,members} from './accounts.js'
import {overview,modify} from './operations.js'
import {stages} from './stages.js'
import assets from './data/assets.json' with {type:'json'}

const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join('')
const json=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store'}})
const reject=(error,status=400)=>json({error},status)
const encode=new TextEncoder()
const jobs=[
 'Propose un ordre de vérification avant le départ et un repli si le stock est démenti.',
 'Propose le contrôle du kit avant tout prélèvement.',
 'Prépare les questions du chef technique pour fiabiliser le rapport.',
 'Rédige un bref brouillon de relance ou de demande de précision, sans engagement ni coordonnées. Si le devis est né sur le terrain, propose une question de découverte.',
 'Prépare une demande de confirmation pour le renouvellement, sans supposer un accord.',
 'Prépare les vérifications comptables avant facturation.',
 'Explique le rapprochement du retour et la justification à demander au SAV.',
 'Prépare une vérification avant relance. En cas de litige, ne rédige aucune relance.',
 'Liste les justificatifs à vérifier avec le constructeur, sans déduire une éligibilité.',
 'Propose un arbitrage opérationnel mesurable sans additionner les indicateurs.'
]
const questions={
 stock:'Le magasinier a-t-il vérifié et réservé la pièce physique pour cette mission ?',
 trajet:'Le temps de trajet permet-il de respecter le rendez-vous ?',
 habilitation:'Le planificateur a-t-il vérifié les habilitations et les autres engagements du technicien ?',
 priorite:'Quelle mission doit garder ce créneau selon le délai contractuel et la priorité ?',
 client:'Le client a-t-il confirmé la disponibilité du site sur ce créneau ?'
}
const squash=t=>String(t).replace(/[\s\u00a0\u202f]/g,'').toLowerCase()
// Chiffres et références cités par le modèle, à retrouver mot pour mot dans les données transmises.
function unsupported(message,facts){
 const source=squash(facts)
 const cited=[...message.matchAll(/[A-Z]{2,}[A-Z0-9]*-[A-Z0-9-]+|\bE\d{3}\b|\d(?:[\d\s\u00a0\u202f.,]*\d)?/g)].map(m=>m[0].replace(/[.,]$/,''))
 return cited.filter(c=>!source.includes(squash(c)))
}
async function advice(env,meta,site,report,item,retry=false){
 const planning=meta.id===0
 const allowed=Object.keys(questions).filter(k=>(k!=='stock'||item.blocked)&&(k!=='priorite'||item.collision))
 const instruction=planning?'Sélectionne les deux contrôles prioritaires dans le bon ordre pour ce dossier. Réponds uniquement en JSON avec la clé controles contenant deux identifiants distincts parmi '+JSON.stringify(allowed)+'. Les sens sont '+JSON.stringify(questions)+'. Toute attente de pièce exige stock en premier. Un autre technicien ne résout jamais une rupture.':jobs[meta.id]
 const {explain,gates,...dossier}=item
 const facts=JSON.stringify({agence:site,acteur:meta.role,indicateurs:report.metrics,dossier,controles:explain?explain():[]})
 const response=await fetch('https://api.openai.com/v1/chat/completions',{
  method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},
  signal:AbortSignal.timeout(24000),
  body:JSON.stringify({model:'gpt-4o-mini',temperature:0,max_tokens:200,...(planning?{response_format:{type:'json_object'}}:{}),messages:[
    {role:'system',content:'Tu assistes le service '+meta.group+' de Brévane. '+instruction+' Français courant, maximum 55 mots, sans markdown. Uniquement les faits fournis. Énonce une proposition pour le dossier sélectionné. Ne crée aucun montant, référence, date, identité ou action réalisée. Aucune promesse de gain. Seul un humain décide.'+(retry?' N’écris aucun chiffre ni aucune référence.':'')},
    {role:'user',content:facts}
  ]})
 })
 if(!response.ok)throw Error('OpenAI indisponible ('+response.status+').')
 const data=await response.json(),message=data.choices?.[0]?.message?.content?.trim()
 if(!message||data.choices[0].finish_reason!=='stop') throw Error('Réponse IA incomplète.')
 if(planning){
   const ids=JSON.parse(message).controles
   if(!Array.isArray(ids)||ids.length!==2||new Set(ids).size!==2||!ids.every(id=>allowed.includes(id))||(item.blocked&&ids[0]!=='stock')) throw Error('Réponse IA hors des contrôles autorisés.')
   return {message:ids.map(id=>questions[id]).join(' '),tokens:data.usage?.total_tokens,model:data.model,checked:true}
 }
 const extra=unsupported(message,facts)
 if(extra.length){
   if(!retry)return advice(env,meta,site,report,item,true)
   throw Error('Réponse IA écartée : elle cite '+extra.slice(0,3).join(', ')+', absent des données transmises.')
 }
 return {message,tokens:data.usage?.total_tokens,model:data.model,checked:true,control:'faits'}
}
const roles=[...new Set(catalog.map(m=>m.role).concat(['Magasinier','Responsable SAV','Technicien']))]
async function ask(env,system,facts,retry=false){
 const response=await fetch('https://api.openai.com/v1/chat/completions',{
  method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(24000),
  body:JSON.stringify({model:'gpt-4o-mini',temperature:0,max_tokens:220,messages:[{role:'system',content:system+(retry?' N’écris aucun chiffre ni aucune référence.':'')},{role:'user',content:facts}]})
 })
 if(!response.ok)throw Error('OpenAI indisponible ('+response.status+').')
 const data=await response.json(),message=data.choices?.[0]?.message?.content?.trim()
 if(!message||data.choices[0].finish_reason!=='stop')throw Error('Réponse IA incomplète.')
 const extra=unsupported(message,facts)
 if(extra.length){if(!retry)return ask(env,system,facts,true);throw Error('Réponse IA écartée : elle cite '+extra.slice(0,3).join(', ')+', absent des données transmises.')}
 return {message,tokens:data.usage?.total_tokens,model:data.model,checked:true,control:'faits'}
}
const cap=list=>list.slice(0,300)
async function requestApi(req,env,path){
 const key=req.headers.get('x-workspace')||''
 const origin=req.headers.get('origin')
 if(origin&&origin!==new URL(req.url).origin)return reject('Origine non autorisée.',403)
 if(path!=='/api/account'&&!/^[a-f0-9]{64}$/.test(key))return reject('Espace absent.',403)
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reject('Format non accepté.',415)
 if(Number(req.headers.get('content-length'))>(path==='/api/import'?1250000:path==='/api/voice'?3700000:10000))return reject(path==='/api/import'?'Fichier trop lourd (1 Mo maximum).':'Requête trop grande.',413)
 const body=await req.json()
 const db=storeFor(env)
 if(!db)return reject('Base commune non configurée.',503)
 if(path==='/api/account')return account(req,db,body,base.staff)
 const user=await identity(req,db)
 if((req.headers.get('x-member')||'')!==(user?.login||''))return reject('Session expirée ou modifiée. Recharger la page.',401)
 if(user&&body.role&&body.role!==user.role)return reject('Métier non autorisé.',403)
 if(user)body.role=user.role
 const actor=user?user.name+' (@'+user.login+')':body.role||'Démonstration'
 const {site,flow,run,item,phase,choice,role}=body
 if(role!==undefined&&!roles.includes(role))return reject('Rôle inconnu.')
 const meta=catalog[flow]
 if(!Number.isInteger(flow)||!meta||!['Paris','Lyon','Ensemble'].includes(site))return reject('Périmètre inconnu.')
 const workspace=user?'team-'+user.team:await digest(encode.encode(key))
 if(path==='/api/voice'){
   if(!['Responsable SAV','Technicien'].includes(role))return reject('Réservé au SAV et au technicien.',403)
   if(!env.OPENAI_API_KEY)return reject('Transcription indisponible.',503)
   const {clip,mime}=body
   if(typeof clip!=='string'||clip.length>3500000||!['audio/mp4','audio/webm','audio/wav','audio/mpeg','audio/ogg'].includes(mime))return reject('Format audio ou taille non pris en charge.')
   const day=new Date().toISOString().slice(0,10)
   for(const [k,n] of [[workspace,40],['total',300]])if(!await db.spend(k+day,n))return reject('Plafond IA atteint.',429)
   const fd=new FormData()
   fd.set('model','gpt-transcribe');fd.set('language','fr')
   fd.set('file',new Blob([Buffer.from(clip,'base64')],{type:mime}),'note.'+(mime==='audio/mpeg'?'mp3':mime.split('/')[1]))
   const response=await fetch('https://api.openai.com/v1/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY},body:fd,signal:AbortSignal.timeout(30000)})
   if(!response.ok)return reject('Transcription indisponible ('+response.status+'). Saisir le texte.',503)
   const result=await response.json()
   return json({text:result.text,model:'gpt-transcribe'})
 }
 let state=await db.state(workspace)
 const save=async next=>{await persist(db,workspace,next);state=next}
 const log=entry=>({...entry,at:Date.now(),role,actor})
 const ai=assistant(env,db,workspace)
 if(path==='/api/cycle'){
   if(body.action==='work')return json(overview(state,body,user))
   if(body.action==='read')return json(readDesk(state,body))
   if(body.action==='resources')return json(resources(state,body))
   if(body.revision!==(state.revision||0))return reject('Dossier actualisé ailleurs. Rechargez la sélection.',409)
   if(body.action==='operate'){
     const changed=await modify(state,body,ai,actor)
     const linked=changed.id&&state.cases?.find(c=>c.id===changed.id)
     if(linked)linked.events[0].actor=actor
     state.log=cap([log({kind:'outreach',text:changed.text}),...(state.log||[])])
     await save(state)
     return json({...changed,revision:state.revision})
   }
   const before=state.cases?.find(c=>c.id===body.id)
   const oldStep=before?.step,start=before?.events.length||0
   if(user?.tech&&role==='Technicien'&&before?.tech!==user.tech)return reject('Cette mission est attribuée à un autre technicien.',403)
   let result
   if(body.action==='assign'){
     if(!user||!before||oldStep==='closed'||(!user.admin&&user.role!==stages[oldStep][1]))return reject('Affectation interdite.',403)
     const owner=(await members(db,user)).find(u=>u.login===body.login&&u.role===stages[oldStep][1]&&(!u.tech||u.tech===before.tech))
     if(!owner)return reject('Membre incompatible avec l’étape.')
     before.owner=owner
     before.updated=new Date().toISOString()
     before.events.push({role,action:'Attribution nominative',detail:owner.name,at:before.updated})
     result=before
   }else{
     if(user&&before?.owner&&before.owner.login!==user.login&&body.action!=='new'&&body.action!=='take'&&body.action!=='expiry')return reject('Dossier attribué à '+before.owner.name+'.',403)
     if(user&&before?.step==='balance'&&body.action==='advance'){
       const ref=String(body.form?.bank||'').trim().toUpperCase()
       const credit=state.credits?.[ref]
       if(!Array.isArray(credit)||credit[1]!==body.form.when||credit[2]!==Math.round(Number(String(body.form.payment).replace(',','.'))*100)||credit[3]!==before.invoice)
         return reject('Mouvement absent du relevé importé par la direction ou données différentes.',409)
     }
     result=await execute(state,{...body,automatic:false},ai)
     if(result.step!==oldStep)delete result.owner
   }
   if(result.events){
     for(const e of result.events.slice(result.id===before?.id?start:0))if(!e.role.startsWith('gpt'))e.actor=actor
     if(user&&result.step!=='closed'&&!result.owner){
       const pool=(await members(db,user)).filter(m=>m.role===stages[result.step][1]&&(!m.tech||m.tech===result.tech))
       if(pool.length===1)result.owner=pool[0]
     }
   }
   const entry=log({kind:'cycle',text:result.id?result.id+' · '+result.events.at(-1).action:body.key+' · renouvellement programmé au '+result.scheduled})
   state.log=cap([entry,...(state.log||[])])
   await save(state)
   return json({id:result.id,scheduled:result.scheduled,revision:state.revision})
 }
 if(path==='/api/journal')return json({log:state.log||[],imports:state.imports||[],measures:measures(state.log||[]),formats:Object.values(kinds).map(k=>k.label)})
 if(path==='/api/import'){
   if(typeof body.text!=='string'||typeof body.name!=='string')return reject('Fichier absent.')
   let result
   try{result=importFile(state,body.text,new Date().toISOString().slice(0,10),base.staff)}catch(e){return reject(e.message)}
   const {next,summary}=result
   const owners={f:'Comptabilité',y:'Comptabilité',b:'Planificateur',m:'Magasinier',z:'Direction',c:'Responsable contrats',d:'Administration des ventes',t:'Responsable SAV',i:'Responsable SAV',l:'Responsable SAV'}
   if(user&&owners[summary.type]!==role)return reject('Import réservé au métier '+owners[summary.type]+'.',403)
   let ai
   if(!env.OPENAI_API_KEY)ai={error:'IA non configurée : import enregistré sans analyse.'}
   else{
    const today=new Date().toISOString().slice(0,10)
    let allowed=true
    for(const [scope,max] of [[workspace,40],['total',300]])if(allowed&&!await db.spend(scope+today,max))allowed=false
    if(!allowed)ai={error:'Plafond IA quotidien atteint : import enregistré sans analyse.'}
    else try{ai=await ask(env,'Tu analyses un fichier importé dans l’outil de pilotage de Brévane pour les responsables des fonctions concernées. Dis en français courant, maximum 70 mots, sans markdown : ce que le fichier change dans les indicateurs avant et après, les lignes refusées à corriger, et la première vérification humaine à faire. Uniquement les faits fournis. Aucun montant, référence ou date inventés. Aucune promesse de gain. Seul un humain décide.',JSON.stringify({fichier:body.name.slice(0,80),...summary}))}
    catch(e){ai={error:e.message}}
   }
   const entry={id:crypto.randomUUID(),at:Date.now(),role,name:body.name.slice(0,80),sha:await digest(encode.encode(body.text)),...summary,ai}
   try{await save({...next,imports:[entry,...(state.imports||[])].slice(0,20),log:cap([log({kind:'import',text:summary.label+' · '+body.name.slice(0,80)+' · '+summary.added+' ajoutées, '+summary.changed+' modifiées, '+summary.removed+' retirées, '+summary.rejected+' refusées'}),...(state.log||[])])})}
   catch(e){if(e instanceof CaseError)throw e;return reject('Écriture de l’import impossible.',503)}
   return json(entry)
 }
 const report=analyse(flow,site,state)
 const selected=report.rows.find(r=>r.id===item)
 if(flow===8&&!selected&&['/api/run','/api/review'].includes(path))
   return reject('Garantie clôturée ou absente de la file active.',409)
 if(flow===0&&state.cases?.some(c=>c.job===item)&&['/api/plan','/api/review'].includes(path))
   return reject('Cette visite est liée à un dossier. Utilisez son parcours pour la modifier.',409)
 const previous=()=>db.latest(workspace,flow,site,run)
 const restore=last=>{
   const rec=JSON.parse(last.record)
   if(!rec.ai.checked){
     rec.ai.message='Ancien avis non contrôlé retiré. Relancer le flux pour obtenir la vérification actuelle.'
     rec.steps.at(-1).text=rec.ai.message
   }
   return rec
 }
 const decisions=id=>db.decisions(id)
 if(path==='/api/data'){
   const last=await previous()
   const history=await db.history(workspace,flow,site)
   const space=(state.imports?.length||0)+(state.log||[]).filter(e=>e.kind==='plan'||e.consequence).length
   return json({version,report,baseline:space?analyse(flow,site).metrics:null,space,history,last:last?{id:last.id,...restore(last),reviews:await decisions(last.id)}:null})
 }
 if(path==='/api/review'){
   const last=await previous()
   const rec=last&&JSON.parse(last.record)
   if(!last||last.id!==run||rec.item!==item||typeof phase!=='string'||!['yes','no'].includes(choice))return reject('Décision incompatible.')
   const seen=await decisions(run),gates=rec.gates||selected?.gates||[]
   if(seen.some(r=>r.phase===phase))return reject('Étape déjà validée. Rechargez l’historique.',409)
   if(seen.some(r=>r.choice==='no'))return reject('Dossier bloqué par un refus. Relancez une analyse après correction.',409)
   const next=gates.find(g=>!seen.some(r=>r.phase===g.phase))
   if(!next||next.phase!==phase)return reject(next?next.role+' doit d’abord se prononcer.':'Toutes les validations sont faites.',409)
   if(role!==next.role)return reject('Réservé au rôle '+next.role+'. Votre rôle déclaré : '+(role||'aucun')+'.',403)
   if(!await db.decide(run,item,phase,choice,Date.now()))return reject('Étape déjà validée. Rechargez l’historique.',409)
   const final=choice==='no'||gates.at(-1).phase===phase
   let notes=[]
   if(final){
    let next=state
    if(choice==='yes'&&selected)({next,notes}=consequences(state,flow,selected))
    const entries=[...notes.map(text=>log({kind:'decision',consequence:true,flow,site,item,text})),log({kind:'decision',final:true,flow,site,item,phase,choice,amount:selected?.amount,unit:selected?.unit,delay:Date.now()-last.created,text:catalog[flow].name+' · '+item+' · '+(choice==='yes'?'validé':'refusé par '+role)})]
    await save({...next,log:cap([...entries,...(state.log||[])])})
   }
   return json({reviews:await decisions(run),notes})
 }
 if(path==='/api/plan'){
   if(flow!==0||!selected)return reject('Sélectionnez une intervention.')
   const need=body.tech?'Planificateur':'Magasinier'
   if(role!==need)return reject('Réservé au rôle '+need+'. Votre rôle déclaré : '+(role||'aucun')+'.',403)
   let change
   try{change=body.tech?reassign(state,selected,String(body.tech)):reserve(state,selected)}catch(e){return reject(e.message,409)}
   await save({...change.next,log:cap([...change.notes.map(text=>log({kind:'plan',flow,site,item,text})),...(state.log||[])])})
   return json({report:analyse(flow,site,state),baseline:analyse(flow,site).metrics,notes:change.notes})
 }
 if(path!=='/api/run'||!selected)return reject('Sélectionnez un dossier.')
 if(!env.OPENAI_API_KEY)return reject('IA non configurée.',503)
 const today=new Date().toISOString().slice(0,10)
 for(const [scope,max] of [[workspace,40],['total',300]]){
  if(!await db.spend(scope+today,max))return reject('Plafond IA quotidien atteint. Les analyses enregistrées restent accessibles.',429)
 }
 const stream=new ReadableStream({async start(controller){
   const send=o=>controller.enqueue(encode.encode(JSON.stringify(o)+'\n'))
   const steps=[]
   const step=(title,text,ok=true)=>{steps.push({title,text,ok,time:Date.now()});send({steps})}
   try{
     const main=report.files[0]
     const raw=await fetch(report.url+main.file,{signal:AbortSignal.timeout(18000)})
     if(!raw.ok||await digest(await raw.arrayBuffer())!==main.sha)throw Error('Source GitHub inaccessible ou différente de la version de référence.')
     // Les données de l’espace sont résumées dans la même étape pour garder une étape par nœud du schéma.
     const space=state.imports?.length||state.plans||state.shops||state.cleared?' · espace : '+(state.imports?.length||0)+' import(s), '+Object.keys(state.plans||{}).length+' intervention(s) modifiée(s), '+Object.keys(state.shops||{}).length+' stock(s) mis à jour, '+Object.keys(state.cleared||{}).length+' écart(s) levé(s)':''
     step('Import vérifié',main.rows.toLocaleString('fr-FR')+' lignes · '+main.file.split('/').pop()+space)
     const checked=analyse(flow,site,state),current=checked.rows.find(r=>r.id===item)
     if(!current)throw Error('Dossier introuvable.')
     step('Chef · '+meta.group,site+' · '+checked.files.length+' sources · '+meta.name+' · '+checked.a)
     for(const s of current.explain())step(s.title,s.text,s.ok)
     const ai=await advice(env,meta,site,checked,current)
     const id=crypto.randomUUID(),created=Date.now()
     const record={steps:[...steps,{title:'Conseil IA',text:ai.message,time:created}],ai,item,gates:current.gates}
     await db.save(id,workspace,flow,site,created,JSON.stringify(record))
     send({last:{...record,id,reviews:[]}})
   }catch(error){
     const message=error.message||''
     send({error:/^(Source GitHub|OpenAI indisponible|Réponse IA|Dossier introuvable)/.test(message)?message:'Traitement interrompu. Vérifier la connexion et le stockage.'})
   }finally{controller.close()}
 }})
 return new Response(stream,{headers:{'content-type':'application/x-ndjson; charset=utf-8','cache-control':'no-store, no-transform'}})
}
const version={commit:typeof __COMMIT__==='string'?__COMMIT__:'inconnu',built:typeof __BUILT__==='string'?__BUILT__:'inconnu'}
export async function handle(req,env){
 const path=new URL(req.url).pathname
 if(path==='/version'||path==='/api/version')return json({...version,ia:!!env.OPENAI_API_KEY,base:!!storeFor(env)})
 if(path==='/api/renewals'){
   if(req.method!=='GET'||(env.CRON_SECRET&&req.headers.get('Authorization')!=='Bearer '+env.CRON_SECRET))return reject('Accès refusé.',403)
   try{return json(await prepareDue(storeFor(env),env))}catch{return reject('Échéancier indisponible.',503)}
 }
 if(path.startsWith('/api/')){
  try{return await requestApi(req,env,path)}catch(e){
   if(e instanceof CaseError)return reject(e.message,409)
   return reject('Impossible de traiter la demande. Vérifier le service et réessayer.',500)
  }
 }
 if(!Object.hasOwn(assets,path))return new Response('Introuvable',{status:404})
 return new Response(assets[path],{headers:{'Content-Type':(path==='/'?'text/html':path.endsWith('.css')?'text/css':'text/javascript')+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})
}
export default {fetch:handle}
