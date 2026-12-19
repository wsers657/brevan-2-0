import {stages, money} from '../stages.js'

// Ces valeurs représentent le jeu de rôle du jury. Le moteur de production
// vérifie chaque transition, la disponibilité du stock et le solde de la facture.
export const scenario = {
 site:'Paris',kind:'Dépannage',channel:'Appel',
 subject:'Bonjour, ma machine à glaçons ne produit plus que des glaçons creux. Le service commence à midi. Pouvez-vous intervenir ?',
 client:'CLI-18356',equipment:'EQ-201435',part:'POMPE-GLA-100',tech:'E052'
}

export const path = ['intake','identify','qualify','diagnosis','quote','approval','stock','plan','reserve','visit','control','billing','invoice','balance','closed']

// Une étape de rédaction appelle le modèle uniquement sur demande explicite.
// Les autres étapes sont des contrôles du système ou des décisions humaines.
export const agents = {
 qualify:['Qualification','GPT-5.4','demande, matériel, priorité et couverture','advice'],
 quote:['Devis','GPT-5.4 mini','demande, diagnostic validé et couverture','proposal'],
 visit:['Contrôle technique','GPT-5.4','diagnostic, pièce, résultat et rapport','check'],
 billing:['Facturation','GPT-5.4 mini','rapport, contrôles et prestation justifiée','invoiceDraft']
}

export const labels={
 intake:'Appel entrant',identify:'Fiche client',qualify:'Qualification',diagnosis:'Diagnostic',
 quote:'Devis',approval:'Accord client',stock:'Disponibilité',plan:'Planning',reserve:'Réservation',
 visit:'Intervention',control:'Contrôle du bon',billing:'Facturation',invoice:'Émission',
 balance:'Règlement',dispute:'Litige',closed:'Clôture'
}

export function prepareStep(c,day,resources,useAI){
 const {client,equipment,part,tech}=scenario
 const asset=resources?.assets.find(row=>row[0]===equipment)
 const stock=resources?.parts.find(row=>row[0]===part)?.[1]
 const manual=message=>useAI?{}:{manual:message}
 const invoice='DEMO-'+c.id
 const operations={
  intake:['Décrocher et créer le dossier',scenario.subject,{...scenario}],
  identify:['Confirmer le client',client+' · '+equipment+' · '+(asset?.[1]||'Recherche dans le parc…')+' · '+(resources?.history.length??0)+' visites récentes dans le dossier.',{client,equipment}],
  qualify:['Qualifier la panne','L’établissement demande un dépannage avant le service. Le SAV vérifie la prise en charge et transmet le contexte au chef technique.',{priority:'P2',cover:'Hors contrat',coverProof:'Hypothèse du scénario de formation validée par le SAV.',...manual('Exemple manuel · contrôler le débit d’eau et la pompe avant remplacement.')}],
  diagnosis:['Confirmer le diagnostic','Après contrôle, le chef technique demande un devis pour la pompe. Avec un accord existant, le parcours passerait directement au stock.',{diagnosis:'Contrôle de la circulation d’eau, remplacement de la pompe si nécessaire et essai.',needsQuote:'oui'}],
  quote:['Préparer le devis','Le commercial fixe le prix de l’exercice à 165,00 € HT. La proposition reprend le diagnostic et la demande du client.',{quote:'165',...manual('Exemple manuel · contrôle et remplacement de la pompe, essai de fabrication de glace.')}],
  approval:['Enregistrer l’accord','Le client du scénario accepte le devis. Sans cet accord, le magasin ne réserve rien.',{note:'Accord du client simulé pour le devis du dossier '+c.id}],
  stock:['Contrôler la pièce',part+' · '+(stock??'…')+' en magasin à Paris. Cette lecture utilise le stock disponible dans cet espace.',{part}],
  plan:['Affecter le technicien',tech+' · 09 h 10 – 09 h 56. Le serveur contrôle les conflits avant de retenir le créneau du scénario.',{tech,day,start:'09:10',end:'09:56',available:true}],
  reserve:['Réserver la pièce',part+' · une unité sera retirée du disponible pour ce passage. Un retour au stock la libère.',{checked:true}],
  visit:['Transmettre le rapport','Le technicien déclare 46 minutes sur site et 55,00 € de coût direct. Le rapport passe au contrôle avant facturation.',{minutes:'46',result:'Résolu',report:'Pompe remplacée. Débit rétabli, un cycle de production testé, glaçons complets.',cost:'55',...manual('Exemple manuel · résultat documenté, essai de production consigné.')}],
  control:['Valider le bon','Le chef technique contrôle le résultat et les pièces. Une anomalie impose une reprise avant la facture.',{checked:true}],
  billing:['Préparer la facture','Le service facturation vérifie le bon, le devis accepté et les doublons. Base de l’exercice de 165,00 € HT, soit 198,00 € TTC.',{checked:true,net:'165',total:'198',due:day,note:'Vérification du devis et du bon de formation',...manual('Exemple manuel · remplacement de la pompe de circulation et contrôle de production.')}],
  invoice:['Confirmer l’émission simulée','La facture '+invoice+' entre dans le suivi des règlements du scénario. Aucun envoi au client.',{checked:true,invoice,finalText:c.invoiceDraft}],
  balance:['Confirmer le règlement fictif','Facture '+c.invoice+' · '+money((c.total||0)-c.paid)+' TTC. Le crédit est simulé dans cet exercice. En espace équipe, un crédit importé est obligatoire.',{payment:String((c.total-c.paid)/100),when:day,bank:'ESSAI-'+c.id,checked:true}],
  dispute:['Lever le litige','Le SAV vérifie le bon avec le client. Le règlement reste suspendu pendant cette étape.',{note:'Prestation confirmée par le client du scénario.'}],
  closed:['Rejouer','Le solde est nul. Le dossier garde les validations, les écrits et le détail du versement fictif.',{}]
 }
 const [action,description,form]=operations[c.step]
 return {action,description,form,role:stages[c.step][1]}
}

export function createWorkspace(){
 return Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
}

// Même API métier. L’espace d’exercice ne reçoit ni le cookie de l’équipe,
// ni la clé d’un espace partagé. Les écritures sont isolées de leurs dossiers.
export async function callAPI(workspace,params){
 const response=await fetch('/api/cycle',{
  method:'POST',credentials:'omit',
  headers:{'Content-Type':'application/json','x-workspace':workspace},
  body:JSON.stringify({site:scenario.site,flow:0,...params})
 })
 const data=await response.json()
 if(!response.ok)throw Error(data.error||'Le dossier n’a pas avancé.')
 return data
}

export async function loadCall(workspace,id){
 const desk=await callAPI(workspace,{action:'read',id})
 const current=desk.current||desk.cases[0]
 if(!desk.current&&current)return loadCall(workspace,current.id)
 const c=current||{step:'intake',events:[],paid:0}
 const resources=['identify','stock','plan','reserve','visit'].includes(c.step)?
    await callAPI(workspace,{action:'resources',id:c.id,client:scenario.client,equipment:scenario.equipment}):null
 return {c,resources,day:desk.day,revision:desk.revision}
}
