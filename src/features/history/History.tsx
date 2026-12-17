import { useLiveQuery } from 'dexie-react-hooks'
import type { Go } from '../../app/useRoute'
import { formatDuration } from '../../lib/calc'
import { fmtDay, fmtMonth } from '../../lib/dates'
import { fmtWeight } from '../../lib/units'
import { useUnit } from '../../lib/useUnit'
import { loadHistory, type HistoryRow } from './queries'
import { WorkoutDetail } from './WorkoutDetail'

export function History({ id, go }: { id?: string; go: Go }) {
  if (id) return <WorkoutDetail id={id} go={go} />
  return <HistoryList go={go} />
}

function HistoryList({ go }: { go: Go }) {
  const unit = useUnit()
  const rows = useLiveQuery(loadHistory, [])
  if (!rows) return null
  if (rows.length === 0) return <p className="empty">Vos séances terminées apparaîtront ici.</p>

  // Regroupe par mois (liste déjà triée du plus récent au plus ancien).
  const groups: { month: string; rows: HistoryRow[] }[] = []
  for (const r of rows) {
    const month = fmtMonth(r.workout.startedAt)
    if (groups.at(-1)?.month === month) groups.at(-1)!.rows.push(r)
    else groups.push({ month, rows: [r] })
  }

  return (
    <>
      {groups.map((g) => (
        <section key={g.month}>
          <h2>{g.month}</h2>
          <ul className="list ex-list">
            {g.rows.map(({ workout, exerciseNames, sets, volume }) => (
              <li key={workout.id}>
                <button className="row hist-row" onClick={() => go('historique', workout.id)}>
                  <span className="row-main">
                    <b>{workout.name || 'Séance'}</b>
                    <small>
                      {fmtDay(workout.startedAt)} · {formatDuration(Date.parse(workout.endedAt!) - Date.parse(workout.startedAt))} · {sets} série{sets > 1 ? 's' : ''} · {fmtWeight(volume, unit, 0)}
                    </small>
                    <small className="names">{exerciseNames.join(', ')}</small>
                  </span>
                  <span aria-hidden className="chev">›</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
