import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db'
import { abandonWorkout, deleteWorkout } from '../workout/actions'
import { loadHeart, saveHeartSample } from './heartDb'

const workout = (id: string) => ({ id, updatedAt: 'u', name: id, startedAt: '2026-01-01T10:00:00.000Z', endedAt: '2026-01-01T11:00:00.000Z', routineId: null, notes: '' })

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())) })

describe('mesures cardiaques en base', () => {
  it('crée la fiche à la première mesure puis y ajoute les suivantes', async () => {
    await db.workouts.put(workout('w1'))
    await saveHeartSample('w1', 0, 100)
    await saveHeartSample('w1', 5, 110)
    const rows = await db.heartRates.toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0].samples).toEqual([[0, 100], [5, 110]])
  })

  it('une fiche par séance', async () => {
    await db.workouts.bulkPut([workout('w1'), workout('w2')])
    await saveHeartSample('w1', 0, 100)
    await saveHeartSample('w2', 0, 90)
    expect(await db.heartRates.count()).toBe(2)
    expect((await loadHeart('w2'))?.samples).toEqual([[0, 90]])
  })

  it('ignore une mesure dont la séance n\'existe plus', async () => {
    await saveHeartSample('fantome', 0, 100)
    expect(await db.heartRates.count()).toBe(0)
  })

  it('supprimer une séance supprime ses mesures, « Annuler » les remet', async () => {
    await db.workouts.put(workout('w1'))
    await saveHeartSample('w1', 0, 100)
    await saveHeartSample('w1', 5, 120)
    const undo = await deleteWorkout('w1')
    expect(await db.heartRates.count()).toBe(0)
    await undo()
    expect((await loadHeart('w1'))?.samples).toEqual([[0, 100], [5, 120]])
  })

  it('abandonner une séance supprime ses mesures', async () => {
    await db.workouts.put({ ...workout('w1'), endedAt: null })
    await saveHeartSample('w1', 0, 100)
    await abandonWorkout('w1')
    expect(await db.heartRates.count()).toBe(0)
  })
})
