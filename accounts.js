import {randomBytes, scrypt, timingSafeEqual, createHash} from 'node:crypto'
import {promisify} from 'node:util'
import {stages} from './stages.js'
import {CaseError} from './cycle.js'
import {catalog} from './catalog.js'

const roles=new Set([...Object.values(stages).map(v=>v[1]),...catalog.map(c=>c.role)])
const random=()=>randomBytes(32).toString('hex')
const digest=s=>createHash('sha256').update(s).digest('hex')
const derive=(secret,salt)=>promisify(scrypt)(secret,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024})
const prefix='brevane:access:'
const member=id=>prefix+'member:'+id
const team=id=>prefix+'team:'+id
const cookie='__Host-brevane'
const sessionKey=t=>prefix+'session:'+digest(t)
const invitation=t=>prefix+'invite:'+digest(t)
const ttl=12*3600
const valid=(ok,s)=>{if(!ok)throw new CaseError(s)}
const response=(body,token)=>Response.json(body,{headers:{'Cache-Control':'private, no-store',...(token===undefined?{}:{'Set-Cookie':cookie+'='+token+'; Path=/; Max-Age='+(token?ttl:0)+'; Secure; HttpOnly; SameSite=Strict'})}})
const sid=req=>(req.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-brevane=([a-f0-9]{64})(?:;|$)/)?.[1]
const publicInfo=({login,name,role,admin,tech})=>({login,name,role,admin,tech})
async function load(db,key){const [data]=await db.cmd(['GET',key]);return data?JSON.parse(data):null}
export async function identity(req,db){
 const token=sid(req)
 if(!token)return null
 const session=await load(db,sessionKey(token))
 if(!session)return null
 const account=await load(db,member(session.login))
 if(!account||session.version!==account.version)return null
 return account
}
export async function members(db,user){
 if(!user)return []
 const [ids]=await db.cmd(['SMEMBERS',team(user.team)])
 if(!ids.length)return []
 const [raw]=await db.cmd(['MGET',...ids.map(member)])
 return raw.map(r=>JSON.parse(r)).filter(u=>u?.team===user.team).map(publicInfo).sort((a,b)=>a.name.localeCompare(b.name))
}
export async function account(req,db,body,staff){
 const action=body.action
 const token=sid(req)
 if(action==='logout'){
   if(token)await db.cmd(['DEL',sessionKey(token)])
   return response({},'')
 }
 let user=await identity(req,db)
 if(action==='me'){
   if(!user)return response({user:null},token?'':undefined)
   return response({user:publicInfo(user),members:await members(db,user)})
 }
 const clean=v=>String(v||'').trim()
 const normalize=v=>clean(v).toLowerCase()
 const login=normalize(body.login)
 const password=body.password
 const name=clean(body.name)
 const techId=v=>{if(!v)return '';valid(Object.hasOwn(staff,v),'Technicien inconnu dans le planning.');return v}
 if(action==='login'||action==='register'||action==='password'){
   valid(typeof password==='string'&&password.length>=15&&password.length<=128,'Choisir un mot de passe de 15 à 128 caractères.')
   const ip=req.headers.get('x-real-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown'
   const quota='auth:'+digest(ip)+':'+Math.floor(Date.now()/900000)
   valid(await db.spend(quota,40),'Trop de tentatives. Patienter 15 minutes.')
   if(action!=='password')valid(!user&&/^[a-z0-9][a-z0-9._-]{3,49}$/.test(login),'Identifiant de 4 à 50 caractères, lettres, chiffres, point, tiret ou souligné.')
   if(action==='register'){
     const code=clean(body.code)
     const grant=code?await load(db,invitation(code)):null
     valid(!code||grant,'Invitation expirée ou déjà utilisée.')
     const role=grant?.role||body.role
     valid(roles.has(role)&&name.length>=2&&name.length<=60,'Nom ou fonction incorrects.')
     const salt=random()
     user={login,name,role,tech:role==='Technicien'?techId(grant?grant.tech:body.tech):'',team:grant?.team||random(),admin:!grant,salt,version:random(),
       hash:(await derive(password,salt)).toString('hex')}
     const script="if redis.call('EXISTS',KEYS[1])==1 then return 0 end if ARGV[3]=='1' and redis.call('DEL',KEYS[3])==0 then return 0 end redis.call('SET',KEYS[1],ARGV[1]);redis.call('SADD',KEYS[2],ARGV[2]);return 1"
     const [ok]=await db.cmd(['EVAL',script,3,member(login),team(user.team),invitation(code),JSON.stringify(user),login,code?'1':'0'])
     valid(ok,'Identifiant indisponible ou invitation déjà utilisée.')
   }else{
     if(action==='login'){
       valid(await db.spend('login:'+digest(login)+':'+Math.floor(Date.now()/900000),10),'Trop de tentatives. Patienter 15 minutes.')
       user=await load(db,member(login))
     }
     const secret=action==='login'?password:String(body.current||'').slice(0,128)
     const result=await derive(secret,user?.salt||random())
     valid(user&&timingSafeEqual(result,Buffer.from(user.hash,'hex')),'Identifiant ou mot de passe incorrect.')
     if(action==='password'){
       const previous=JSON.stringify(user)
       user.salt=random()
       user.version=random()
       user.hash=(await derive(password,user.salt)).toString('hex')
       const [ok]=await db.cmd(['EVAL',"if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end redis.call('SET',KEYS[1],ARGV[2]);return 1",1,member(user.login),previous,JSON.stringify(user)])
       valid(ok,'Le compte a changé. Reconnectez-vous.')
     }
   }
   const next=random()
   await db.cmd(['SET',sessionKey(next),JSON.stringify({login:user.login,version:user.version}),'EX',ttl])
   if(token)await db.cmd(['DEL',sessionKey(token)])
   return response({user:publicInfo(user)},next)
 }
 valid(user?.admin,'Action réservée au responsable de l’espace.')
 if(action==='invite'){
   valid(roles.has(body.role),'Fonction inconnue.')
   const code=random()
   const tech=body.role==='Technicien'?techId(body.tech):''
   await db.cmd(['SET',invitation(code),JSON.stringify({team:user.team,role:body.role,tech}),'EX',86400])
   return response({code})
 }
 if(action==='revoke'){
   const target=await load(db,member(login))
   valid(target&&target.team===user.team&&!target.admin,'Membre introuvable.')
   const [ok]=await db.cmd(['EVAL',"if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end redis.call('DEL',KEYS[1]);redis.call('SREM',KEYS[2],ARGV[2]);return 1",2,member(login),team(user.team),JSON.stringify(target),login])
   valid(ok,'Actualiser les membres.')
   return response({ok:true})
 }
 throw new CaseError('Commande inconnue.')
}
