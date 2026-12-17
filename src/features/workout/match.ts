import type { WorkSet } from '../../db/types'

const isWarmup = (s: Pick<WorkSet, 'type'>) => s.type === 'warmup'

/**
 * Série de la dernière séance qui correspond à `set` : les échauffements se comparent aux échauffements,
 * les séries de travail aux séries de travail, dans l'ordre. `current` est la liste ordonnée de la séance en cours.
 */
export function matchPrevious(previous: WorkSet[], current: WorkSet[], set: WorkSet): WorkSet | undefined {
  const sameKind = (s: WorkSet) => isWarmup(s) === isWarmup(set)
  const rank = current.slice(0, current.findIndex((s) => s.id === set.id)).filter(sameKind).length
  return previous.filter(sameKind)[rank]
}

/** Série de la dernière séance qui correspondrait à la prochaine série de travail ajoutée. */
export function matchNextWorkSet(previous: WorkSet[], current: WorkSet[]): WorkSet | undefined {
  return previous.filter((s) => !isWarmup(s))[current.filter((s) => !isWarmup(s)).length]
}
