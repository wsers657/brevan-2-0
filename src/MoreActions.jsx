import React, {useEffect, useRef, useState, useId} from 'react'

// Le menu reste dans l’ordre de tabulation, y compris sans souris.
export function MoreActions({children}) {
  const [open, setOpen] = useState(false)
  const button = useRef(null)
  const container = useRef(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const outside = e => {
      if (!container.current?.contains(e.target)) setOpen(false)
    }
    const escape = e => {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current.focus()
      }
    }
    document.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  return <div ref={container} className="moreActions">
    <button className="ghost" type="button" ref={button} aria-controls={id} aria-expanded={open} onClick={() => setOpen(!open)}>Plus</button>
    <div id={id} hidden={!open} className="actionList" onClick={e=>{
      if(e.target.closest('button')) {
        button.current.focus()
        setOpen(false)
      }
    }}>{children}</div>
  </div>
}
