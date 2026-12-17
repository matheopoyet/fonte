import { useLiveQuery } from 'dexie-react-hooks'
import type { Go } from '../../app/useRoute'
import { formatDuration } from '../../lib/calc'
import { fmtDay } from '../../lib/dates'
import { fmtWeight } from '../../lib/units'
import { useUnit } from '../../lib/useUnit'
import { BackupReminder } from '../backup/BackupReminder'
import { Routines } from '../routines/Routines'
import { loadLastWorkout } from '../history/queries'
import { startWorkout } from '../workout/actions'
import { useActiveWorkout } from '../workout/useActiveWorkout'

export function Home({ go }: { go: Go }) {
  const active = useActiveWorkout()
  const unit = useUnit()
  const last = useLiveQuery(loadLastWorkout, [])

  async function start() {
    await startWorkout()
    go('seance')
  }

  return (
    <>
      <BackupReminder go={go} />
      <button className="big-btn" disabled={active === undefined} onClick={active ? () => go('seance') : start}>
        {active ? 'Reprendre la séance' : 'Démarrer une séance'}
      </button>
      <h2>Routines</h2>
      <Routines go={go} hasActive={!!active} />
      <h2>Dernière séance</h2>
      {last ? (
        <ul className="list ex-list">
          <li>
            <button className="row hist-row" onClick={() => go('historique', last.workout.id)}>
              <span className="row-main">
                <b>{last.workout.name || 'Séance'}</b>
                <small>
                  {fmtDay(last.workout.startedAt)} · {formatDuration(Date.parse(last.workout.endedAt!) - Date.parse(last.workout.startedAt))} · {fmtWeight(last.volume, unit, 0)}
                </small>
                <small className="names">{last.exerciseNames.join(', ')}</small>
              </span>
              <span aria-hidden className="chev">›</span>
            </button>
          </li>
        </ul>
      ) : (
        <p className="empty">Aucune séance enregistrée.</p>
      )}
    </>
  )
}
