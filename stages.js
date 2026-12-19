// Le serveur et le poste de travail utilisent la même définition des transitions.
export const stages = {
  intake: ['Prendre la demande','Responsable SAV',0,'Ouvrir le dossier'],
  triage: ['Vérifier la suite de la visite','Responsable SAV',3,'Transmettre le dossier'],
  identify: ['Identifier le client et le matériel','Responsable SAV',0,'Confirmer les références'],
  qualify: ['Qualifier la prise en charge','Responsable SAV',0,'Analyser avec l’IA'],
  diagnosis: ['Valider le diagnostic préliminaire','Chef technique',1,'Confirmer le périmètre'],
  quote: ['Préparer le devis','Administration des ventes',1,'Valider le devis'],
  approval: ['Recueillir l’accord client','Administration des ventes',1,'Enregistrer l’accord'],
  stock: ['Vérifier la pièce nécessaire','Magasinier',2,'Confirmer le besoin'],
  plan: ['Planifier le passage','Planificateur',2,'Affecter le technicien'],
  reserve: ['Réserver le matériel','Magasinier',2,'Réserver et autoriser le départ'],
  visit: ['Renseigner le bon de visite','Technicien',3,'Transmettre le rapport'],
  control: ['Contrôler la prestation','Chef technique',3,'Confirmer la réalisation'],
  billing: ['Contrôler la facturation','Facturation',4,'Préparer la facture avec l’IA'],
  invoice: ['Valider la facture','Facturation',4,'Confirmer l’émission'],
  balance: ['Suivre le règlement','Comptabilité',5,'Rapprocher un versement'],
  dispute: ['Instruire le litige','Responsable SAV',5,'Lever le litige'],
  renewal: ['Préparer le renouvellement','Responsable contrats',1,'Rédiger avec l’IA'],
  offer: ['Contrôler la proposition','Responsable contrats',1,'Valider la proposition'],
  response: ['Suivre la proposition','Responsable contrats',1,'Enregistrer le renouvellement'],
  closed: ['Clôturé','Direction',6,'']
}
export const branches = ['Dépannage','Installation','Maintenance']
export const money = n => (n/100).toLocaleString('en-IE',{style:'currency',currency:'EUR'})
export const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date())
export function previousMonth(iso){
  const [year,month,day]=iso.split('-').map(Number)
  const last=new Date(Date.UTC(year,month-1,0)).getUTCDate()
  return new Date(Date.UTC(year,month-2,Math.min(day,last))).toISOString().slice(0,10)
}
