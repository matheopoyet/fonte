import { useEffect, useRef, useState } from 'react'
import { useSetting } from '../../db/settings'
import { useActiveWorkout } from '../workout/useActiveWorkout'
import { DONE_VISIBLE_MS, formatClock, remainingMs, remainingSeconds, STEP_SECONDS, type RestTimer } from './restMath'
import { adjustRest, signalRestEnd, stopRest, TIMER_KEY } from './restTimer'

/** Barre de repos, au-dessus de la navigation sur tous les écrans pendant une séance. */
export function RestBar() {
  const timer = useSetting<RestTimer | null>(TIMER_KEY, null)
  const active = useActiveWorkout()
  const [now, setNow] = useState(Date.now())
  const signaled = useRef<number | null>(null)

  useEffect(() => {
    if (!timer) return
    const t = setInterval(() => setNow(Date.now()), 250)
    setNow(Date.now())
    return () => clearInterval(t)
  }, [timer])

  const left = timer ? remainingMs(timer.endsAt, now) : 0
  const finished = timer !== null && left === 0

  useEffect(() => {
    if (!timer) return
    // Fin du repos : une seule fois par minuteur.
    if (finished && signaled.current !== timer.endsAt) {
      signaled.current = timer.endsAt
      signalRestEnd(timer.endsAt)
    }
    // La barre « terminé » s'efface seule ; un minuteur resté de la veille aussi ; plus de séance = plus de repos.
    if ((finished && now - timer.endsAt > DONE_VISIBLE_MS) || active === null) void stopRest()
  }, [timer, finished, now, active])

  if (!timer || active === null) return null

  const progress = finished ? 1 : 1 - left / (timer.totalS * 1000)

  return (
    <aside className={`rest-bar${finished ? ' finished' : ''}`} aria-label="Minuteur de repos">
      <div className="rest-progress" style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }} />
      {finished ? (
        <>
          <b className="rest-clock" role="status">Repos terminé ✓</b>
          <button className="rest-btn" onClick={() => void stopRest()}>OK</button>
        </>
      ) : (
        <>
          <button className="rest-btn" aria-label="Retirer 15 secondes" onClick={() => void adjustRest(-STEP_SECONDS)}>−15</button>
          <b className="rest-clock" role="timer" aria-live="off" aria-label="Repos restant">{formatClock(remainingSeconds(timer.endsAt, now))}</b>
          <button className="rest-btn" aria-label="Ajouter 15 secondes" onClick={() => void adjustRest(STEP_SECONDS)}>+15</button>
          <button className="rest-btn skip" onClick={() => void stopRest()}>Passer</button>
        </>
      )}
    </aside>
  )
}
