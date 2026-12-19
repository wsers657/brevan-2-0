export const groups=['Opérations','Développement','Finance','Direction']
// Chaque fonction a ses propres étapes de contrôle (stages) et son responsable final.
export const catalog = [
 ['Planning & affectations',0,'Planificateur','bhsmv','Avant chaque départ, vérifier ensemble le créneau, les conflits, la pièce, le véhicule et un éventuel remplaçant.',['Créneau','Conflit','Pièce','Véhicule','Remplaçant']],
 ['Stocks & véhicules',0,'Magasinier','mvsk','Repérer les kits incomplets et les possibilités de réassort local ou intersite.',['Kit','Magasin local','Autre agence','Réassort']],
 ['Rapports techniques',0,'Chef technique','il','Préparer la reprise des bons incomplets ou non résolus avant facturation.',['Bon','Durée','Compte rendu','Résultat']],
 ['Devis & opportunités',1,'Administration des ventes','dil','Traiter les devis sans réponse ou à préparer, en signalant ceux nés sur le terrain.',['Demande','Envoi','Montant','Origine terrain']],
 ['Renouvellements',1,'Responsable contrats','c','Revoir les contrats à reconduction expresse échus sans renouvellement.',['Contrat','Formule','Échéance','Reconduction']],
 ['Bons à facturer',2,'Facturation','lycep','Rechercher les dépannages lyonnais sans facture identifiable avant la clôture à six semaines.',['Bon','Couverture','Pièces','Factures J+42','Tarif grille']],
 ['Contrats & litiges',2,'Responsable SAV','yfilcekp','Comparer chaque retour sous contrat facturé à ce que prévoit la formule.',['Retour','Contrat','Pièces catalogue','Facture','Écart']],
 ['Recouvrement',2,'Comptabilité','fyilcekp','Isoler les échéances dépassées et faire lever les litiges avant toute relance.',['Échéance','Relances','Bon lié','Litige']],
 ['Garanties',2,'Achats','g','Suivre les demandes en attente et consulter les décisions du constructeur.',['Demande','Pièce','État','Avoir']],
 ['Vue consolidée',3,'Direction','bhsmvdfy','Séparer capacité, montant des offres et trésorerie à recouvrer, sans les additionner.',['Capacité','Offres','Trésorerie']]
].map(([name,g,role,keys,goal,stages],id)=>({name,g,role,keys,goal,stages,id,group:groups[g]}))
