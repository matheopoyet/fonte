import { db } from '../../db/db'
import type { Workout } from '../../db/types'
import { totalVolume } from '../../lib/calc'

export interface HistoryRow {
  workout: Workout
  exerciseNames: string[]
  sets: number // séries de travail (hors échauffement)
  volume: number
}

/** La dernière séance terminée seulement (accueil) : ne charge pas tout l'historique. */
export async function loadLastWorkout(): Promise<HistoryRow | null> {
  const workout = await db.workouts.orderBy('startedAt').reverse().filter((w) => w.endedAt !== null).first()
  if (!workout) return null
  const wes = (await db.workoutExercises.where('workoutId').equals(workout.id).toArray()).sort((a, b) => a.position - b.position)
  const [sets, exercises] = await Promise.all([
    db.sets.where('workoutExerciseId').anyOf(wes.map((e) => e.id)).toArray(),
    db.exercises.bulkGet(wes.map((e) => e.exerciseId)),
  ])
  return {
    workout,
    exerciseNames: exercises.map((e) => e?.name ?? 'Exercice supprimé'),
    sets: sets.filter((s) => s.type !== 'warmup' && s.doneAt !== null).length,
    volume: totalVolume(sets),
  }
}

/** Séances terminées, de la plus récente à la plus ancienne, avec leurs chiffres clés. */
export async function loadHistory(): Promise<HistoryRow[]> {
  const workouts = await db.workouts.orderBy('startedAt').reverse().filter((w) => w.endedAt !== null).toArray()
  const [wes, sets, exercises] = await Promise.all([
    db.workoutExercises.toArray(), db.sets.toArray(), db.exercises.toArray(),
  ])
  const nameOf = new Map(exercises.map((e) => [e.id, e.name]))
  const setsOf = new Map<string, typeof sets>()
  for (const s of sets) {
    const list = setsOf.get(s.workoutExerciseId)
    if (list) list.push(s)
    else setsOf.set(s.workoutExerciseId, [s])
  }
  const wesOf = new Map<string, typeof wes>()
  for (const e of wes) {
    const list = wesOf.get(e.workoutId)
    if (list) list.push(e)
    else wesOf.set(e.workoutId, [e])
  }

  return workouts.map((workout) => {
    const mine = (wesOf.get(workout.id) ?? []).sort((a, b) => a.position - b.position)
    const mySets = mine.flatMap((e) => setsOf.get(e.id) ?? [])
    return {
      workout,
      exerciseNames: mine.map((e) => nameOf.get(e.exerciseId) ?? 'Exercice supprimé'),
      sets: mySets.filter((s) => s.type !== 'warmup' && s.doneAt !== null).length,
      volume: totalVolume(mySets),
    }
  })
}
