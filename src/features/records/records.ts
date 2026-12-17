import type { WorkSet } from '../../db/types'
import { toDisplay, type Unit } from '../../lib/units'
import { estimate1RM, isCounted, totalVolume, type OneRmFormula } from '../../lib/calc'

// Records recalculés à partir des séries, jamais stockés : une modification ou une suppression
// d'une séance ne peut donc pas laisser un record fantôme. Échauffements et séries non validées
// ne comptent jamais (isCounted).

export type RecordKind = 'weight' | 'repsAtWeight' | 'oneRm' | 'volume'

export interface RecordHit {
  kind: RecordKind
  value: number
  previous: number | null
  weightKg?: number // pour « répétitions à ce poids »
}

export interface Records {
  maxWeight: number | null
  repsAtWeight: Map<number, number> // poids → répétitions max (0 kg pour les exercices au poids de corps)
  best1RM: number | null
  maxVolume: number | null // plus grand volume sur une séance
  hasData: boolean
}

const empty = (): Records => ({ maxWeight: null, repsAtWeight: new Map(), best1RM: null, maxVolume: null, hasData: false })
const clone = (r: Records): Records => ({ ...r, repsAtWeight: new Map(r.repsAtWeight) })
const gt = (value: number, than: number | null) => than === null || value > than + 1e-9

/** Intègre une série validée (hors échauffement) aux records. */
function absorb(r: Records, s: WorkSet, formula: OneRmFormula): void {
  r.hasData = true
  const reps = s.reps ?? 0
  const w = s.weightKg ?? 0
  if (reps < 1) return
  if (w > 0 && gt(w, r.maxWeight)) r.maxWeight = w
  if (reps > (r.repsAtWeight.get(w) ?? 0)) r.repsAtWeight.set(w, reps)
  const rm = w > 0 ? estimate1RM(w, reps, formula) : null
  if (rm !== null && gt(rm, r.best1RM)) r.best1RM = rm
}

/** Records d'un exercice sur un ensemble de séances (chaque séance = liste de séries). */
export function computeRecords(sessions: WorkSet[][], formula: OneRmFormula): Records {
  const r = empty()
  for (const sets of sessions) {
    for (const s of sets.filter(isCounted)) absorb(r, s, formula)
    const volume = totalVolume(sets)
    if (volume > 0 && gt(volume, r.maxVolume)) r.maxVolume = volume
  }
  return r
}

export interface FoundRecords {
  bySet: Map<string, RecordHit[]> // records battus par telle série (au moment où elle est faite)
  session: RecordHit[] // synthèse de la séance : meilleur de chaque type
}

/**
 * Records battus par les séries d'une séance par rapport à `baseline` (tout ce qui précède).
 * Sans historique antérieur, rien n'est un record : la première fois fixe seulement la référence.
 */
export function findRecords(baseline: Records, sets: WorkSet[], formula: OneRmFormula): FoundRecords {
  const bySet = new Map<string, RecordHit[]>()
  const session: RecordHit[] = []
  if (!baseline.hasData) return { bySet, session }

  const run = clone(baseline)
  const ordered = sets.filter(isCounted).sort((a, b) => a.position - b.position)
  const keep = (hit: RecordHit) => {
    // Un seul résultat par type (et par poids) dans la synthèse : le meilleur.
    const i = session.findIndex((h) => h.kind === hit.kind && h.weightKg === hit.weightKg)
    if (i === -1) session.push(hit)
    else if (hit.value > session[i].value) session[i] = hit
  }

  for (const s of ordered) {
    const hits: RecordHit[] = []
    const reps = s.reps ?? 0
    const w = s.weightKg ?? 0
    if (reps >= 1) {
      if (w > 0 && gt(w, run.maxWeight)) hits.push({ kind: 'weight', value: w, previous: baseline.maxWeight })
      const sameWeightBefore = run.repsAtWeight.get(w)
      if (sameWeightBefore !== undefined && reps > sameWeightBefore) {
        hits.push({ kind: 'repsAtWeight', value: reps, previous: baseline.repsAtWeight.get(w) ?? null, weightKg: w })
      }
      const rm = w > 0 ? estimate1RM(w, reps, formula) : null
      if (rm !== null && gt(rm, run.best1RM)) hits.push({ kind: 'oneRm', value: rm, previous: baseline.best1RM })
    }
    absorb(run, s, formula)
    if (hits.length) bySet.set(s.id, hits)
    hits.forEach(keep)
  }

  const volume = totalVolume(sets)
  if (volume > 0 && baseline.maxVolume !== null && gt(volume, baseline.maxVolume)) {
    session.push({ kind: 'volume', value: volume, previous: baseline.maxVolume })
  }
  return { bySet, session }
}

const nf = (n: number, d = 1) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: d }).format(n)

/** Texte lisible d'un record, dans l'unité d'affichage (les valeurs sont en kg). */
export function describeRecord(hit: RecordHit, unit: Unit = 'kg'): string {
  const w = (kg: number, d = 1) => `${nf(toDisplay(kg, unit), d)} ${unit}`
  const before = hit.previous === null ? '' : ` (avant : ${hit.kind === 'repsAtWeight' ? hit.previous : nf(toDisplay(hit.previous, unit), hit.kind === 'volume' ? 0 : 1)})`
  switch (hit.kind) {
    case 'weight': return `Poids max : ${w(hit.value)}${before}`
    case 'repsAtWeight': return `${hit.weightKg ? w(hit.weightKg) : 'Poids de corps'} : ${hit.value} répétitions${before}`
    case 'oneRm': return `1RM estimé : ${w(hit.value)}${before}`
    case 'volume': return `Volume de séance : ${w(hit.value, 0)}${before}`
  }
}
