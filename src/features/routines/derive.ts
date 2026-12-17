import type { WorkSet } from '../../db/types'

export interface Target { targetSets: number; repMin: number; repMax: number }

/**
 * Objectif d'une routine déduit d'un exercice réellement fait : nombre de séries de travail
 * (hors échauffement) et fourchette de répétitions observée. Valeurs par défaut s'il n'y a rien à observer.
 */
export function targetFromSets(sets: WorkSet[]): Target {
  const work = sets.filter((s) => s.type !== 'warmup' && s.doneAt !== null)
  const reps = work.map((s) => s.reps).filter((r): r is number => r !== null && r >= 1)
  return {
    targetSets: Math.max(1, work.length),
    repMin: reps.length ? Math.min(...reps) : 8,
    repMax: reps.length ? Math.max(...reps) : 12,
  }
}

/** « 3 × 8–12 » ou « 3 × 10 » quand la fourchette est réduite à un point. */
export const formatTarget = (t: Target) => `${t.targetSets} × ${t.repMin === t.repMax ? t.repMin : `${t.repMin}–${t.repMax}`}`
