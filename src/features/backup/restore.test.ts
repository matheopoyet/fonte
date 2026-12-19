import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db'
import { exportBackup, exportCsv, readAll, restoreBackup, verifyRoundTrip } from './backupDb'
import { parseBackup, TABLE_NAMES } from './backup'

/** Petit jeu de données couvrant toutes les tables. */
async function fill() {
  await db.exercises.bulkPut([
    { id: 'e1', updatedAt: 'u', name: 'Squat', primaryMuscle: 'Quadriceps', secondaryMuscles: ['Fessiers'], equipment: 'Barre', inputType: 'weight_reps', isCustom: false, archived: false },
  ])
  await db.routines.put({ id: 'r1', updatedAt: 'u', name: 'Jambes', position: 0, notes: 'n' })
  await db.routineExercises.put({ id: 're1', updatedAt: 'u', routineId: 'r1', exerciseId: 'e1', position: 0, targetSets: 3, repMin: 5, repMax: 8, restSeconds: 120 })
  await db.workouts.put({ id: 'w1', updatedAt: 'u', name: 'Séance', startedAt: '2026-01-01T10:00:00.000Z', endedAt: '2026-01-01T11:00:00.000Z', routineId: 'r1', notes: '' })
  await db.workoutExercises.put({ id: 'we1', updatedAt: 'u', workoutId: 'w1', exerciseId: 'e1', position: 0, supersetGroup: null, restSeconds: 60, notes: '' })
  await db.sets.bulkPut([
    { id: 's1', updatedAt: 'u', workoutExerciseId: 'we1', position: 0, type: 'normal', weightKg: 102.058, reps: 5, durationS: null, distanceM: null, rpe: 8.5, doneAt: '2026-01-01T10:10:00.000Z' },
    { id: 's2', updatedAt: 'u', workoutExerciseId: 'we1', position: 1, type: 'warmup', weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, doneAt: null },
  ])
  await db.bodyMeasures.put({ id: 'm1', updatedAt: 'u', date: '2026-01-01', weightKg: 80.25, bodyFatPct: 15.5 })
  await db.heartRates.put({ id: 'h1', updatedAt: 'u', workoutId: 'w1', samples: [[0, 95], [5, 101], [10, 118]] })
  await db.settings.bulkPut([{ key: 'unit', value: 'lb' }, { key: 'oneRmFormula', value: 'brzycki' }, { key: 'restTimer', value: { endsAt: 5, totalS: 90 } }])
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('test de restauration (base réelle simulée)', () => {
  it('export → effacement total → import : toutes les tables reviennent à l\'identique', async () => {
    await fill()
    const before = await readAll()
    const { text } = await exportBackup()

    await Promise.all(db.tables.map((t) => t.clear()))
    expect((await readAll()).sets).toHaveLength(0)

    const parsed = parseBackup(text)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    await restoreBackup(parsed.backup)

    const after = await readAll()
    for (const t of TABLE_NAMES) {
      const expected = t === 'settings' ? before.settings.filter((s) => s.key !== 'restTimer') : before[t]
      const got = t === 'settings' ? after.settings.filter((s) => s.key !== 'lastExportAt') : after[t]
      expect(got, t).toEqual(expected)
    }
  })

  it('la restauration remplace les données existantes (rien d\'ancien ne subsiste)', async () => {
    await fill()
    const { text } = await exportBackup()
    await db.workouts.put({ id: 'extra', updatedAt: 'u', name: 'Ajoutée après', startedAt: '2026-05-01T10:00:00.000Z', endedAt: null, routineId: null, notes: '' })
    const parsed = parseBackup(text)
    if (!parsed.ok) throw new Error(parsed.error)
    await restoreBackup(parsed.backup)
    expect((await db.workouts.toArray()).map((w) => w.id)).toEqual(['w1'])
  })

  it('une restauration qui échoue ne modifie rien (transaction annulée)', async () => {
    await fill()
    const { text } = await exportBackup()
    const parsed = parseBackup(text)
    if (!parsed.ok) throw new Error(parsed.error)
    // deux mesures à la même date : l'index unique de la base refuse la seconde, au milieu de l'écriture
    parsed.backup.data.bodyMeasures.push({ ...parsed.backup.data.bodyMeasures[0], id: 'm2' })
    await expect(restoreBackup(parsed.backup)).rejects.toThrow()
    const after = await readAll()
    expect(after.sets).toHaveLength(2)
    expect(after.workouts).toHaveLength(1)
    expect(after.bodyMeasures).toHaveLength(1)
  })

  it('mémorise la date de la sauvegarde restaurée', async () => {
    await fill()
    const { file, text } = await exportBackup()
    const parsed = parseBackup(text)
    if (!parsed.ok) throw new Error(parsed.error)
    await restoreBackup(parsed.backup)
    expect((await db.settings.get('lastExportAt'))?.value).toBe(file.exportedAt)
  })

  it('le contrôle intégré relit les données sans écart', async () => {
    await fill()
    expect(await verifyRoundTrip()).toMatchObject({ ok: true })
  })

  it('le CSV vient de la base : une ligne par série validée ou non', async () => {
    await fill()
    const lines = (await exportCsv()).trim().split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[1]).toContain('Squat;Quadriceps;1;1;normal;102,058;5')
  })
})
