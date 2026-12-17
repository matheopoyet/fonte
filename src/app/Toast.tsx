import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

type ShowUndo = (message: string, undo: () => void | Promise<void>) => void
const ToastContext = createContext<ShowUndo>(() => {})

/** Message avec bouton « Annuler » pendant quelques secondes (suppressions annulables). */
export const useUndoToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; undo: () => void | Promise<void> } | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const show = useCallback<ShowUndo>((message, undo) => {
    window.clearTimeout(timer.current)
    setToast({ message, undo })
    timer.current = window.setTimeout(() => setToast(null), 6000)
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.message}</span>
          <button onClick={async () => { await toast.undo(); setToast(null) }}>Annuler</button>
        </div>
      )}
    </ToastContext.Provider>
  )
}
