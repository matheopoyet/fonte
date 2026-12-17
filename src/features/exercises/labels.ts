import type { InputType } from '../../db/types'

// Groupes musculaires (valeurs stockées telles quelles : appli perso, en français).
export const MUSCLES = [
  'Pectoraux', 'Dos', 'Épaules', 'Biceps', 'Triceps', 'Avant-bras', 'Trapèzes', 'Lombaires',
  'Quadriceps', 'Ischios', 'Fessiers', 'Mollets', 'Abdos', 'Cardio',
]

export const EQUIPMENT = ['Barre', 'Haltères', 'Machine', 'Poulie', 'Poids du corps', 'Kettlebell', 'Autre']

export const INPUT_TYPES: { value: InputType; label: string }[] = [
  { value: 'weight_reps', label: 'Poids et répétitions' },
  { value: 'reps_only', label: 'Répétitions seules' },
  { value: 'bodyweight_weighted', label: 'Poids de corps lesté' },
  { value: 'duration', label: 'Durée' },
  { value: 'distance', label: 'Distance' },
]
