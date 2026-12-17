import type { WorkSet } from '../../db/types'
import { totalVolume } from '../../lib/calc'

export type Period = '4w' | '3m' | '1y' | 'all'
export const PERIODS: { value: Period; label: string }[] = [
  { value: '4w', label: '4 semaines' },
  { value: '3m', label: '3 mois' },
  { value: '1y', label: '1 an' },
  { value: 'all', label: 'Tout' },
]

/** Début de la période (null = depuis toujours). */
export function periodStart(period: Period, now: Date): Date | null {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  switch (period) {
    case '4w': d.setDate(d.getDate() - 28); return d
    case '3m': d.setMonth(d.getMonth() - 3); return d
    case '1y': d.setFullYear(d.getFullYear() - 1); return d
    case 'all': return null
  }
}

/** Volume par groupe musculaire principal, du plus gros au plus petit (échauffements exclus, via totalVolume). */
export function volumeByMuscle(items: { muscle: string; sets: WorkSet[] }[]): { muscle: string; volume: number }[] {
  const totals = new Map<string, number>()
  for (const { muscle, sets } of items) {
    const v = totalVolume(sets)
    if (v > 0) totals.set(muscle, (totals.get(muscle) ?? 0) + v)
  }
  return [...totals.entries()].map(([muscle, volume]) => ({ muscle, volume })).sort((a, b) => b.volume - a.volume)
}

/**
 * Courbe de tendance : moyenne mobile exponentielle. Chaque point = `alpha` × mesure + (1 − alpha) × tendance précédente.
 * Lisse les variations d'un jour à l'autre (eau, repas) pour montrer la direction réelle.
 */
export function smoothTrend(values: number[], alpha = 0.25): number[] {
  const out: number[] = []
  for (const v of values) out.push(out.length === 0 ? v : alpha * v + (1 - alpha) * out[out.length - 1])
  return out
}
