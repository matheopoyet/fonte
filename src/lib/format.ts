import type { InputType, WorkSet } from '../db/types'
import { round2, toDisplay, type Unit } from './units'

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })
export const formatNumber = (n: number) => nf.format(n)

/** « 80 × 8 », « × 12 », « 60 s », « 500 m » : résumé d'une série, pour l'afficher en gris. */
export function formatSet(s: WorkSet, input: InputType, unit: Unit = 'kg'): string {
  const w = (kg: number | null) => formatNumber(round2(toDisplay(kg ?? 0, unit)))
  switch (input) {
    case 'weight_reps': return `${w(s.weightKg)} × ${s.reps ?? 0}`
    case 'bodyweight_weighted': return `${s.weightKg ? '+' + w(s.weightKg) : 'PC'} × ${s.reps ?? 0}`
    case 'reps_only': return `× ${s.reps ?? 0}`
    case 'duration': return `${s.durationS ?? 0} s`
    case 'distance': return `${formatNumber(s.distanceM ?? 0)} m`
  }
}

/** Texte saisi → nombre, avec virgule ou point ; vide ou invalide → null. */
export function parseNum(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? n : null
}
