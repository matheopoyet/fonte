import type { InputType, WorkSet } from '../../db/types'
import { estimate1RM, isCounted, totalVolume, type OneRmFormula } from '../../lib/calc'

/** Une grandeur suivie pour un exercice, calculée séance par séance. */
export interface Metric {
  key: string
  label: string
  unit: string
  decimals: number
  /** Valeur pour les séries d'une séance (échauffements et séries non validées ignorés) ; null si rien à mesurer. */
  of: (sets: WorkSet[], formula: OneRmFormula) => number | null
}

const max = (xs: number[]) => (xs.length ? Math.max(...xs) : null)
const sum = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) : null)
const nums = (xs: (number | null)[]) => xs.filter((x): x is number => x !== null)

const counted = (sets: WorkSet[]) => sets.filter(isCounted)

const bestWeight: Metric = {
  key: 'weight', label: 'Poids max', unit: 'kg', decimals: 1,
  of: (sets) => max(nums(counted(sets).filter((s) => (s.reps ?? 0) >= 1).map((s) => s.weightKg))),
}
const oneRm: Metric = {
  key: '1rm', label: '1RM estimé', unit: 'kg', decimals: 1,
  of: (sets, f) =>
    max(nums(counted(sets).map((s) => (s.weightKg !== null && s.reps !== null ? estimate1RM(s.weightKg, s.reps, f) : null)))),
}
const volume: Metric = {
  key: 'volume', label: 'Volume', unit: 'kg', decimals: 0,
  of: (sets) => (counted(sets).some((s) => s.weightKg !== null && s.reps !== null) ? totalVolume(sets) : null),
}
const maxReps: Metric = { key: 'maxReps', label: 'Répétitions max', unit: '', decimals: 0, of: (sets) => max(nums(counted(sets).map((s) => s.reps))) }
const totalReps: Metric = { key: 'totalReps', label: 'Total répétitions', unit: '', decimals: 0, of: (sets) => sum(nums(counted(sets).map((s) => s.reps))) }
const maxDuration: Metric = { key: 'maxDuration', label: 'Durée max', unit: 's', decimals: 0, of: (sets) => max(nums(counted(sets).map((s) => s.durationS))) }
const totalDuration: Metric = { key: 'totalDuration', label: 'Durée totale', unit: 's', decimals: 0, of: (sets) => sum(nums(counted(sets).map((s) => s.durationS))) }
const maxDistance: Metric = { key: 'maxDistance', label: 'Distance max', unit: 'm', decimals: 0, of: (sets) => max(nums(counted(sets).map((s) => s.distanceM))) }
const totalDistance: Metric = { key: 'totalDistance', label: 'Distance totale', unit: 'm', decimals: 0, of: (sets) => sum(nums(counted(sets).map((s) => s.distanceM))) }

/** Les grandeurs qui ont du sens selon le type de saisie de l'exercice. */
export function metricsFor(input: InputType): Metric[] {
  switch (input) {
    case 'weight_reps': return [bestWeight, oneRm, volume]
    case 'bodyweight_weighted': return [bestWeight, oneRm, volume, maxReps]
    case 'reps_only': return [maxReps, totalReps]
    case 'duration': return [maxDuration, totalDuration]
    case 'distance': return [maxDistance, totalDistance]
  }
}

export interface SessionPoint { at: number; value: number }

/** Points (date en secondes, valeur) d'une grandeur, un par séance où elle existe. Entrée triée du plus ancien au plus récent. */
export function series(
  sessions: { startedAt: string; sets: WorkSet[] }[], metric: Metric, formula: OneRmFormula,
): SessionPoint[] {
  const points: SessionPoint[] = []
  for (const s of sessions) {
    const value = metric.of(s.sets, formula)
    if (value !== null) points.push({ at: Date.parse(s.startedAt) / 1000, value })
  }
  return points
}
