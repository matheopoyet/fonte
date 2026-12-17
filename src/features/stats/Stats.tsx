import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BarChart } from '../../app/BarChart'
import { db } from '../../db/db'
import { totalVolume } from '../../lib/calc'
import { fmtWeight, toDisplay } from '../../lib/units'
import { useUnit } from '../../lib/useUnit'
import { useWeekStart } from '../../lib/useWeekStart'
import { BodyWeight } from './BodyWeight'
import { PERIODS, periodStart, volumeByMuscle, type Period } from './overview'
import { sessionsPerWeek, weekStreak } from './weeks'

async function loadAll() {
  const [workouts, wes, sets, exercises] = await Promise.all([
    db.workouts.filter((w) => w.endedAt !== null).toArray(), db.workoutExercises.toArray(), db.sets.toArray(), db.exercises.toArray(),
  ])
  return { workouts, wes, sets, exercises }
}

export function Stats() {
  const data = useLiveQuery(loadAll, [])
  const unit = useUnit()
  const weekStart = useWeekStart()
  const [period, setPeriod] = useState<Period>('3m')

  const stats = useMemo(() => {
    if (!data) return null
    const now = new Date()
    const from = periodStart(period, now)
    const inPeriod = data.workouts.filter((w) => !from || new Date(w.startedAt) >= from)
    const ids = new Set(inPeriod.map((w) => w.id))
    const wes = data.wes.filter((e) => ids.has(e.workoutId))
    const setsOf = (weId: string) => data.sets.filter((s) => s.workoutExerciseId === weId)
    const muscleOf = new Map(data.exercises.map((e) => [e.id, e.primaryMuscle]))

    const dates = inPeriod.map((w) => new Date(w.startedAt))
    const firstDate = dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : now
    return {
      count: inPeriod.length,
      volume: totalVolume(wes.flatMap((e) => setsOf(e.id))),
      weeks: sessionsPerWeek(dates, from ?? firstDate, now, weekStart),
      muscles: volumeByMuscle(wes.map((e) => ({ muscle: muscleOf.get(e.exerciseId) ?? 'Autre', sets: setsOf(e.id) }))),
      // La série se calcule sur tout l'historique : elle ne dépend pas de la période affichée.
      streak: weekStreak(data.workouts.map((w) => new Date(w.startedAt)), now, weekStart),
    }
  }, [data, period, weekStart])

  if (!stats) return null
  const maxMuscle = Math.max(1, ...stats.muscles.map((m) => m.volume))
  const weekLabel = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

  return (
    <>
      <div className="chips scroll" role="group" aria-label="Période">
        {PERIODS.map((p) => (
          <button key={p.value} className="chip" aria-pressed={period === p.value} onClick={() => setPeriod(p.value)}>{p.label}</button>
        ))}
      </div>

      <div className="tiles three">
        <div className="tile"><small>Séances</small><b>{stats.count}</b></div>
        <div className="tile"><small>Volume</small><b>{fmtWeight(stats.volume, unit, 0)}</b></div>
        <div className="tile"><small>Semaines d'affilée</small><b>{stats.streak} sem.</b></div>
      </div>

      <h2>Séances par semaine</h2>
      {stats.count === 0 ? (
        <p className="empty">Aucune séance sur cette période.</p>
      ) : (
        <div className="chart">
          <BarChart label="Séances par semaine" bars={stats.weeks.map((w) => ({ label: `sem. du ${weekLabel(w.start)}`, value: w.count }))} />
        </div>
      )}

      <h2>Volume par groupe musculaire</h2>
      {stats.muscles.length === 0 ? (
        <p className="empty">Pas de volume à afficher sur cette période.</p>
      ) : (
        <ul className="list muscle-list">
          {stats.muscles.map((m) => (
            <li key={m.muscle}>
              <div className="muscle-row">
                <span>{m.muscle}</span>
                <b>{new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(toDisplay(m.volume, unit))} {unit}</b>
              </div>
              <div className="muscle-bar"><div style={{ width: `${(m.volume / maxMuscle) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}

      <h2>Poids de corps</h2>
      <BodyWeight period={period} />
    </>
  )
}
