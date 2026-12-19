import { db, newId, now } from '../../db/db'
import type { HeartRecord } from '../../db/types'
import { appendSample } from './heartMath'

/** Ajoute une mesure à la séance. Sans effet si la séance n'existe plus (abandonnée entre-temps). */
export function saveHeartSample(workoutId: string, t: number, bpm: number): Promise<void> {
  return db.transaction('rw', db.workouts, db.heartRates, async () => {
    if (!(await db.workouts.get(workoutId))) return
    const row = await db.heartRates.where('workoutId').equals(workoutId).first()
    const stamp = now()
    if (row) await db.heartRates.update(row.id, { samples: appendSample(row.samples, t, bpm), updatedAt: stamp })
    else await db.heartRates.add({ id: newId(), updatedAt: stamp, workoutId, samples: [[t, bpm]] })
  })
}

export const loadHeart = (workoutId: string): Promise<HeartRecord | undefined> =>
  db.heartRates.where('workoutId').equals(workoutId).first()
