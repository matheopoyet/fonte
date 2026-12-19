import Dexie, { type Table } from 'dexie'
import type {
  BodyMeasure, Exercise, HeartRecord, Routine, RoutineExercise, Setting, WorkSet, Workout, WorkoutExercise,
} from './types'

class FonteDB extends Dexie {
  exercises!: Table<Exercise, string>
  routines!: Table<Routine, string>
  routineExercises!: Table<RoutineExercise, string>
  workouts!: Table<Workout, string>
  workoutExercises!: Table<WorkoutExercise, string>
  sets!: Table<WorkSet, string>
  bodyMeasures!: Table<BodyMeasure, string>
  settings!: Table<Setting, string>
  heartRates!: Table<HeartRecord, string>

  constructor() {
    super('fonte')
    // Seuls les champs indexés sont listés ; les autres sont stockés quand même.
    this.version(1).stores({
      exercises: 'id, name, primaryMuscle, archived',
      routines: 'id, position',
      routineExercises: 'id, routineId, exerciseId',
      workouts: 'id, startedAt, endedAt',
      workoutExercises: 'id, workoutId, exerciseId',
      sets: 'id, workoutExerciseId, doneAt',
      bodyMeasures: 'id, &date',
      settings: 'key',
    })
    // Version 2 : fréquence cardiaque (une ligne par séance). Les autres tables ne changent pas.
    this.version(2).stores({
      heartRates: 'id, &workoutId',
    })
  }
}

export const db = new FonteDB()

export const newId = () => crypto.randomUUID()
export const now = () => new Date().toISOString()

/** Demande au navigateur de ne pas vider les données quand le téléphone manque de place. */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  return (await navigator.storage.persisted()) || (await navigator.storage.persist())
}
