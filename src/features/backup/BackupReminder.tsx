import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { setSetting } from '../../db/settings'
import type { Go } from '../../app/useRoute'
import { reminderText, SNOOZE_DAYS } from './backup'

/** Bandeau de l'accueil : apparaît seulement s'il y a des séances non sauvegardées. */
export function BackupReminder({ go }: { go: Go }) {
  const text = useLiveQuery(async () => {
    const [last, snooze, workouts] = await Promise.all([
      db.settings.get('lastExportAt'), db.settings.get('reminderSnoozedUntil'), db.workouts.filter((w) => w.endedAt !== null).toArray(),
    ])
    return reminderText({
      lastExportAt: (last?.value as string | undefined) ?? null,
      snoozedUntil: (snooze?.value as string | undefined) ?? null,
      workoutEndDates: workouts.map((w) => w.endedAt!),
      now: new Date(),
    })
  }, [])
  if (!text) return null

  return (
    <div className="reminder" role="region" aria-label="Rappel de sauvegarde">
      <p>💾 {text}</p>
      <div className="reminder-actions">
        <button className="chip" onClick={() => go('reglages')}>Sauvegarder</button>
        <button className="chip" onClick={() => setSetting('reminderSnoozedUntil', new Date(Date.now() + SNOOZE_DAYS * 86_400_000).toISOString())}>
          Plus tard
        </button>
      </div>
    </div>
  )
}
