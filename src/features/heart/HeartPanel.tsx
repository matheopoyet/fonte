import type { Workout } from '../../db/types'
import { heartMonitor, useHeartState } from './heart'

/** Pendant la séance : connexion à un capteur cardiaque Bluetooth et fréquence en direct. */
export function HeartPanel({ workout }: { workout: Workout }) {
  const s = useHeartState()

  if (!heartMonitor.isSupported() && s.status === 'idle') {
    return <p className="hint heart-note">❤️ Capteur cardiaque indisponible sur ce navigateur (Chrome ou Edge requis).</p>
  }

  if (s.status === 'idle') {
    return (
      <div className="heart-idle">
        <button className="big-btn secondary small"
          onClick={() => void heartMonitor.connect({ workoutId: workout.id, startedAtMs: Date.parse(workout.startedAt) })}>
          ❤️ Connecter un capteur cardiaque
        </button>
        {s.error
          ? <p className="notice err" role="alert">{s.error}</p>
          : <p className="hint heart-note">Ceinture ou montre qui diffuse la fréquence cardiaque en Bluetooth.</p>}
      </div>
    )
  }

  const text =
    s.status === 'connecting' ? 'Connexion…'
      : s.status === 'reconnecting' ? 'Connexion perdue, nouvelle tentative…'
        : `Connecté : ${s.deviceName}${s.bpm === null ? ' · aucune mesure reçue' : ''}`

  return (
    <section className="card heart-panel" aria-label="Capteur cardiaque">
      <div className="heart-row">
        <span className="heart-now" aria-label={s.bpm === null ? 'Aucune mesure' : `${s.bpm} battements par minute`}>
          <span aria-hidden="true">❤️ </span><b>{s.bpm ?? '—'}</b> <small>bpm</small>
        </span>
        <button className="big-btn secondary small" onClick={() => void heartMonitor.stop()}>Déconnecter</button>
      </div>
      <p className="hint" role="status">{text}</p>
      {s.error && <p className="notice err" role="alert">{s.error}</p>}
    </section>
  )
}
