import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sheet } from '../../app/Sheet'
import { useUndoToast } from '../../app/Toast'
import type { Go } from '../../app/useRoute'
import { db } from '../../db/db'
import type { RoutineExercise } from '../../db/types'
import { clampRest, formatClock, STEP_SECONDS } from '../rest/restMath'
import { NumberInput } from '../workout/NumberInput'
import { ExercisePicker } from '../workout/ExercisePicker'
import {
  addRoutineExercises, deleteRoutine, moveRoutineExercise, removeRoutineExercise, updateRoutine, updateRoutineExercise,
} from './actions'

export function RoutineEditor({ id, go }: { id: string; go: Go }) {
  const routine = useLiveQuery(async () => (await db.routines.get(id)) ?? null, [id])
  const items = useLiveQuery(
    async () => (await db.routineExercises.where('routineId').equals(id).toArray()).sort((a, b) => a.position - b.position),
    [id],
  )
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const [picker, setPicker] = useState(false)
  const [menu, setMenu] = useState<RoutineExercise | null>(null)
  const showUndo = useUndoToast()

  if (routine === undefined || !items || !exercises) return null
  if (routine === null) {
    return (
      <>
        <button className="link back" onClick={() => go('accueil')}>‹ Accueil</button>
        <p className="empty">Routine introuvable.</p>
      </>
    )
  }
  const nameOf = new Map(exercises.map((e) => [e.id, e.name]))
  const menuIndex = menu ? items.findIndex((i) => i.id === menu.id) : -1

  return (
    <>
      <button className="link back" onClick={() => go('accueil')}>‹ Accueil</button>
      <input className="wk-name detail-name" aria-label="Nom de la routine" value={routine.name}
        onChange={(e) => updateRoutine(id, { name: e.target.value })} />

      {items.length === 0 && <p className="empty">Ajoutez les exercices de la routine.</p>}

      {items.map((item) => (
        <section className="card" key={item.id}>
          <header className="card-head">
            <h2>{nameOf.get(item.exerciseId) ?? 'Exercice supprimé'}</h2>
            <button className="icon-btn" aria-label={`Options de ${nameOf.get(item.exerciseId)}`} onClick={() => setMenu(item)}>⋯</button>
          </header>

          <div className="target-row">
            <span>Séries</span>
            <div className="stepper">
              <button aria-label="Moins une série" onClick={() => updateRoutineExercise(item.id, { targetSets: Math.max(1, item.targetSets - 1) })}>−</button>
              <b>{item.targetSets}</b>
              <button aria-label="Plus une série" onClick={() => updateRoutineExercise(item.id, { targetSets: Math.min(20, item.targetSets + 1) })}>+</button>
            </div>
          </div>

          <div className="target-row">
            <span>Répétitions</span>
            <div className="range">
              <NumberInput label="Répétitions minimum" value={item.repMin}
                onChange={(n) => { if (n !== null && n >= 1) updateRoutineExercise(item.id, { repMin: n, repMax: Math.max(item.repMax, n) }) }} />
              <span>à</span>
              <NumberInput label="Répétitions maximum" value={item.repMax}
                onChange={(n) => { if (n !== null && n >= item.repMin) updateRoutineExercise(item.id, { repMax: n }) }} />
            </div>
          </div>

          <div className="target-row">
            <span>Repos</span>
            <div className="stepper">
              <button aria-label="Moins 15 secondes de repos" onClick={() => updateRoutineExercise(item.id, { restSeconds: clampRest(item.restSeconds - STEP_SECONDS) })}>−15</button>
              <b>{formatClock(item.restSeconds)}</b>
              <button aria-label="Plus 15 secondes de repos" onClick={() => updateRoutineExercise(item.id, { restSeconds: clampRest(item.restSeconds + STEP_SECONDS) })}>+15</button>
            </div>
          </div>
        </section>
      ))}

      <button className="big-btn" onClick={() => setPicker(true)}>＋ Ajouter un exercice</button>

      <label className="field">
        Notes
        <textarea className="note" defaultValue={routine.notes} placeholder="Consignes, tempo, rappels…"
          onChange={(e) => updateRoutine(id, { notes: e.target.value })} />
      </label>

      <button className="big-btn secondary danger"
        onClick={async () => { const undo = await deleteRoutine(id); go('accueil'); showUndo('Routine supprimée', undo) }}>
        Supprimer la routine
      </button>

      {picker && (
        <ExercisePicker onClose={() => setPicker(false)} onAdd={async (ids) => { await addRoutineExercises(id, ids); setPicker(false) }} />
      )}

      {menu && (
        <Sheet title={nameOf.get(menu.exerciseId) ?? 'Exercice'} onClose={() => setMenu(null)}>
          <div className="menu">
            <button disabled={menuIndex <= 0} onClick={async () => { await moveRoutineExercise(id, menu.id, -1); setMenu(null) }}>↑ Monter</button>
            <button disabled={menuIndex === items.length - 1} onClick={async () => { await moveRoutineExercise(id, menu.id, 1); setMenu(null) }}>↓ Descendre</button>
            <button className="danger" onClick={async () => { const undo = await removeRoutineExercise(menu.id); setMenu(null); showUndo('Exercice retiré', undo) }}>
              Retirer de la routine
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}
