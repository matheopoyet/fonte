import type { WorkSet } from '../db/types'

/**
 * Une série compte dans les calculs si elle est validée et n'est pas un échauffement
 * (règle du cahier des charges : l'échauffement est exclu du volume, des records et du 1RM).
 */
export const isCounted = (s: Pick<WorkSet, 'type' | 'doneAt'>) => s.type !== 'warmup' && s.doneAt !== null

/** Volume d'une série : poids × répétitions (0 si l'un des deux manque, ex. tractions au poids de corps). */
export const setVolume = (s: WorkSet) => (isCounted(s) ? (s.weightKg ?? 0) * (s.reps ?? 0) : 0)

/** Volume d'un exercice ou d'une séance : somme des volumes de séries. */
export const totalVolume = (sets: WorkSet[]) => sets.reduce((sum, s) => sum + setVolume(s), 0)

/** 1:05:09 ou 05:09 */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

export type OneRmFormula = 'epley' | 'brzycki'

/**
 * 1RM estimé.
 * Epley : p × (1 + r / 30), correcte jusqu'à une dizaine de répétitions.
 * Brzycki : p × 36 / (37 − r), indéfinie à 37 répétitions et au-delà.
 * À 1 répétition, le résultat est le poids lui-même.
 */
export function estimate1RM(weightKg: number, reps: number, formula: OneRmFormula = 'epley'): number | null {
  if (weightKg <= 0 || reps < 1) return null
  if (reps === 1) return weightKg // une série à 1 répétition EST le maximum : les formules l'estimeraient au-dessus (Epley : +3 %)
  if (formula === 'brzycki') return reps >= 37 ? null : (weightKg * 36) / (37 - reps)
  return weightKg * (1 + reps / 30)
}
