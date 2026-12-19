import {locale,t} from './i18n'
import React,{useState} from 'react'
import {stages,money} from '../stages.js'

const full=['intake','identify','qualify','diagnosis','quote','approval','stock','plan','reserve','visit','control','billing','invoice','balance','dispute','remind','paid','closed']
const reasons={
 intake:['Canal, agence, type de prestation et symptôme.','Créer un numéro et ouvrir le journal du dossier.'],
 identify:['Chercher le client, le parc et les visites récentes.','Équipement inconnu → décrire le matériel. Mauvais rattachement → corriger les références.'],
 triage:['Bon incomplet, résultat ou durée à corriger.','Reprendre le dossier, justifier le classement ou transmettre la part réalisée à la facturation.'],
 qualify:['Urgence, justificatif et couverture. GPT-5.4 propose les contrôles si demandé.','Contrat incertain → suspendre le dossier ou revenir au client.'],
 diagnosis:['Comparer la demande et les recommandations avec le matériel.','Devis nécessaire → offre. Accord existant → vérifier la référence puis le stock.'],
 quote:['Montant HT et périmètre saisis. GPT-5.4 mini peut rédiger le texte.','Renvoyer le périmètre au chef technique si le prix ne peut pas être fixé.'],
 approval:['L’administration des ventes enregistre la preuve de l’accord.','Accord → stock. Refus → clôture motivée. Modification → nouveau devis.'],
 stock:['Vérifier la référence et la quantité disponible en magasin.','Rupture → réapprovisionner et réimporter. Sans pièce → affectation directe.'],
 plan:['Comparer date, créneau, technicien, agence et autres interventions.','Conflit → sélectionner un autre créneau. Sinon, inscrire la mission au planning.'],
 reserve:['Le magasin confirme la présence physique de la pièce.','Réserver une unité. Un retour à la préparation restitue la réservation.'],
 visit:['Le technicien confirme le résultat, le temps et les coûts. Dictée facultative.','Rapport incomplet → compléter avant la revue. GPT-5.4 peut comparer diagnostic et rapport.'],
 control:['Contrôler le rapport et les pièces. Vérifier la réception des installations.','À reprendre → nouveau passage avec le même dossier. Résolu → facturation.'],
 billing:['Contrôler doublon, forfait, couverture, devis, tarif, échéance et coûts.','Hors contrat → préparer le libellé avec GPT-5.4 mini. Inclus → justifier la clôture ou le supplément.'],
 invoice:['Relire le projet et vérifier le numéro émis en comptabilité.','Doublon → corriger. Sinon, affecter le bon et ouvrir le suivi du solde.'],
 balance:['Comparer la facture et le relevé. En équipe, le crédit doit avoir été importé.','Solde partiel → maintenir le suivi. Solde échu → vérifier les litiges.'],
 dispute:['Le SAV qualifie la contestation. Le brouillon de relance est retiré.','Suspendre la relance jusqu’à justification de résolution, puis reprendre le suivi.'],
 remind:['Contrôler la date, le solde et le dernier contact. GPT-5.4 mini rédige une relance.','Relire, envoyer hors application puis consigner la preuve. Un versement invalide le brouillon.'],
 paid:['Vérifier la référence unique, la date de valeur et le montant.','Règlement partiel → solde restant. Règlement intégral → clôture et calcul des coûts directs connus.'],
 renewal:['Vérifier l’échéance et les propositions déjà envoyées.','Date manquante → attendre une preuve. Date confirmée → préparer un mois avant le terme.'],
 offer:['Relire la proposition et confirmer le nouveau prix annuel.','Rectification → nouvelle rédaction. Validation → attendre la réponse.'],
 response:['Enregistrer l’accord écrit et la nouvelle échéance.','Accord → mettre à jour le contrat. Refus → conserver le motif dans le journal.'],
 closed:['Conserver l’issue, les références et les validations.','Le dossier quitte la file active et reste consultable.']
}
const outputs=[
 'Vérifier la réservation et l’affectation dans le planning. En cas de refus, corriger la disponibilité puis relancer le contrôle.',
 'Contrôler le prélèvement pour le véhicule. Si le magasin est vide, examiner l’autre agence avant tout achat.',
 'Retrouver le technicien et demander le complément. En cas de reprise, rattacher le passage au dossier.',
 'Vérifier l’envoi, l’accord ou le refus dans Relance de devis. Un accord écrit permet d’ouvrir un dossier.',
 'Retrouver les propositions et enregistrer une date vérifiée. Après accord, mettre à jour le contrat dans le dossier.',
 'Examiner le bon en facturation. Écarter les forfaits et factures groupées avant émission.',
 'Laisser le recouvrement suspendu en cas de contestation. Consigner le contrôle de couverture avant reprise.',
 'Confirmer le découvert de règlement et ouvrir le dossier de paiement. Une contestation impose une revue SAV.',
 'Contrôler la réponse du constructeur. Les demandes refusées et acceptées sont archivées hors exécution.',
 'Distinguer ce qui est encaissé, ce qui pourrait être facturé et les ressources engagées. Documenter l’arbitrage.'
]
function caseNodes(c){
 const renew=c.origin?.startsWith('ct/'),debt=c.origin?.startsWith('debt/'),job=c.origin?.startsWith('job/')
 const path=renew?['renewal','offer','response','closed']:debt?full.slice(13):job&&!c.reopened?[...(c.step==='triage'||c.events?.some(e=>e.action===stages.triage[0])?['triage']:[]),...full.slice(11)]:full
 const extras={remind:['Relancer si le solde est échu','Comptabilité'],paid:['Rapprocher le crédit bancaire','Comptabilité']}
 const facts={intake:c.subject,identify:[c.client,c.equipment,c.assetType].filter(Boolean).join(' · '),qualify:c.advice,diagnosis:c.diagnosis,quote:c.proposal,approval:c.agreement,stock:c.part,plan:c.slot,reserve:c.reserved?'Réservation active':'',visit:c.report,control:c.check,billing:c.invoiceDraft,invoice:c.invoice,dispute:c.dispute,remind:c.reminder,paid:c.payments?.map(p=>p.when+' · '+money(p.amount)).join(' · '),closed:c.outcome,offer:c.proposal}
 return path.map((k,i)=>{
  const [title,role]=extras[k]||stages[k]
  const e=[...(c.events||[])].reverse().find(e=>e.action===title||k==='intake'&&e===c.events[0]||k==='remind'&&e.action.includes('relance préparé')||k==='closed'&&e.action===c.outcome)
  const branch=k==='remind'||k==='dispute'||k==='reserve'
  const skip=(k==='quote'||k==='approval')&&c.needsQuote===false||k==='reserve'&&c.part===''||c.outcome==='Offre refusée'&&!renew&&i>path.indexOf('approval')&&k!=='closed'
  const done=!!e||k==='paid'&&c.paid>0||k==='balance'&&c.outcome==='Règlement confirmé'||k==='renewal'&&c.proposal||k==='closed'&&c.outcome
  const state=k===c.step&&k!=='closed'?(c.blocked?'Suspendu':'En cours'):skip?'Dispensé':done?'Tracé':c.step==='closed'?'Sans objet':branch?'Si nécessaire':'À venir'
  return {title,role,info:reasons[k][0],route:reasons[k][1],state,proof:facts[k]||e?.detail,actor:k==='intake'?c.events?.[0]?.actor:e?.actor}
 })
}
function boardNodes({names,shown,gates,reviews,active,current,notes,meta,hints,running,closed,accepted,flow,error}){
 const n=names.length-gates.length
 const nodes=names.map((title,i)=>{
  const g=gates[i-n],vote=g&&reviews.find(r=>r.phase===g.phase),s=shown[i],isAI=i===n-1
  const info=g?g.question:i===0?'Contrôler la source et les lignes du périmètre.':i===1?meta.goal:isAI?'Préparer un avis et vérifier les chiffres utilisés.':meta.stages[i-2]+' · '+(active?.detail||hints[i])
  const state=vote?vote.choice==='yes'?'Accord':'Refus':s?s.ok===false?'À vérifier':'Tracé':closed&&!accepted?'Suspendu':g&&current&&reviews.length===i-n?'À valider':running&&shown.length===i?'En cours':'À venir'
  return {title:s?.title?.replace('Chef · ','Périmètre · ')||title,role:g?.role||(isAI?current?.ai?.model||'GPT-4o mini':'Contrôle automatique'),info,state,
    proof:vote?new Date(vote.created).toLocaleString(locale()):isAI?current?.ai?.message:s?.text,
    route:g?'Accord → '+(names[i+1]||'enregistrer la décision')+'. Refus → interrompre et réexaminer.':isAI?'Texte contrôlé → revue métier. Erreur → interrompre le traitement.':'Puis → '+names[i+1]+'. En cas d’écart, examiner la donnée source.'}
 })
 return [{title:'Sélection du dossier',role:active?.site,info:active?.action||meta.goal,proof:active?.id,state:active?'Sélectionné':'À choisir'},...nodes,
  {title:'Conséquences et suivi',info:outputs[flow],role:meta.role,state:closed?(accepted?'Décidé':'Suspendu'):'À venir',proof:notes?.join(' · ')||error,route:'Consulter les décisions dans le journal de l’espace.'}]
}
function itemNodes(r,kind){
 const billing=kind==='bills',sales=kind==='sales'
 const rows=billing?[
 ['Identifier la facture',r.id+' · '+r.client,true],['Rapprocher le bon',r.job||'Aucune référence de bon. Vérifier les factures groupées.',!!r.job],
 ['Comparer émission et échéance',r.issued+' → '+r.due,true],['Contrôler le solde',money(r.rest)+' TTC',true],
 ['Vérifier la couverture et les litiges',r.dispute?'Recouvrement suspendu, revue SAV requise.':'Contrôler le dernier contact et les versements.',!r.dispute],
 ['Préparer la relance','Uniquement sur un solde échu et sans litige.',r.follow],['Rapprocher les versements','Un crédit par référence bancaire.',!r.rest],['Clôturer','Le solde doit être nul.',!r.rest]]:
 sales?[['Demande reçue',r.requested,true],['Contrôler le devis',r.label+' · '+money(r.price)+' HT',true],['Confirmer la transmission',r.sent||'Renseigner la preuve de transmission.',r.status!=='À envoyer'],['Vérifier le délai','Revoir à J+2 puis sept jours après le dernier contact.',r.status==='À relancer'],['Préparer le texte','Modèle de texte ou reformulation avec GPT-5.4 mini.',r.model],['Confirmer la relance','Consigner la preuve externe.',r.last],['Accord ou refus','Accord → dossier. Refus → classement.',r.caseId||['Acceptés','Refusés'].includes(r.status)]]:
 [['Identifier l’appel',r.date,true],['Rechercher un rappel','Même numéro décroché sous 24 h dans les exports. Pour les imports, vérifier le journal téléphonique.',!!r.wait],['Rechercher une intervention','Demande du client sous 48 h dans le jeu initial.',!!r.client&&!!r.wait],['Qualifier','Confirmer le client et le besoin avant de créer un dossier.',r.proof],['Ouvrir ou classer','Conserver le justificatif et l’identifiant du dossier.',r.proof]]
 return rows.map(([title,info,done])=>({title,info,state:done?'Tracé':billing&&r.dispute?'Suspendu':'À vérifier'}))
}
/** @param {{board?: any, c?: any, item?: any, kind?: string|null}} props */
export function FlowDetails({board=null,c=null,item=null,kind=null}){
 const [all,A]=useState(false)
 const nodes=board?boardNodes(board):c?caseNodes(c):itemNodes(item,kind)
 return <details className="process">
  <summary>Étapes, validations et retours possibles <b>{nodes.length} étapes</b></summary>
  <div className="stepsInner">
   <button className="link" onClick={()=>A(!all)}>{all?'Tout replier':'Afficher tous les détails'}</button>
   {nodes.map(({title,state,info,route,proof,role,actor},i)=><details className={'stepUnit '+(['Tracé','Accord','Décidé'].includes(state)?'done':['Refus','À vérifier','Suspendu'].includes(state)?'hold':['En cours','À valider'].includes(state)?'active':'')} key={i+String(all)} open={all}>
    <summary><span className="stepN">{String(i+1).padStart(2,'0')}</span><b>{title}</b><small>{role}</small><span className="stepState">{state}</span></summary>
    <div><p>{info}</p>{proof&&<p className="stepProof">{proof}</p>}{actor&&<small>Par {actor}</small>}{route&&<p> {route}</p>}</div>
   </details>)}
  </div>
 </details>
}
