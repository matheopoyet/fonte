import { useEffect, useRef, type ReactNode } from 'react'

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

/**
 * Feuille qui monte du bas de l'écran (formulaires, choix). Toucher le fond ou appuyer sur Échap la ferme.
 * Au clavier : le focus entre dans la feuille, Tab y reste enfermé, et il revient au bouton d'origine à la fermeture.
 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  // Relevé au premier rendu : un champ en autoFocus prend le focus dès l'affichage, avant les effets.
  const openerRef = useRef(document.activeElement as HTMLElement | null)

  useEffect(() => {
    const opener = openerRef.current
    const el = box.current!
    // Le champ de saisie d'abord s'il y en a un ; sinon la feuille elle-même (jamais un bouton destructif par défaut).
    const items = () => [...el.querySelectorAll<HTMLElement>(FOCUSABLE)]
    ;(el.querySelector<HTMLElement>('input, textarea') ?? el).focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); return }
      if (e.key !== 'Tab') return
      const list = items()
      if (list.length === 0) return
      const first = list[0], last = list[list.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    el.addEventListener('keydown', onKey)
    return () => { el.removeEventListener('keydown', onKey); opener?.isConnected && opener.focus() }
  }, [])

  return (
    <div className="backdrop" onClick={onClose}>
      <section ref={box} className="sheet" role="dialog" aria-modal aria-label={title} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Fermer" onClick={onClose}>✕</button>
        </header>
        {children}
      </section>
    </div>
  )
}
