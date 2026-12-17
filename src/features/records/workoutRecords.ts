import { db } from '../../db/db'
import type { OneRmFormula } from '../../lib/calc'
import { loadSessions } from '../stats/sessions'
import { computeRecords, findRecords, type RecordHit } from './records'

export interface ExerciseRecords { exerciseName: string; hits: RecordHit[] }

/** Records battus pendant une séance (terminée), exercice par exercice, par rapport aux séances précédentes. */
export async function workoutRecords(workoutId: string, formula: OneRmFormula): Promise<ExerciseRecords[]> {
  const workout = await db.workouts.get(workoutId)
  if (!workout) return []
  const wes = (await db.workoutExercises.where('workoutId').equals(workoutId).toArray()).sort((a, b) => a.position - b.position)
  const result: ExerciseRecords[] = []
  for (const we of wes) {
    const sessions = await loadSessions(we.exerciseId)
    const before = sessions.filter((s) => s.workout.startedAt < workout.startedAt && s.workout.id !== workoutId)
    const mine = sessions.find((s) => s.workout.id === workoutId)
    if (!mine) continue
    const { session } = findRecords(computeRecords(before.map((s) => s.sets), formula), mine.sets, formula)
    if (session.length === 0) continue
    result.push({ exerciseName: (await db.exercises.get(we.exerciseId))?.name ?? 'Exercice', hits: session })
  }
  return result
}
