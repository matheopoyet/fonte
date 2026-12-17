import type { CSSProperties } from 'react'
import type { InputType, SetType, WorkSet } from '../../db/types'
import { formatSet } from '../../lib/format'
import { round2, toDisplay, toKg, type Unit } from '../../lib/units'
import { describeRecord, type RecordHit } from '../records/records'
import { NumberInput } from './NumberInput'

const CYCLE: SetType[] = ['normal', 'warmup', 'drop', 'failure']
const TYPE_LABEL: Record<SetType, string> = { normal: 'Normale', warmup: 'Échauffement', drop: 'Drop set', failure: 'Échec' }
const TYPE_BADGE: Record<SetType, string> = { normal: '', warmup: 'É', drop: 'D', failure: 'X' }

/** Nombre de champs de saisie d'une ligne (colonnes de la grille). */
export const inputCount = (input: InputType, rpe: boolean) =>
  (input === 'weight_reps' || input === 'bodyweight_weighted' ? 2 : 1) + (rpe ? 1 : 0)

/** Une série est validable quand ses champs obligatoires sont remplis. */
export function isComplete(s: WorkSet, input: InputType): boolean {
  switch (input) {
    case 'weight_reps': return s.weightKg !== null && s.reps !== null
    case 'bodyweight_weighted': return s.reps !== null
    case 'reps_only': return s.reps !== null
    case 'duration': return s.durationS !== null
    case 'distance': return s.distanceM !== null
  }
}

export function SetRow({ set, input, unit, number, previous, showRpe, hideCheck = false, records, onChange, onToggleDone, onRemove }: {
  set: WorkSet
  input: InputType
  unit: Unit
  number: number // numéro d'affichage parmi les séries normales
  previous?: WorkSet // série correspondante de la dernière séance
  showRpe: boolean
  records?: RecordHit[] // records battus par cette série
  hideCheck?: boolean // séance passée : toutes les séries sont faites, pas de validation
  onChange: (patch: Partial<WorkSet>) => void
  onToggleDone: () => void
  onRemove: () => void
}) {
  const done = set.doneAt !== null && !hideCheck
  const canValidate = done || isComplete(set, input)
  const nextType = CYCLE[(CYCLE.indexOf(set.type) + 1) % CYCLE.length]

  return (
    <div className={`set-row${done ? ' done' : ''}${showRpe ? ' with-rpe' : ''}${hideCheck ? ' no-check' : ''}${records ? ' pr' : ''}`}
      title={records?.map((h) => describeRecord(h, unit)).join('\n')} style={{ '--n': inputCount(input, showRpe) } as CSSProperties}>
      <button
        className={`type-btn t-${set.type}`}
        aria-label={`${TYPE_BADGE[set.type] || number} : série ${TYPE_LABEL[set.type].toLowerCase()}, toucher pour passer à ${TYPE_LABEL[nextType].toLowerCase()}`}
        onClick={() => onChange({ type: nextType })}
      >
        {TYPE_BADGE[set.type] || number}
      </button>

      <span className="prev" title="Dernière séance">{previous ? formatSet(previous, input, unit) : '—'}</span>

      {(input === 'weight_reps' || input === 'bodyweight_weighted') && (
        <NumberInput decimal label={`Poids en ${unit}`} value={set.weightKg === null ? null : round2(toDisplay(set.weightKg, unit))}
          onChange={(n) => onChange({ weightKg: n === null ? null : toKg(n, unit) })} />
      )}
      {(input === 'weight_reps' || input === 'bodyweight_weighted' || input === 'reps_only') && (
        <NumberInput label="Répétitions" value={set.reps} onChange={(n) => onChange({ reps: n })} />
      )}
      {input === 'duration' && <NumberInput label="Durée en secondes" value={set.durationS} onChange={(n) => onChange({ durationS: n })} />}
      {input === 'distance' && <NumberInput decimal label="Distance en mètres" value={set.distanceM} onChange={(n) => onChange({ distanceM: n })} />}
      {showRpe && <NumberInput decimal label="RPE" placeholder="RPE" value={set.rpe} onChange={(n) => onChange({ rpe: n })} />}

      {!hideCheck && <button
        className="check-btn"
        aria-label={done ? 'Série validée, toucher pour annuler' : 'Valider la série'}
        aria-pressed={done}
        disabled={!canValidate}
        onClick={onToggleDone}
      >
        ✓
      </button>}
      <button className="x-btn" aria-label="Supprimer la série" onClick={onRemove}>✕</button>
    </div>
  )
}
