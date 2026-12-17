import { useState, type CSSProperties } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sheet } from '../../app/Sheet'
import { useUndoToast } from '../../app/Toast'
import { db } from '../../db/db'
import { useSetting } from '../../db/settings'
import { DEFAULT_REST_KEY, startRestFor, unlockAudio } from '../rest/restTimer'
import { clampRest, DEFAULT_REST_SECONDS, formatClock, STEP_SECONDS } from '../rest/restMath'
import type { Exercise, Workout, WorkoutExercise } from '../../db/types'
import type { OneRmFormula } from '../../lib/calc'
import { computeRecords, findRecords } from '../records/records'
import { loadSessions } from '../stats/sessions'
import {
  addSet, lastSets, moveExercise, removeExercise, removeSet, toggleSuperset, updateSet, updateWorkoutExercise,
} from './actions'
import { useUnit } from '../../lib/useUnit'
import { matchPrevious } from './match'
import { SetRow, inputCount } from './SetRow'

const columnLabels = (unit: string) => ({
  weight_reps: [unit, 'reps'], bodyweight_weighted: [`+${unit}`, 'reps'], reps_only: ['reps'], duration: ['sec'], distance: ['m'],
})

export function ExerciseCard({ we, exercise, workoutId, pastWorkout, target, isFirst, isLast, nextInSuperset }: {
  we: WorkoutExercise
  exercise: Exercise
  workoutId: string
  pastWorkout?: Workout // défini quand on modifie une séance terminée
  target?: string // objectif de la routine, ex. « 3 × 8–12 »
  isFirst: boolean
  isLast: boolean
  nextInSuperset: boolean // cet exercice est lié au suivant
}) {
  const sets = useLiveQuery(
    async () => (await db.sets.where('workoutExerciseId').equals(we.id).toArray()).sort((a, b) => a.position - b.position),
    [we.id],
  )
  const previous = useLiveQuery(() => lastSets(exercise.id, pastWorkout?.startedAt), [exercise.id, pastWorkout?.startedAt]) ?? []
  const unit = useUnit()
  const formula = useSetting<OneRmFormula>('oneRmFormula', 'epley')
  // Records de référence : tout ce qui précède cette séance. Recalculés à chaque fois, jamais stockés.
  const baseline = useLiveQuery(async () => {
    const sessions = await loadSessions(exercise.id)
    return computeRecords(
      sessions.filter((x) => x.workout.id !== workoutId && (!pastWorkout || x.workout.startedAt < pastWorkout.startedAt)).map((x) => x.sets),
      formula,
    )
  }, [exercise.id, workoutId, pastWorkout?.startedAt, formula])
  const showUndo = useUndoToast()
  const defaultRest = useSetting(DEFAULT_REST_KEY, DEFAULT_REST_SECONDS)
  const rest = we.restSeconds ?? defaultRest
  const [menu, setMenu] = useState(false)
  const [rpeOn, setRpeOn] = useState<boolean | null>(null) // null = automatique (visible si un RPE est saisi)
  const [noteOpen, setNoteOpen] = useState(we.notes !== '')

  if (!sets) return null
  const showRpe = rpeOn ?? sets.some((s) => s.rpe !== null)
  const found = baseline ? findRecords(baseline, sets, formula) : null
  const volumeRecord = found?.session.some((h) => h.kind === 'volume') ?? false
  let normalCount = 0

  return (
    <section className={`card${we.supersetGroup !== null ? ' superset' : ''}`}>
      <header className="card-head">
        <div>
          <h2>{exercise.name}</h2>
          {(we.supersetGroup !== null || target) && (
            <small className="muted">{[we.supersetGroup !== null ? 'Superset' : '', target ? `Objectif : ${target}` : ''].filter(Boolean).join(' · ')}</small>
          )}
          {volumeRecord && <small className="record-line">🏆 Record de volume</small>}
        </div>
        <button className="icon-btn" aria-label={`Options de ${exercise.name}`} onClick={() => setMenu(true)}>⋯</button>
      </header>

      <div className={`set-head${showRpe ? ' with-rpe' : ''}${pastWorkout ? ' no-check' : ''}`} style={{ '--n': inputCount(exercise.inputType, showRpe) } as CSSProperties}>
        <span>Série</span><span>Avant</span>
        {columnLabels(unit)[exercise.inputType].map((l) => <span key={l}>{l}</span>)}
        {showRpe && <span>RPE</span>}
        {!pastWorkout && <span />}<span />
      </div>

      {sets.map((s) => {
        if (s.type === 'normal') normalCount++
        return (
          <SetRow
            key={s.id}
            set={s}
            input={exercise.inputType}
            unit={unit}
            number={normalCount}
            previous={matchPrevious(previous, sets, s)}
            showRpe={showRpe}
            hideCheck={!!pastWorkout}
            records={found?.bySet.get(s.id)}
            onChange={(patch) => updateSet(s.id, patch)}
            onToggleDone={() => {
              const markDone = s.doneAt === null
              if (markDone) unlockAudio() // doit se faire dans le geste de l'utilisateur
              void updateSet(s.id, { doneAt: markDone ? new Date().toISOString() : null })
              if (markDone) void startRestFor(we.restSeconds) // valider une série lance le repos
            }}
            onRemove={async () => showUndo('Série supprimée', await removeSet(s.id))}
          />
        )
      })}

      <button className="add-set" onClick={() => addSet(we.id, previous, pastWorkout?.endedAt ?? null)}>＋ Ajouter une série</button>

      {noteOpen ? (
        <textarea
          className="note"
          placeholder="Note sur cet exercice…"
          defaultValue={we.notes}
          onChange={(e) => updateWorkoutExercise(we.id, { notes: e.target.value })}
        />
      ) : (
        <button className="link" onClick={() => setNoteOpen(true)}>Ajouter une note</button>
      )}

      {menu && (
        <Sheet title={exercise.name} onClose={() => setMenu(false)}>
          <div className="rest-setting">
            <span>Repos de cet exercice</span>
            <div className="stepper">
              <button aria-label="Moins 15 secondes" onClick={() => updateWorkoutExercise(we.id, { restSeconds: clampRest(rest - STEP_SECONDS) })}>−15</button>
              <b>{formatClock(rest)}</b>
              <button aria-label="Plus 15 secondes" onClick={() => updateWorkoutExercise(we.id, { restSeconds: clampRest(rest + STEP_SECONDS) })}>+15</button>
            </div>
            {we.restSeconds !== null && (
              <button className="link" onClick={() => updateWorkoutExercise(we.id, { restSeconds: null })}>
                Revenir à la durée par défaut ({formatClock(defaultRest)})
              </button>
            )}
          </div>
          <div className="menu">
            <button disabled={isFirst} onClick={() => { moveExercise(workoutId, we.id, -1); setMenu(false) }}>↑ Monter</button>
            <button disabled={isLast} onClick={() => { moveExercise(workoutId, we.id, 1); setMenu(false) }}>↓ Descendre</button>
            <button disabled={isLast} onClick={() => { toggleSuperset(workoutId, we.id); setMenu(false) }}>
              {nextInSuperset ? 'Délier du superset' : 'Superset avec l\'exercice suivant'}
            </button>
            <button onClick={() => { setRpeOn(!showRpe); setMenu(false) }}>{showRpe ? 'Masquer le RPE' : 'Afficher le RPE'}</button>
            <button className="danger" onClick={async () => { setMenu(false); showUndo('Exercice retiré', await removeExercise(we.id)) }}>
              Retirer de la séance
            </button>
          </div>
        </Sheet>
      )}
    </section>
  )
}
