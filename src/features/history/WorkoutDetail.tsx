import { useLiveQuery } from 'dexie-react-hooks'
import { useUndoToast } from '../../app/Toast'
import type { Go } from '../../app/useRoute'
import { db } from '../../db/db'
import { formatDuration } from '../../lib/calc'
import { fmtLongDay, fmtTime } from '../../lib/dates'
import { fmtWeight } from '../../lib/units'
import { useUnit } from '../../lib/useUnit'
import { HeartCard } from '../heart/HeartChart'
import { routineFromWorkout } from '../routines/actions'
import { deleteWorkout, updateWorkout } from '../workout/actions'
import { WorkoutBody } from '../workout/WorkoutBody'
import { loadHistory } from './queries'

/** Séance terminée : même écran de saisie que la séance en cours, pour tout corriger après coup. */
export function WorkoutDetail({ id, go }: { id: string; go: Go }) {
  // null = introuvable, undefined = chargement
  const workout = useLiveQuery(async () => (await db.workouts.get(id)) ?? null, [id])
  const volume = useLiveQuery(async () => (await loadHistory()).find((r) => r.workout.id === id)?.volume ?? 0, [id])
  const showUndo = useUndoToast()
  const unit = useUnit()

  if (workout === undefined) return null
  if (workout === null || workout.endedAt === null) {
    return (
      <>
        <button className="link back" onClick={() => go('historique')}>‹ Historique</button>
        <p className="empty">Séance introuvable.</p>
      </>
    )
  }

  async function remove() {
    const undo = await deleteWorkout(id)
    go('historique')
    showUndo('Séance supprimée', undo)
  }

  const duration = Date.parse(workout.endedAt) - Date.parse(workout.startedAt)

  return (
    <>
      <button className="link back" onClick={() => go('historique')}>‹ Historique</button>
      <input
        className="wk-name detail-name"
        aria-label="Nom de la séance"
        value={workout.name}
        onChange={(e) => updateWorkout(workout.id, { name: e.target.value })}
      />
      <p className="hint">
        {fmtLongDay(workout.startedAt)} · {fmtTime(workout.startedAt)} · {formatDuration(duration)} · {fmtWeight(volume ?? 0, unit, 0)}
      </p>

      <HeartCard workoutId={id} durationS={Math.round(duration / 1000)} />

      <WorkoutBody workout={workout} />

      <button className="big-btn secondary" onClick={async () => go('routine', await routineFromWorkout(id))}>Enregistrer comme routine</button>
      <button className="big-btn secondary danger" onClick={remove}>Supprimer la séance</button>
    </>
  )
}
