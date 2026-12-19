import {locale,t} from './i18n'
import React, {useRef, useState, useEffect} from 'react'
import {money} from '../stages.js'
import {indicators, readIndicator, sourceRoot, cutoff, lyonOnly} from './provenance'

const number = n => n.toLocaleString(locale())

export function Indicators({desk,site,view}) {
 const [selected, setSelected] = useState(null)
 const opener = useRef(null)
 const dialog = useRef(null)
 useEffect(()=>{
  if(selected && !dialog.current.open) dialog.current.showModal()
 },[selected])

 const onlyLyon = data => data.group === 'Bons ciblés' && site === 'Paris'
 function show(event, data) {
  opener.current = event.currentTarget
  setSelected(data)
 }
 function follow() {
  const group = selected.group
  dialog.current.close()
  view(group)
  requestAnimationFrame(()=>document.querySelector('.recovery .marked')?.focus({preventScroll:true}))
 }
 return <>
  <div className="levers">
   {indicators.map(indicator=>{
    const data = readIndicator(desk, indicator)
    return <button key={data.group} aria-haspopup="dialog" onClick={event=>show(event,data)}>
     <span>{data.title}</span>
     <strong>{number(data.count)}</strong>
     <small>{money(data.amount)} · {data.unit}</small>
     {onlyLyon(data) && <span className="scopeNote">{lyonOnly}</span>}
    </button>
   })}
  </div>
  <dialog className="evidence" ref={dialog} aria-labelledby="evidence-title"
   onClick={event=>{if(event.target===event.currentTarget)dialog.current.close()}}
   onClose={()=>{setSelected(null);opener.current?.focus({preventScroll:true})}}>
   {selected && <>
    <div className="evidenceHead"><b>Origine du chiffre · {site}</b><button className="ghost" onClick={()=>dialog.current.close()}>Fermer</button></div>
    <div className="text">
     <div className="metric">
      <h2 id="evidence-title">{selected.title}</h2>
      <strong>{number(selected.count)}</strong>
      <b>{money(selected.amount)} · {selected.unit}</b>
      <small>{selected.status}</small>
     </div>
     {onlyLyon(selected)&&<p>{lyonOnly}</p>}
     <h3>Quels dossiers sont retenus ?</h3><p>{selected.rule}</p>
     <h3>Comment lire le montant ?</h3><p>{selected.calculation}</p>
     <h3>Fichiers sources</h3>
     <div className="links">{selected.sources.map(file=><a target="_blank" rel="noopener noreferrer" key={file} href={sourceRoot+file}>{file.split('/').pop()}</a>)}</div>
     <p className="muted">Données arrêtées au <time dateTime={cutoff}>30/11/2026</time>. Les imports et les prises en charge de cet espace peuvent modifier la file disponible.</p>
    </div>
    <div className="nextAction"><button className="primary" onClick={follow}>
     {selected.remaining>1?'Voir les '+number(selected.remaining)+' dossiers':selected.remaining===1?'Voir le dossier':'Consulter la file'}
    </button></div>
   </>}
  </dialog>
 </>
}
