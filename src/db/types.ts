// Modèle de données. Poids toujours en kg ; dates en ISO 8601.
// Chaque ligne a un UUID et une date de modification (utile pour export, import, synchro future).

export interface Row {
  id: string
  updatedAt: string
}

export type InputType = 'weight_reps' | 'reps_only' | 'bodyweight_weighted' | 'duration' | 'distance'
export type SetType = 'warmup' | 'normal' | 'drop' | 'failure'

export interface Exercise extends Row {
  name: string
  primaryMuscle: string
  secondaryMuscles: string[]
  equipment: string
  inputType: InputType
  isCustom: boolean
  archived: boolean
}

export interface Routine extends Row {
  name: string
  position: number
  notes: string
}

export interface RoutineExercise extends Row {
  routineId: string
  exerciseId: string
  position: number
  targetSets: number
  repMin: number
  repMax: number
  restSeconds: number
}

export interface Workout extends Row {
  name: string
  startedAt: string
  endedAt: string | null // null tant que la séance est en cours
  routineId: string | null
  notes: string
}

export interface WorkoutExercise extends Row {
  workoutId: string
  exerciseId: string
  position: number
  supersetGroup: number | null
  restSeconds: number | null
  notes: string
}

export interface WorkSet extends Row {
  workoutExerciseId: string
  position: number
  type: SetType
  weightKg: number | null
  reps: number | null
  durationS: number | null
  distanceM: number | null
  rpe: number | null
  doneAt: string | null // null = série pas encore validée
}

export interface BodyMeasure extends Row {
  date: string // AAAA-MM-JJ, une mesure par jour au plus
  weightKg: number | null
  bodyFatPct: number | null
}

/**
 * Fréquence cardiaque d'une séance : une ligne par séance, une valeur moyenne par tranche de 5 s.
 * Chaque échantillon est [secondes depuis le début de la séance, battements par minute].
 */
export interface HeartRecord extends Row {
  workoutId: string
  samples: [number, number][]
}

export interface Setting {
  key: string
  value: unknown
}
