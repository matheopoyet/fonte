import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sheet } from '../../app/Sheet'
import { db } from '../../db/db'
import type { Workout as WorkoutRow } from '../../db/types'
import { formatDuration } from '../../lib/calc'
import type { Go } from '../../app/useRoute'
import { useSetting } from '../../db/settings'
import { fmtWeight } from '../../lib/units'
import { useUnit } from '../../lib/useUnit'
import type { OneRmFormula } from '../../lib/calc'
import { describeRecord } from '../records/records'
import { workoutRecords, type ExerciseRecords } from '../records/workoutRecords'
import { routineFromWorkout } from '../routines/actions'
import { heartMonitor } from '../heart/heart'
import { loadHeart } from '../heart/heartDb'
import { summarizeHeart, type HeartSummary } from '../heart/heartMath'
import { HeartPanel } from '../heart/HeartPanel'
import { abandonWorkout, finishWorkout, updateWorkout, type WorkoutSummary } from './actions'
import { useActiveWorkout, useElapsed } from './useActiveWorkout'
import { WorkoutBody } from './WorkoutBody'

export function Workout({ go }: { go: Go }) {
  const onExit = () => go('accueil')
  const workout = useActiveWorkout()
  const formula = useSetting<OneRmFormula>('oneRmFormula', 'epley')
  const [summary, setSummary] = useState<RecapData | null>(null)

  if (summary) return <Recap summary={summary} go={go} onClose={() => { setSummary(null); onExit() }} />
  if (workout === undefined) return null
  if (workout === null) return <NoWorkout onExit={onExit} />
  return <ActiveWorkout workout={workout} onExit={onExit}
    onFinished={async (s) => setSummary({
      ...s,
      records: await workoutRecords(s.workoutId, formula),
      heart: summarizeHeart((await loadHeart(s.workoutId))?.samples ?? []),
    })} />
}

type RecapData = WorkoutSummary & { records: ExerciseRecords[]; heart: HeartSummary | null }

function NoWorkout({ onExit }: { onExit: () => void }) {
  return (
    <>
      <p className="empty">Aucune séance en cours.</p>
      <button className="big-btn" onClick={onExit}>Retour à l'accueil</button>
    </>
  )
}

function ActiveWorkout({ workout, onFinished, onExit }: {
  workout: WorkoutRow
  onFinished: (s: WorkoutSummary) => Promise<void>
  onExit: () => void
}) {
  const elapsed = useElapsed(workout.startedAt)
  // Nombre de séries validées / en attente, pour le message de fin.
  const counts = useLiveQuery(async () => {
    const ids = (await db.workoutExercises.where('workoutId').equals(workout.id).toArray()).map((e) => e.id)
    const sets = await db.sets.where('workoutExerciseId').anyOf(ids).toArray()
    return { done: sets.filter((s) => s.doneAt).length, pending: sets.filter((s) => !s.doneAt).length }
  }, [workout.id])
  const [confirm, setConfirm] = useState<'finish' | 'abandon' | null>(null)

  return (
    <>
      <div className="wk-head">
        <input
          className="wk-name"
          aria-label="Nom de la séance"
          value={workout.name}
          onChange={(e) => updateWorkout(workout.id, { name: e.target.value })}
        />
        <span className="chrono" aria-label="Durée de la séance">{formatDuration(elapsed)}</span>
        <button className="finish-btn" onClick={() => setConfirm('finish')}>Terminer</button>
      </div>

      <HeartPanel workout={workout} />

      <WorkoutBody workout={workout} />

      <button className="big-btn secondary danger" onClick={() => setConfirm('abandon')}>Abandonner la séance</button>

      {confirm === 'finish' && counts && (
        <Sheet title="Terminer la séance ?" onClose={() => setConfirm(null)}>
          {counts.done === 0 ? (
            <p>Aucune série n'est validée : il n'y a rien à enregistrer. Validez une série avec ✓, ou abandonnez la séance.</p>
          ) : (
            <p>
              {counts.done} série{counts.done > 1 ? 's' : ''} validée{counts.done > 1 ? 's' : ''}.
              {counts.pending > 0 && ` ${counts.pending} série${counts.pending > 1 ? 's' : ''} non validée${counts.pending > 1 ? 's' : ''} ser${counts.pending > 1 ? 'ont' : 'a'} retirée${counts.pending > 1 ? 's' : ''}.`}
            </p>
          )}
          <button className="big-btn" disabled={counts.done === 0}
            onClick={async () => { await heartMonitor.stop(); await onFinished(await finishWorkout(workout.id)) }}>
            Terminer et enregistrer
          </button>
          <button className="big-btn secondary" onClick={() => setConfirm(null)}>Continuer la séance</button>
        </Sheet>
      )}

      {confirm === 'abandon' && (
        <Sheet title="Abandonner la séance ?" onClose={() => setConfirm(null)}>
          <p>Tout ce qui a été saisi dans cette séance sera supprimé. Cette action est définitive.</p>
          <button className="big-btn danger-fill" onClick={async () => { await heartMonitor.stop(); await abandonWorkout(workout.id); onExit() }}>
            Supprimer la séance
          </button>
          <button className="big-btn secondary" onClick={() => setConfirm(null)}>Continuer la séance</button>
        </Sheet>
      )}
    </>
  )
}

function Recap({ summary, go, onClose }: { summary: RecapData; go: Go; onClose: () => void }) {
  const unit = useUnit()
  const total = summary.records.reduce((n, r) => n + r.hits.length, 0)
  return (
    <>
      <h2>Séance terminée 💪</h2>
      <ul className="list">
        <li><span>Durée</span><b>{formatDuration(summary.durationMs)}</b></li>
        <li><span>Volume total</span><b>{fmtWeight(summary.volume, unit, 0)}</b></li>
        <li><span>Séries</span><b>{summary.sets}</b></li>
        <li><span>Exercices</span><b>{summary.exercises}</b></li>
        <li><span>Records battus</span><b>{total}</b></li>
        {summary.heart && <li><span>Fréquence cardiaque moyenne</span><b>{summary.heart.avg} bpm</b></li>}
        {summary.heart && <li><span>Fréquence cardiaque maximale</span><b>{summary.heart.max} bpm</b></li>}
      </ul>

      {summary.records.map((r) => (
        <section className="card" key={r.exerciseName}>
          <h3>🏆 {r.exerciseName}</h3>
          <ul className="record-list">{r.hits.map((h) => <li key={h.kind + (h.weightKg ?? '')}>{describeRecord(h, unit)}</li>)}</ul>
        </section>
      ))}

      <button className="big-btn" onClick={onClose}>Fermer</button>
      <button className="big-btn secondary" onClick={async () => go('routine', await routineFromWorkout(summary.workoutId))}>
        Enregistrer comme routine
      </button>
    </>
  )
}
