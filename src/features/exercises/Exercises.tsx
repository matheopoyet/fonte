import { useMemo, useState } from 'react'
import type { Go } from '../../app/useRoute'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { ExerciseDetail } from './ExerciseDetail'
import { ExerciseForm } from './ExerciseForm'
import { MUSCLES } from './labels'
import { searchExercises } from './search'

export function Exercises({ id, go }: { id?: string; go: Go }) {
  if (id) return <ExerciseDetail id={id} go={go} />
  return <ExerciseList go={go} />
}

function ExerciseList({ go }: { go: Go }) {
  const all = useLiveQuery(() => db.exercises.toArray(), [])
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [creating, setCreating] = useState(false)

  const results = useMemo(
    () => searchExercises((all ?? []).filter((e) => showArchived || !e.archived), query, muscle),
    [all, query, muscle, showArchived],
  )

  if (!all) return null

  return (
    <>
      <input
        className="search"
        type="search"
        placeholder="Rechercher un exercice…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Rechercher un exercice"
      />

      <div className="chips scroll" role="group" aria-label="Filtrer par muscle">
        <button className="chip" aria-pressed={muscle === null} onClick={() => setMuscle(null)}>Tous</button>
        {MUSCLES.map((m) => (
          <button key={m} className="chip" aria-pressed={muscle === m} onClick={() => setMuscle(muscle === m ? null : m)}>{m}</button>
        ))}
      </div>

      <p className="hint count">
        {results.length} exercice{results.length > 1 ? 's' : ''}
        {' · '}
        <button className="link" onClick={() => setShowArchived(!showArchived)}>
          {showArchived ? 'Masquer les archivés' : 'Voir les archivés'}
        </button>
      </p>

      {results.length === 0 ? (
        <p className="empty">
          Aucun résultat.{' '}
          <button className="link" onClick={() => setCreating(true)}>Créer « {query.trim() || 'un exercice'} »</button>
        </p>
      ) : (
        <ul className="list ex-list">
          {results.map((e) => (
            <li key={e.id}>
              <button className={e.archived ? 'row archived' : 'row'} onClick={() => go('exercices', e.id)}>
                <span className="row-main">
                  <b>{e.name}</b>
                  <small>{[e.primaryMuscle, e.equipment].join(' · ')}</small>
                </span>
                {e.isCustom && <span className="badge">perso</span>}
                {e.archived && <span className="badge">archivé</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      <button className="fab" aria-label="Créer un exercice" onClick={() => setCreating(true)}>＋</button>

      {creating && <ExerciseForm exercise={null} all={all} onClose={() => setCreating(false)} />}
    </>
  )
}
