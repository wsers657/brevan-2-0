import {gzipSync,gunzipSync} from 'node:zlib'
import {CaseError} from './cycle.js'
// Stockage des exécutions, décisions et plafonds IA : D1 (Cloudflare/Sites) ou Redis REST (Upstash, Vercel).
export function d1Store(DB){
 const sql=(q,...a)=>DB.prepare(q).bind(...a)
 return {
  latest:(w,flow,site,run)=>sql('SELECT id,record,created FROM runs WHERE workspace=? AND flow=? AND site=? '+(run?'AND id=? ':'')+'ORDER BY created DESC LIMIT 1',w,flow,site,...(run?[run]:[])).first(),
  history:async(w,flow,site)=>(await sql('SELECT id,created FROM runs WHERE workspace=? AND flow=? AND site=? ORDER BY created DESC LIMIT 20',w,flow,site).all()).results,
  decisions:async run=>(await sql('SELECT item,phase,choice,created FROM reviews WHERE run=? ORDER BY created',run).all()).results,
  decide:async(run,item,phase,choice,created)=>(await sql('INSERT INTO reviews(run,item,phase,choice,created) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING',run,item,phase,choice,created).run()).meta?.changes!==0,
  spend:async(bucket,max)=>!!(await sql('INSERT INTO budget VALUES(?,1) ON CONFLICT(bucket) DO UPDATE SET calls=calls+1 WHERE calls<? RETURNING calls',bucket,max).first()),
  state:async()=>({}),
  setState:async()=>{throw Error('Données d’espace disponibles avec Redis uniquement.')},
  save:(id,w,flow,site,created,record)=>sql('INSERT INTO runs(id,workspace,flow,site,created,record) VALUES(?,?,?,?,?,?)',id,w,flow,site,created,record).run()
 }
}
export function redisStore(url,token){
 const cmd=async(...args)=>{
  const r=await fetch(url.replace(/\/$/,'')+'/pipeline',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(8000)})
  if(!r.ok)throw Error('Base Redis indisponible ('+r.status+').')
  const out=await r.json()
  for(const x of out)if(x.error)throw Error('Base Redis : '+x.error)
  return out.map(x=>x.result)
 }
 const list=(w,flow,site)=>'brevane:runs:'+w+':'+flow+':'+site
 const day=2*86400
 return {
  latest:async(w,flow,site,run)=>{
   const id=run||(await cmd(['ZREVRANGE',list(w,flow,site),0,0]))[0][0]
   if(!id)return null
   const [raw]=await cmd(['GET','brevane:run:'+id])
   if(!raw)return null
   const r=JSON.parse(raw)
   return r.workspace===w&&r.flow===flow&&r.site===site?{id,record:r.record,created:r.created}:null
  },
  history:async(w,flow,site)=>{
   const [flat]=await cmd(['ZREVRANGE',list(w,flow,site),0,19,'WITHSCORES'])
   const out=[];for(let i=0;i<flat.length;i+=2)out.push({id:flat[i],created:Number(flat[i+1])})
   return out
  },
  decisions:async run=>{
   const [flat]=await cmd(['HVALS','brevane:reviews:'+run])
   return flat.map(v=>JSON.parse(v)).sort((a,b)=>a.created-b.created)
  },
  decide:async(run,item,phase,choice,created)=>(await cmd(['HSETNX','brevane:reviews:'+run,phase,JSON.stringify({item,phase,choice,created})]))[0]===1,
  spend:async(bucket,max)=>{
   const [n]=await cmd(['INCR','brevane:budget:'+bucket],['EXPIRE','brevane:budget:'+bucket,day])
   return n<=max
  },
  cmd,
  state:async w=>{
   const [raw]=await cmd(['GET','brevane:state:'+w])
   if(!raw)return {}
   const parsed=JSON.parse(raw)
   return parsed.gzip?JSON.parse(gunzipSync(Buffer.from(parsed.gzip,'base64')).toString()):parsed
  },
  // La révision, le dossier et le prochain réveil des contrats changent ensemble.
  setState:async (w,value,revision,wake)=>{
    if(Buffer.byteLength(value)>60000)value=JSON.stringify({revision:revision+1,gzip:gzipSync(value).toString('base64')})
    if(Buffer.byteLength(value)>930000)throw new CaseError('Espace saturé. Exporter le suivi et contacter votre responsable.')
    const script=`
      local old=redis.call('GET',KEYS[1])
      local version=old and cjson.decode(old).revision or 0
      if tonumber(version)~=tonumber(ARGV[1]) then return 0 end
      redis.call('SET',KEYS[1],ARGV[2])
      if ARGV[3]=='' then redis.call('ZREM',KEYS[2],ARGV[4])
      else redis.call('ZADD',KEYS[2],ARGV[3],ARGV[4]) end
      return 1`
    const [ok]=await cmd(['EVAL',script,2,'brevane:state:'+w,'brevane:renewals',revision,value,wake||'',w])
    return ok===1
  },
  due:async day=>(await cmd(['ZRANGEBYSCORE','brevane:renewals','-inf',day,'LIMIT',0,30]))[0],
  claim:async (w,day)=>(await cmd(['SET','brevane:check:'+w+':'+day,'1','NX','EX',7200]))[0]==='OK',
  save:(id,w,flow,site,created,record)=>cmd(['SET','brevane:run:'+id,JSON.stringify({workspace:w,flow,site,created,record})],['ZADD',list(w,flow,site),created,id])
 }
}
export function storeFor(env){
 if(env.DB)return d1Store(env.DB)
 const url=env.KV_REST_API_URL||env.UPSTASH_REDIS_REST_URL,token=env.KV_REST_API_TOKEN||env.UPSTASH_REDIS_REST_TOKEN
 return url&&token?redisStore(url,token):null
}
