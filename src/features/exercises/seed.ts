import { db, now } from '../../db/db'
import type { Exercise } from '../../db/types'
import catalog from './catalog.json'

// À incrémenter quand catalog.json reçoit de nouveaux exercices : ils seront ajoutés au prochain
// lancement, sans toucher à ceux que vous avez modifiés ou archivés.
const SEED_VERSION = 1
const SEED_KEY = 'exerciseSeedVersion'

export const slug = (name: string) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Charge la liste de départ. Ids stables (seed-<nom>) pour qu'un rechargement ne crée jamais de doublon. */
export async function seedExercises(): Promise<void> {
  await db.transaction('rw', db.exercises, db.settings, async () => {
    const done = (await db.settings.get(SEED_KEY))?.value as number | undefined
    if (done !== undefined && done >= SEED_VERSION) return
    const stamp = now()
    const rows: Exercise[] = catalog.map((c) => ({
      id: `seed-${slug(c.name)}`,
      updatedAt: stamp,
      name: c.name,
      primaryMuscle: c.primaryMuscle,
      secondaryMuscles: c.secondaryMuscles,
      equipment: c.equipment,
      inputType: c.inputType as Exercise['inputType'],
      isCustom: false,
      archived: false,
    }))
    const existing = new Set(await db.exercises.bulkGet(rows.map((r) => r.id)).then((r) => r.filter(Boolean).map((e) => e!.id)))
    await db.exercises.bulkAdd(rows.filter((r) => !existing.has(r.id)))
    await db.settings.put({ key: SEED_KEY, value: SEED_VERSION })
  })
}

