// Les règles décrivent le périmètre initial. Les montants, eux, proviennent du dossier en cours.
export const sourceRoot = 'https://github.com/abhinxx/kaoly-hackathon-2026/blob/c15718258f037136489e2aea5a8225390ad3687d/data/'
export const cutoff = '2026-11-30'
export const lyonOnly = 'Ce contrôle porte uniquement sur les dépannages de Lyon.'

export const indicators = [
 {
  group:'Bons ciblés',
  title:'Visites à vérifier',
  unit:'Base théorique HT',
  status:'Estimation théorique',
  rule:'À Lyon, nous retenons les dépannages terminés et résolus en semaine du 1er janvier au 19 octobre 2026, saisis sous 42 jours. Nous écartons les visites avec contrat, pièce ou facture du client retrouvée dans les 42 jours.',
  calculation:'69 € de déplacement et 86 € par heure, arrondie à la demi-heure supérieure avec une heure minimum. Vérifier les forfaits et les factures groupées avant de facturer.',
  sources:['interventions/interventions_lyon.csv','interventions/pieces_utilisees.csv','finance/factures_lyon_ebp.csv','contrats/contrats_maintenance.csv','parc/parc_equipements.csv']
 },
 {
  group:'Impayés',
  title:'Factures échues',
  unit:'Solde TTC',
  status:'Mesuré',
  rule:'Factures émises au plus tard le 30 novembre 2026 dont la date d’échéance est dépassée et pour lesquelles aucun règlement n’est enregistré à cette date.',
  calculation:'Somme des soldes TTC dans les exports Sage et EBP. Les dossiers déjà pris en charge restent dans le total historique. Vérifier le dernier paiement et les litiges avant de relancer.',
  sources:['finance/factures_idf_sage.csv','finance/factures_lyon_ebp.csv']
 },
 {
  group:'Sans proposition',
  title:'Contrats sans offre retrouvée',
  unit:'Anciens tarifs HT / an',
  status:'Mesuré, autres canaux à vérifier',
  rule:'Contrats échus depuis décembre 2025 sans courriel intitulé « Renouvellement de votre contrat » envoyé par la boîte contrats.',
  calculation:'Somme des anciennes redevances annuelles HT. Vérifier les accords par téléphone et les autres boîtes de messagerie. Un renouvellement dépend de la réponse du client.',
  sources:['contrats/contrats_maintenance.csv','messagerie/courriels.jsonl']
 }
]

export function readIndicator(desk, indicator) {
 const {group} = indicator
 const remaining = desk.counts[group] || 0
 // Les échéances du relevé restent visibles même si un salarié traite déjà le dossier.
 return {
  ...indicator,
  remaining,
  count: group === 'Impayés' ? desk.overdue : remaining,
  amount: group === 'Impayés' ? desk.outstanding : desk.totals[group] || 0
 }
}
