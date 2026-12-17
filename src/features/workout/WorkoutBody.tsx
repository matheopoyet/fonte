import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Workout } from '../../db/types'
import { formatTarget } from '../routines/derive'
import { addExercises, updateWorkout } from './actions'
import { ExerciseCard } from './ExerciseCard'
import { ExercisePicker } from './ExercisePicker'

/**
 * Corps commun d'une séance : exercices, séries, ajout, note.
 * Sert à la séance en cours et à la modification d'une séance terminée (`workout.endedAt` renseigné).
 */
export function WorkoutBody({ workout }: { workout: Workout }) {
  const past = workout.endedAt !== null
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const wes = useLiveQuery(
    async () => (await db.workoutExercises.where('workoutId').equals(workout.id).toArray()).sort((a, b) => a.position - b.position),
    [workout.id],
  )
  // Objectifs de la routine d'origine, par exercice (séances démarrées depuis une routine).
  const targets = useLiveQuery(async () => {
    if (!workout.routineId) return new Map<string, string>()
    const items = await db.routineExercises.where('routineId').equals(workout.routineId).toArray()
    return new Map(items.map((i) => [i.exerciseId, formatTarget(i)]))
  }, [workout.routineId])
  const [picker, setPicker] = useState(false)

  if (!exercises || !wes) return null
  const byId = new Map(exercises.map((e) => [e.id, e]))

  return (
    <>
      {wes.length === 0 && <p className="empty">{past ? 'Aucun exercice dans cette séance.' : 'Ajoutez votre premier exercice pour commencer.'}</p>}

      {wes.map((we, i) => {
        const exercise = byId.get(we.exerciseId)
        if (!exercise) return null
        return (
          <ExerciseCard
            key={we.id}
            we={we}
            exercise={exercise}
            workoutId={workout.id}
            pastWorkout={past ? workout : undefined}
            target={targets?.get(we.exerciseId)}
            isFirst={i === 0}
            isLast={i === wes.length - 1}
            nextInSuperset={we.supersetGroup !== null && wes[i + 1]?.supersetGroup === we.supersetGroup}
          />
        )
      })}

      <button className="big-btn" onClick={() => setPicker(true)}>＋ Ajouter un exercice</button>

      <label className="field">
        Note de la séance
        <textarea className="note" defaultValue={workout.notes} placeholder="Forme du jour, sensations…"
          onChange={(e) => updateWorkout(workout.id, { notes: e.target.value })} />
      </label>

      {picker && (
        <ExercisePicker
          onClose={() => setPicker(false)}
          onAdd={async (ids) => { await addExercises(workout.id, ids, past ? workout : undefined); setPicker(false) }}
        />
      )}
    </>
  )
}
