// Réservé à une prévisualisation isolée. Crée un administrateur de test persistant,
// révoque le membre invité et ferme la session. N’imprime aucun identifiant.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
const root=process.env.BREVANE_URL
assert(root?.startsWith('https://kaoly-hackathon-') && root.endsWith('-sychrone.vercel.app'),"Indiquer l’URL de test via BREVANE_URL")
const makeUser=()=>({login:'controle.'+randomBytes(8).toString('hex'),password:randomBytes(18).toString('hex'),cookie:''})
const owner=makeUser(),employee=makeUser(),workspace=randomBytes(32).toString('hex')
async function request(who,action,params={},path='account',expected=200){
 const result=await fetch(root+'/api/'+path,{method:'POST',headers:{Origin:root,'content-type':'application/json',cookie:who.cookie,'x-workspace':workspace,'x-member':who.cookie?who.login:''},body:JSON.stringify({site:'Ensemble',flow:0,action,...params})})
 const v=await result.json()
 assert.equal(result.status,expected,action+': '+(v.error||result.status))
 const auth=result.headers.get('set-cookie')
 if(auth)who.cookie=auth.split(';')[0]
 return v
}
const register=(u,options)=>request(u,'register',{login:u.login,password:u.password,name:'Contrôle isolé',...options})
assert.equal((await register(owner,{role:'Direction'})).user.role,'Direction')
try {
 const {code}=await request(owner,'invite',{role:'Comptabilité'})
 assert.equal((await register(employee,{role:'Direction',code})).user.role,'Comptabilité')
 assert.equal((await request(employee,'me')).members.length,2)
 console.log('Compte, invitation et rôle attribué vérifiés')
 await request(employee,'read',{role:'Direction'},'cycle',403)
 await request(employee,'read',{role:'Comptabilité'},'cycle')
 await request(employee,'logout')
 employee.cookie=''
 await request(employee,'login',{login:employee.login,password:employee.password})
 assert.equal((await request(employee,'me')).user.role,'Comptabilité')
 console.log('Droits, déconnexion et reconnexion vérifiés')
}finally{
 if((await request(owner,'me')).members.length===2){
  await request(owner,'revoke',{login:employee.login})
  assert.equal((await request(employee,'me')).user,null)
  console.log('Révocation vérifiée')
 }
 await request(owner,'logout')
}
