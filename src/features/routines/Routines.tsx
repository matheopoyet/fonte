import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sheet } from '../../app/Sheet'
import { useUndoToast } from '../../app/Toast'
import type { Go } from '../../app/useRoute'
import { db } from '../../db/db'
import type { Routine } from '../../db/types'
import {
  createRoutine, deleteRoutine, duplicateRoutine, moveRoutine, startFromRoutine,
} from './actions'

interface Row { routine: Routine; names: string[]; sets: number }

/** Liste des routines de l'accueil : démarrer, modifier, dupliquer, ordonner, supprimer. */
export function Routines({ go, hasActive }: { go: Go; hasActive: boolean }) {
  const rows = useLiveQuery(async (): Promise<Row[]> => {
    const [routines, items, exercises] = await Promise.all([db.routines.toArray(), db.routineExercises.toArray(), db.exercises.toArray()])
    const nameOf = new Map(exercises.map((e) => [e.id, e.name]))
    return routines.sort((a, b) => a.position - b.position).map((routine) => {
      const mine = items.filter((i) => i.routineId === routine.id).sort((a, b) => a.position - b.position)
      return { routine, names: mine.map((i) => nameOf.get(i.exerciseId) ?? '?'), sets: mine.reduce((n, i) => n + i.targetSets, 0) }
    })
  }, [])
  const [menu, setMenu] = useState<Row | null>(null)
  const showUndo = useUndoToast()
  if (!rows) return null

  async function start(id: string) {
    await startFromRoutine(id)
    go('seance')
  }

  const index = menu ? rows.findIndex((r) => r.routine.id === menu.routine.id) : -1

  return (
    <>
      {rows.length === 0 && <p className="empty">Aucune routine. Créez-en une, ou enregistrez une séance terminée comme routine.</p>}

      {rows.map((r) => (
        <section className="card routine-card" key={r.routine.id}>
          <header className="card-head">
            <div>
              <h3>{r.routine.name}</h3>
              <small className="muted">{r.names.length} exercice{r.names.length > 1 ? 's' : ''} · {r.sets} séries</small>
            </div>
            <button className="icon-btn" aria-label={`Options de ${r.routine.name}`} onClick={() => setMenu(r)}>⋯</button>
          </header>
          {r.names.length > 0 && <p className="names-line">{r.names.join(', ')}</p>}
          <button className="big-btn small" disabled={r.names.length === 0}
            onClick={() => (hasActive ? go('seance') : start(r.routine.id))}>
            {hasActive ? 'Séance en cours : reprendre' : 'Démarrer cette routine'}
          </button>
        </section>
      ))}

      <button className="big-btn secondary" onClick={async () => go('routine', await createRoutine())}>＋ Nouvelle routine</button>

      {menu && (
        <Sheet title={menu.routine.name} onClose={() => setMenu(null)}>
          <div className="menu">
            <button onClick={() => { go('routine', menu.routine.id); setMenu(null) }}>Modifier</button>
            <button onClick={async () => { await duplicateRoutine(menu.routine.id); setMenu(null) }}>Dupliquer</button>
            <button disabled={index <= 0} onClick={async () => { await moveRoutine(menu.routine.id, -1); setMenu(null) }}>↑ Monter</button>
            <button disabled={index === rows.length - 1} onClick={async () => { await moveRoutine(menu.routine.id, 1); setMenu(null) }}>↓ Descendre</button>
            <button className="danger" onClick={async () => { const undo = await deleteRoutine(menu.routine.id); setMenu(null); showUndo('Routine supprimée', undo) }}>
              Supprimer
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}
