import { db } from '../../db/db'
import type { Workout, WorkSet } from '../../db/types'

export interface Session { workout: Workout; sets: WorkSet[] }

/** Séances terminées contenant l'exercice, de la plus ancienne à la plus récente. */
export async function loadSessions(exerciseId: string): Promise<Session[]> {
  const wes = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray()
  const workouts = await db.workouts.bulkGet(wes.map((e) => e.workoutId))
  // Une requête par exercice de séance, en parallèle : nettement plus rapide qu'un `anyOf` sur des centaines de clés.
  const setsByWe = await Promise.all(wes.map((we) => db.sets.where('workoutExerciseId').equals(we.id).toArray()))
  const sessions: Session[] = []
  wes.forEach((_we, i) => {
    const workout = workouts[i]
    if (!workout || workout.endedAt === null) return
    sessions.push({ workout, sets: setsByWe[i].sort((a, b) => a.position - b.position) })
  })
  return sessions.sort((a, b) => a.workout.startedAt.localeCompare(b.workout.startedAt))
}
