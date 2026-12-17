import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sheet } from '../../app/Sheet'
import { db } from '../../db/db'
import { MUSCLES } from '../exercises/labels'
import { searchExercises } from '../exercises/search'

/** Choix d'un ou plusieurs exercices à ajouter à la séance. */
export function ExercisePicker({ onAdd, onClose }: { onAdd: (ids: string[]) => void; onClose: () => void }) {
  const all = useLiveQuery(() => db.exercises.filter((e) => !e.archived).toArray(), [])
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const results = useMemo(() => searchExercises(all ?? [], query, muscle), [all, query, muscle])

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  return (
    <Sheet title="Ajouter des exercices" onClose={onClose}>
      <input className="search" type="search" placeholder="Rechercher…" autoFocus value={query}
        onChange={(e) => setQuery(e.target.value)} aria-label="Rechercher un exercice" />
      <div className="chips scroll" role="group" aria-label="Filtrer par muscle">
        <button className="chip" aria-pressed={muscle === null} onClick={() => setMuscle(null)}>Tous</button>
        {MUSCLES.map((m) => (
          <button key={m} className="chip" aria-pressed={muscle === m} onClick={() => setMuscle(muscle === m ? null : m)}>{m}</button>
        ))}
      </div>
      <ul className="list ex-list picker-list">
        {results.map((e) => (
          <li key={e.id}>
            <button className="row" aria-pressed={picked.includes(e.id)} onClick={() => toggle(e.id)}>
              <span className="row-main"><b>{e.name}</b><small>{e.primaryMuscle} · {e.equipment}</small></span>
              <span className="pick-mark" aria-hidden>{picked.includes(e.id) ? '✓' : ''}</span>
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="empty">Aucun résultat.</li>}
      </ul>
      <div className="sticky-actions">
        <button className="big-btn" disabled={picked.length === 0} onClick={() => onAdd(picked)}>
          {picked.length === 0 ? 'Choisissez un exercice' : `Ajouter (${picked.length})`}
        </button>
      </div>
    </Sheet>
  )
}
