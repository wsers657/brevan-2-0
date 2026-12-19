import React,{useState} from 'react'
import {LoaderCircle} from 'lucide-react'
import {Voice} from './Voice'
import {Transfer} from './Tools'
import {branches,stages,money,today} from '../stages.js'

const Field=({name,label,type='text',...props})=><label>{label}<input required name={name} type={type} {...props}/></label>
const Amount=props=><Field type="number" step=".01" min="0" {...props}/>
const Area=({label,name,...props})=><label className="full">{label}<textarea name={name} required rows={3} maxLength={600} {...props}/></label>
const Select=({label,name,options,...props})=><label>{label}<select name={name} required {...props}>{options.map(option=>{
 const [key,title]=Array.isArray(option)?option:[option,option]
 return <option key={key} value={key}>{title}</option>
})}</select></label>
const Confirm=({children,name='checked'})=><label className="confirm full"><input type="checkbox" required name={name}/>{children}</label>
const Info=({children})=><div className="info full">{children}</div>
const Note=({children})=><Area label={children} name="note" rows={2}/>
const Price=n=>n==null?'':(n/100).toFixed(2)

function Fields({c,resources:r,site,lookup,auth,post,credits}){
 const [client,setClient]=useState(c.client||'')
 const [equipment,setEquipment]=useState(c.equipment||'')
 const [credit,selectCredit]=useState('')
 const [part,setPart]=useState(c.part||'')
 const [quote,needQuote]=useState(c.needsQuote===false?'non':'oui')
 const stock=r.parts?.find(p=>p[0]===part)
 switch(c.step){
  case 'intake':return <>
    <Select name="site" label="Agence" options={['Paris','Lyon']} defaultValue={site==='Lyon'?'Lyon':'Paris'}/>
    <Select name="kind" label="Prestation" options={branches}/>
    <Select name="channel" label="Origine" options={['Appel','Courriel','Sur place']}/>
    <Field name="client" label="Référence client, si connue" required={false} placeholder="Référence interne"/>
    <Voice post={post} field="subject"/>
    <Area name="subject" label="Que demande le client ?" placeholder="Décrire le besoin, le symptôme et les contraintes. Éviter les coordonnées personnelles."/>
  </>
  case 'triage':return <>
    <Info>{c.report} · Le statut du bon ne suffit pas pour facturer.</Info>
    <Select name="decision" label="Suite à donner" options={[['reprise','Reprendre le dossier depuis le SAV'],['contrôle','Faire contrôler la part facturable']]}/>
    <Select name="kind" label="Prestation si reprise" options={branches}/>
    <Note>Suite nécessaire ou prestation vérifiée et justificatif</Note>
    <label className="confirm full"><input type="checkbox" name="checked"/>J’ai vérifié la prestation réalisée avant transmission à la facturation.</label>
  </>
  case 'identify':return <>
    <Field name="client" label="Référence client" value={client} onChange={e=>setClient(e.target.value)}/>
    <Field name="equipment" label="Référence équipement" list="assets" value={equipment} onChange={e=>setEquipment(e.target.value)}/>
    <datalist id="assets">{r.assets?.map(([id,title])=><option key={id} value={id}>{title}</option>)}</datalist>
    <button type="button" className="ghost full" onClick={async()=>{const data=await lookup(client,equipment);if(!client&&data?.owner)setClient(data.owner)}}>Rechercher dans le parc et l’historique</button>
    {r.assets?.length>0&&<div className="full pick">{r.assets.map(([id,title])=><button type="button" key={id} className={equipment===id?'marked':''} onClick={()=>setEquipment(id)}>{id} · {title}</button>)}</div>}
    {!r.assets?.some(a=>a[0]===equipment)&&<Field name="assetType" label="Description si nouvel équipement" required={false}/>}
    {r.history?.length>0&&<Info>{r.history.map(h=><div key={h[1]}>{h.join(' · ')}</div>)}</Info>}
  </>
  case 'qualify':return <>
    <Info>{c.assetType} · {c.equipment} · {c.contract||'Vérifier la couverture'}{r.contracts?.map(x=><div key={x[0]}>{x.filter(Boolean).join(' · ')}</div>)}</Info>
    <Select name="priority" label="Priorité" options={['P1','P2','P3']} defaultValue={c.priority||'P2'}/>
    <Select name="cover" label="Couverture vérifiée" options={['Hors contrat','Inclus au contrat','Couverture partielle']} defaultValue={c.cover}/>
    <Area name="coverProof" label="Justificatif et contraintes de prise en charge" defaultValue={c.coverProof}/>
    {c.kind==='Maintenance'&&<Field name="contract" label="Contrat de maintenance" defaultValue={c.contract}/>}
  </>
  case 'diagnosis':return <>
    <Info>{c.advice}</Info>
    <Area name="diagnosis" label={c.kind==='Installation'?'Périmètre des travaux':c.kind==='Maintenance'?'Contrôles prévus au contrat':'Diagnostic et intervention envisagée'} defaultValue={c.diagnosis}/>
    {c.linkedQuote?<Info>Devis accepté · {c.linkedQuote} · {money(c.quote)} HT</Info>:<Select name="needsQuote" value={quote} onChange={e=>needQuote(e.target.value)} label="Accord commercial" options={c.kind==='Installation'?[['oui','Devis obligatoire']]:[['oui','Devis nécessaire'],['non','Accord ou contrat existant']]}/>}
    {!c.linkedQuote&&quote==='non'&&c.kind!=='Installation'&&<Field name="agreement" label="Référence de l’accord ou du contrat" defaultValue={c.agreement||c.contract}/>}
  </>
  case 'quote':return <><Info>{c.diagnosis}</Info><Amount name="quote" label="Prix proposé HT (€)" defaultValue={Price(c.quote)}/></>
  case 'approval':return <><Info>{c.proposal}</Info><div className="full"><Transfer message={c.proposal} subject={"Devis "+c.id}/></div><Note>Référence et date de l’accord client</Note></>
  case 'stock':return <>
    <Info>{c.diagnosis} {c.result==='À reprendre'&&'· Reprise : '+c.report}</Info>
    <Field name="part" label="Référence à réserver (une unité)" list="parts" required={false} value={part} placeholder="Vide si aucune pièce" onChange={e=>setPart(e.target.value)}/>
    <datalist id="parts">{r.parts?.map(([id,n,label])=><option key={id} value={id}>{label} · {n} en stock</option>)}</datalist>
    {part&&<Info>{stock?stock[2]+' · '+stock[1]+' disponible(s) à '+c.site:'Référence à vérifier'}</Info>}
  </>
  case 'plan':return <>
    <Field type="date" name="day" label="Date du passage" min={today()} defaultValue={today()}/>
    <Select name="tech" label="Technicien" options={[['','Sélectionner'],...(r.staff||[]).map(([id,title])=>[id,id+' · '+title])]}/>
    <Field type="time" name="start" label="Début"/><Field type="time" name="end" label="Fin"/>
    <Confirm name="available">J’ai vérifié disponibilité, habilitation, trajet et accord du client.</Confirm>
  </>
  case 'reserve':return <><Info>{c.part} · {r.stock} disponible(s) à {c.site}</Info><Confirm>Une unité comptée et disponible pour cette visite.</Confirm></>
  case 'visit':return <>
    <Info>{c.job} · {c.tech} · {c.day} · {c.slot} · {c.part||'Sans pièce'}</Info>
    <Voice post={post} field="report"/>
    <Area name="report" label="Travail réalisé et suite à donner"/>
    <Field type="number" name="minutes" min="1" max="1440" label="Durée sur site (min)"/>
    <Amount name="cost" label="Coûts directs HT (€) · travail, trajet et pièces"/>
    <Select name="result" label="Résultat" options={['Résolu','À reprendre']}/>
  </>
  case 'control':return <>
    <Info>{c.report} · {c.minutes} min · {money(c.cost)} HT · {c.result}</Info><Info>{c.check}</Info>
    <Confirm>Bon, durée, pièces et résultat contrôlés. {c.result==='À reprendre'?'Prévoir une nouvelle visite.':'Passer en facturation.'}</Confirm>
    {c.kind==='Installation'&&<Field name="acceptance" label="Référence du constat de réception ou des réserves"/>}
  </>
  case 'billing':return <>
    <Info>{c.report} · {c.cover||'Couverture à vérifier'}{c.estimate?' · Base indicative '+money(c.estimate)+' HT':''}{c.quote?' · Devis '+money(c.quote)+' HT':''}</Info>
    <Amount name="net" label="À facturer HT (€)" defaultValue={Price(c.net??c.quote??c.estimate)}/>
    <Amount name="total" label="À facturer TTC (€)" defaultValue={Price(c.total)}/>
    {!c.visits.length&&<Amount name="cost" label="Coûts directs vérifiés HT (€)"/>}
    <Field type="date" name="due" min={today()} label="Échéance de règlement" defaultValue={c.due}/>
    <Note>Justification du tarif et prestations retenues</Note>
    {(c.cover==='Inclus au contrat'||!!c.quote)&&<Area required={c.cover==='Inclus au contrat'} name="extra" label="Accord complémentaire obligatoire pour un supplément ou un dépassement du devis"/>}
    <Confirm>Couverture et factures groupées contrôlées, aucun doublon identifié.</Confirm>
  </>
  case 'invoice':return <>
    <Info>{c.client} · {money(c.net)} HT · {money(c.total)} TTC · échéance {c.due}</Info>
    <Area name="finalText" label="Projet de facture à contrôler" defaultValue={c.invoiceDraft} maxLength={1400} rows={5}/>
    <div className="full"><Transfer message={c.invoiceDraft} subject={"Projet de facture "+c.id}/></div>
    <Field name="invoice" label="N° de facture émise en comptabilité"/>
    <Confirm>J’ai contrôlé les montants et constaté l’émission.</Confirm>
  </>
  case 'balance':return <>
    <Info>{c.invoice} · Échéance {c.due} · Solde {money(c.total-c.paid)} TTC</Info>
    {c.reminder&&<Info>{c.reminder}<br/><b>Brouillon à relire · aucun envoi</b><Transfer message={c.reminder} subject={"Règlement de "+c.invoice}/></Info>}
    {auth.user&&<Info>Choisir un crédit correspondant sur le relevé importé par la direction. Les montants, la date et la référence seront vérifiés côté serveur.</Info>}
    {credits?.length>0||auth.user?<><label className="full">Mouvement bancaire<select value={credit} required={!!auth.user} onChange={e=>selectCredit(e.target.value)}>
     <option value="">{auth.user?'Sélectionner un crédit':'Saisie de démonstration'}</option>
     {credits?.map(r=><option key={r[0]} value={r[0]}>{r[0]} · {r[1]} · {money(r[2])}</option>)}</select></label>
     {!credits?.length&&<Info>Aucun crédit libre pour cette facture. Ouvrir Imports pour consulter le format de relevé attendu.</Info>}</>:null}
    {credit?<>{credits.filter(r=>r[0]===credit).map(r=><React.Fragment key={r[0]}><input type="hidden" name="payment" value={Price(r[2])}/><input type="hidden" name="when" value={r[1]}/><input type="hidden" name="bank" value={r[0]}/></React.Fragment>)}</>:!auth.user&&<>
    <Amount name="payment" label="Montant reçu TTC (€)" max={Price(c.total-c.paid)}/>
    <Field name="when" type="date" min={c.issued} label="Date de valeur" max={today()}/>
    <Field name="bank" label="Référence du mouvement bancaire"/></>}
    <Confirm>Je confirme le crédit sur le relevé bancaire.</Confirm>
  </>
  case 'dispute':return <><Info>{c.dispute}</Info><Note>Justificatif de résolution du litige</Note></>
  case 'renewal':return <Info>{c.source} · {c.formula} · échéance {c.when}</Info>
  case 'offer':return <><div className="full"><Transfer message={c.proposal} subject={'Renouvellement '+c.source}/></div><Area name="finalText" label="Proposition à relire" defaultValue={c.proposal} maxLength={1400} rows={6}/><Amount name="quote" label="Nouveau tarif annuel HT (€)" defaultValue={Price(c.estimate)}/></>
  case 'response':return <><Info>{c.proposal} · {money(c.quote)} HT/an</Info><Field name="when" type="date" label="Prochaine échéance"/><Note>Référence de l’accord écrit</Note></>
  default:return null
 }
}
export function StepForm({c,resources,site,who,setRole,send,busy,lookup,auth,post,credits}){
 const [mode,setMode]=useState('')
 const [manual,setManual]=useState(false)
 const [title,role,,button]=stages[c.step]
 const alternatives={block:'Suspendre',resume:'Lever le blocage',back:'Revenir en arrière',exclude:['billing','triage'].includes(c.step)?'Justifier la non-facturation':'Enregistrer le refus',dispute:'Ouvrir un litige',followed:'Confirmer une relance externe'}
 if(c.step==='closed')return <section className="workCard"><h2>{c.outcome}</h2>
   <p>{money(c.paid)} TTC encaissés sur ce dossier</p>
   {c.margin!=null&&<p>Marge sur coûts directs · {money(c.margin)} HT = {money(c.net)} − {money(c.net-c.margin)}</p>}
   {c.origin?.startsWith('debt/')&&<p>Marge inconnue, les coûts du dossier initial manquent.</p>}</section>
 const action=c.blocked?'resume':mode
 const allowed=['block']
 if(['qualify','diagnosis','quote','approval','plan','stock','reserve','visit','control','invoice','offer'].includes(c.step))allowed.push('back')
 if(['billing','triage','approval','response'].includes(c.step))allowed.push('exclude')
 if(c.step==='balance')allowed.push('dispute')
 if(c.reminder&&c.step==='balance')allowed.push('followed')
 const agent={qualify:'Qualification SAV',visit:'Contrôle du rapport',quote:'Préparation du devis',billing:'Rédaction de facture',renewal:'Renouvellement'}[c.step]
 return <section className="workCard">
   <div className="eyebrow">{role} · {c.id||'Accueil'}</div>
   <h2>{c.blocked?'Dossier suspendu':mode?alternatives[mode]:title}</h2>
   {agent&&!action&&!manual&&<p className="agentHint"> {agent} · {['qualify','visit'].includes(c.step)?'GPT-5.4':'GPT-5.4 mini'} {busy&&' · traitement en cours'}</p>}
   {c.blocked&&<p>{c.blocked}</p>}
   <form onSubmit={e=>{e.preventDefault();send(action||(c.id?'advance':'new'),Object.fromEntries(new FormData(e.currentTarget)))}}>
     <fieldset disabled={busy} className="workFields">
       {action?<Note>{action==='followed'?'Référence et date du message envoyé hors de l’application':'Motif et suite donnée'}</Note>:<Fields {...{c,site,resources,lookup,auth,post,credits}}/>}
       {agent&&!action&&<details className="full"><summary>Traiter manuellement sans IA</summary><Area name="manual" onChange={e=>setManual(!!e.target.value.trim())} required={false} label="Saisir votre analyse ou le texte du document pour remplacer la rédaction IA. Laisser vide pour utiliser l’IA."/></details>}
       {auth.user&&(who!==role||c.owner&&c.owner.login!==auth.user.login)?<Info>En attente de {c.owner?.name||role}. Votre rôle ne permet pas de valider cette étape.</Info>:who!==role?<button key="role" className="ghost full" type="button" onClick={()=>setRole(role)}>Déclarer mon métier · {role}</button>:
       <button key="commit" className="primary full" type="submit">{busy&&<LoaderCircle className="spin" size={17}/>}{busy?'Traitement en cours…':action?alternatives[action]:manual?'Valider ma saisie sans IA':button}</button>}
       {who===role&&(!c.owner||c.owner.login===auth.user?.login)&&c.id&&!c.blocked&&<div className="choices full">
         {mode?<button type="button" onClick={()=>setMode('')}>Annuler</button>:<>
          {c.step==='balance'&&!c.reminder&&c.due<today()&&c.lastFollow!==today()&&<button type="button" onClick={()=>send('remind')}>Rédiger la relance</button>}
          {allowed.map(key=><button type="button" key={key} onClick={()=>setMode(key)}>{alternatives[key]}</button>)}
         </>}
       </div>}
     </fieldset>
   </form>
 </section>
}
