import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { LineChart } from '../../app/LineChart'
import type { Go } from '../../app/useRoute'
import { db } from '../../db/db'
import { useSetting } from '../../db/settings'
import type { OneRmFormula } from '../../lib/calc'
import { fmtDay } from '../../lib/dates'
import { round2, toDisplay } from '../../lib/units'
import { useUnit } from '../../lib/useUnit'
import { formatSet } from '../../lib/format'
import { metricsFor, series } from '../stats/exerciseStats'
import { loadSessions } from '../stats/sessions'
import { computeRecords } from '../records/records'
import { ExerciseForm } from './ExerciseForm'
import { INPUT_TYPES } from './labels'

export function ExerciseDetail({ id, go }: { id: string; go: Go }) {
  const exercise = useLiveQuery(async () => (await db.exercises.get(id)) ?? null, [id])
  const all = useLiveQuery(() => db.exercises.toArray(), [])
  const sessions = useLiveQuery(() => loadSessions(id), [id])
  const formula = useSetting<OneRmFormula>('oneRmFormula', 'epley')
  const unit = useUnit()
  const [metricKey, setMetricKey] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)

  const metrics = useMemo(() => (exercise ? metricsFor(exercise.inputType) : []), [exercise])
  const metric = metrics.find((m) => m.key === metricKey) ?? metrics[0]
  const points = useMemo(
    () => (sessions && metric ? series(sessions.map((s) => ({ startedAt: s.workout.startedAt, sets: s.sets })), metric, formula) : []),
    [sessions, metric, formula],
  )

  const records = useMemo(() => (sessions ? computeRecords(sessions.map((x) => x.sets), formula) : null), [sessions, formula])

  if (exercise === undefined || !sessions || !all) return null
  if (exercise === null) {
    return (
      <>
        <button className="link back" onClick={() => go('exercices')}>‹ Exercices</button>
        <p className="empty">Exercice introuvable.</p>
      </>
    )
  }

  // Les grandeurs en kg sont converties à l'affichage ; les autres (répétitions, secondes, mètres) restent telles quelles.
  const shownUnit = (m: { unit: string }) => (m.unit === 'kg' ? unit : m.unit)
  const shown = (v: number, m: { unit: string }) => (m.unit === 'kg' ? toDisplay(v, unit) : v)
  const fmt = (v: number, m: { decimals: number; unit: string }) =>
    `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: m.decimals }).format(shown(v, m))}${m.unit ? ' ' + shownUnit(m) : ''}`
  const inputLabel = INPUT_TYPES.find((t) => t.value === exercise.inputType)?.label
  const newestFirst = [...sessions].reverse()

  return (
    <>
      <button className="link back" onClick={() => go('exercices')}>‹ Exercices</button>
      <h2 className="detail-title">{exercise.name}</h2>
      <p className="hint">
        {[exercise.primaryMuscle, ...exercise.secondaryMuscles].join(', ')} · {exercise.equipment} · {inputLabel}
        {exercise.archived && ' · archivé'}
      </p>

      {sessions.length === 0 ? (
        <p className="empty">Aucune séance terminée avec cet exercice pour l'instant.</p>
      ) : (
        <>
          <h2>Meilleurs chiffres</h2>
          <div className="tiles">
            {metrics.map((m) => {
              const best = series(sessions.map((s) => ({ startedAt: s.workout.startedAt, sets: s.sets })), m, formula)
              const top = best.length ? Math.max(...best.map((p) => p.value)) : null
              return (
                <div className="tile" key={m.key}>
                  <small>{m.label}</small>
                  <b>{top === null ? '—' : fmt(top, m)}</b>
                </div>
              )
            })}
          </div>

          {records && (
            <>
              <h2>Records</h2>
              <ul className="list">
                {records.maxWeight !== null && <li><span>Poids maximal</span><b>{fmt(records.maxWeight, { decimals: 1, unit: 'kg' })}</b></li>}
                {records.best1RM !== null && <li><span>1RM estimé ({formula === 'epley' ? 'Epley' : 'Brzycki'})</span><b>{fmt(records.best1RM, { decimals: 1, unit: 'kg' })}</b></li>}
                {records.maxVolume !== null && <li><span>Volume sur une séance</span><b>{fmt(records.maxVolume, { decimals: 0, unit: 'kg' })}</b></li>}
                {[...records.repsAtWeight.entries()].sort((a, b) => b[0] - a[0]).slice(0, 6).map(([w, r]) => (
                  <li key={w}><span>Répétitions max à {w > 0 ? `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(round2(toDisplay(w, unit)))} ${unit}` : 'poids de corps'}</span><b>{r}</b></li>
                ))}
              </ul>
              {records.repsAtWeight.size > 6 && <p className="hint">Les six charges les plus lourdes sont affichées.</p>}
            </>
          )}

          <h2>Progression</h2>
          <div className="chips scroll" role="group" aria-label="Grandeur affichée">
            {metrics.map((m) => (
              <button key={m.key} className="chip" aria-pressed={m.key === metric.key} onClick={() => setMetricKey(m.key)}>{m.label}</button>
            ))}
          </div>
          <LineChart points={points.map((p) => ({ at: p.at, value: shown(p.value, metric) }))} unit={shownUnit(metric)} label={metric.label} />

          <h2>Historique ({sessions.length})</h2>
          <ul className="list ex-list">
            {newestFirst.map((s) => (
              <li key={s.workout.id}>
                <button className="row hist-row" onClick={() => go('historique', s.workout.id)}>
                  <span className="row-main">
                    <b>{fmtDay(s.workout.startedAt)}</b>
                    <small className="sets-line">
                      {s.sets.map((x) => (x.type === 'warmup' ? `(${formatSet(x, exercise.inputType, unit)})` : formatSet(x, exercise.inputType, unit))).join(' · ')}
                    </small>
                  </span>
                  <span aria-hidden className="chev">›</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="hint">Les séries entre parenthèses sont des échauffements : elles ne comptent pas dans les chiffres.</p>
        </>
      )}

      <button className="big-btn secondary" onClick={() => setEditing(true)}>Modifier l'exercice</button>
      {editing && <ExerciseForm exercise={exercise} all={all} onClose={() => setEditing(false)} />}
    </>
  )
}
