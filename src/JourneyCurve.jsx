import React from 'react'

// Chaque sommet de la courbe coïncide avec le centre d’une colonne du parcours.
// Un tronçon entier par étape permet aussi de commencer à la facture pour les reprises.
export function JourneyCurve({count, current, start, stopped}) {
  const x = i => (i + 0.5) * 100
  const y = i => i % 2 ? 92 : 36
  const parts = Array.from({length: count - 1}, (_,i) =>
    'M'+x(i)+' '+y(i)+' C'+(x(i)+36)+' '+y(i)+' '+(x(i+1)-36)+' '+y(i+1)+' '+x(i+1)+' '+y(i+1))
  const progress = parts.slice(start, Math.max(start, Math.min(current,stopped-1))).join(' ')
  return <svg className="journeyCurve" aria-hidden="true" viewBox={'0 0 '+count*100+' 128'} preserveAspectRatio="none">
    <path d={parts.join(' ')} vectorEffect="non-scaling-stroke"/>
    {progress && <path className="traveled" d={progress.replace(/ M[\d.]+ [\d.]+/g,'')} pathLength="1" vectorEffect="non-scaling-stroke"/>}
  </svg>
}
