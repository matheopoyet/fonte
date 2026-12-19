import { describe, expect, it } from 'vitest'
import type { BackupData } from './backup'
import { buildBackup, CSV_HEADER, parseBackup, reminderText, setsToCsv, summarize } from './backup'

const sample = (): BackupData => ({
  exercises: [
    { id: 'e1', updatedAt: '', name: 'Squat', primaryMuscle: 'Quadriceps', secondaryMuscles: [], equipment: 'Barre', inputType: 'weight_reps', isCustom: false, archived: false },
    { id: 'e2', updatedAt: '', name: 'Curl "marteau"; haltères', primaryMuscle: 'Biceps', secondaryMuscles: [], equipment: 'Haltères', inputType: 'weight_reps', isCustom: true, archived: false },
  ],
  routines: [{ id: 'r1', updatedAt: '', name: 'Push', position: 0, notes: '' }],
  routineExercises: [{ id: 're1', updatedAt: '', routineId: 'r1', exerciseId: 'e1', position: 0, targetSets: 3, repMin: 5, repMax: 8, restSeconds: 120 }],
  workouts: [
    { id: 'w2', updatedAt: '', name: 'Jambes', startedAt: '2026-02-01T10:00:00Z', endedAt: '2026-02-01T11:00:00Z', routineId: null, notes: '' },
    { id: 'w1', updatedAt: '', name: 'Bras', startedAt: '2026-01-01T10:00:00Z', endedAt: '2026-01-01T11:00:00Z', routineId: null, notes: '' },
    { id: 'w3', updatedAt: '', name: 'En cours', startedAt: '2026-03-01T10:00:00Z', endedAt: null, routineId: null, notes: '' },
  ],
  workoutExercises: [
    { id: 'we2', updatedAt: '', workoutId: 'w2', exerciseId: 'e1', position: 0, supersetGroup: null, restSeconds: null, notes: '' },
    { id: 'we1', updatedAt: '', workoutId: 'w1', exerciseId: 'e2', position: 0, supersetGroup: null, restSeconds: null, notes: '' },
    { id: 'we3', updatedAt: '', workoutId: 'w3', exerciseId: 'e1', position: 0, supersetGroup: null, restSeconds: null, notes: '' },
  ],
  sets: [
    { id: 's1', updatedAt: '', workoutExerciseId: 'we2', position: 0, type: 'warmup', weightKg: 40, reps: 10, durationS: null, distanceM: null, rpe: null, doneAt: '2026-02-01T10:05:00Z' },
    { id: 's2', updatedAt: '', workoutExerciseId: 'we2', position: 1, type: 'normal', weightKg: 82.5, reps: 5, durationS: null, distanceM: null, rpe: 8, doneAt: '2026-02-01T10:10:00Z' },
    { id: 's3', updatedAt: '', workoutExerciseId: 'we1', position: 0, type: 'normal', weightKg: 12, reps: 10, durationS: null, distanceM: null, rpe: null, doneAt: '2026-01-01T10:10:00Z' },
    { id: 's4', updatedAt: '', workoutExerciseId: 'we3', position: 0, type: 'normal', weightKg: 100, reps: 5, durationS: null, distanceM: null, rpe: null, doneAt: null },
  ],
  bodyMeasures: [{ id: 'm1', updatedAt: '', date: '2026-02-01', weightKg: 80.4, bodyFatPct: null }],
  settings: [{ key: 'unit', value: 'lb' }, { key: 'restTimer', value: { endsAt: 1 } }, { key: 'lastExportAt', value: 'x' }],
  heartRates: [{ id: 'h2', updatedAt: '', workoutId: 'w2', samples: [[0, 110], [5, 120], [10, 130]] }],
})
const text = (mutate?: (b: ReturnType<typeof buildBackup>) => void) => {
  const b = buildBackup(sample(), '2026-04-01T08:00:00Z')
  mutate?.(b)
  return JSON.stringify(b)
}

describe('sauvegarde JSON', () => {
  it("n'enregistre pas les réglages propres à l'appareil", () => {
    expect(buildBackup(sample(), 'x').data.settings).toEqual([{ key: 'unit', value: 'lb' }])
  })
  it('un export se relit à l\'identique', () => {
    const r = parseBackup(text())
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.backup.data).toEqual(buildBackup(sample(), 'x').data)
      expect(r.warnings).toEqual([])
    }
  })
  it('résumé : séances terminées seulement', () => {
    expect(summarize(sample())).toEqual({ workouts: 2, sets: 4, routines: 1, customExercises: 1, bodyMeasures: 1, heartWorkouts: 1 })
  })
  it.each([
    ['texte quelconque', 'bonjour'],
    ['JSON d\'une autre appli', '{"app":"autre","format":1}'],
    ['tableau JSON', '[]'],
    ['sans date d\'export', text((b) => { delete (b as unknown as Record<string, unknown>).exportedAt })],
    ['format trop récent', text((b) => { b.format = 99 })],
    ['table manquante', text((b) => { delete (b.data as unknown as Record<string, unknown>).sets })],
    ['série incomplète', text((b) => { (b.data.sets[0] as unknown as Record<string, unknown>).reps = 'cinq' })],
    ['mesure à date invalide', text((b) => { b.data.bodyMeasures[0].date = '01/02/2026' })],
    ['identifiants en double', text((b) => { b.data.workouts[1].id = 'w2' })],
    ['deux mesures le même jour', text((b) => { b.data.bodyMeasures.push({ ...b.data.bodyMeasures[0], id: 'm2' }) })],
    ['mesure cardiaque illisible', text((b) => { (b.data.heartRates[0] as unknown as Record<string, unknown>).samples = [[0, 'cent']] })],
    ['fréquence cardiaque nulle', text((b) => { b.data.heartRates[0].samples = [[0, 0]] })],
    ['deux fiches cardiaques pour une séance', text((b) => { b.data.heartRates.push({ ...b.data.heartRates[0], id: 'h3' }) })],
  ])('refuse : %s', (_label, input) => {
    expect(parseBackup(input).ok).toBe(false)
  })
  it('écarte les lignes orphelines avec un avertissement', () => {
    const r = parseBackup(text((b) => {
      b.data.sets.push({ ...b.data.sets[0], id: 'orphan', workoutExerciseId: 'inconnu' })
      b.data.workoutExercises.push({ ...b.data.workoutExercises[0], id: 'weo', workoutId: 'perdu' })
    }))
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.backup.data.sets.some((s) => s.id === 'orphan')).toBe(false)
      expect(r.backup.data.workoutExercises.some((s) => s.id === 'weo')).toBe(false)
      expect(r.warnings.length).toBe(2)
    }
  })
})

describe('fréquence cardiaque dans la sauvegarde', () => {
  it("un fichier de format 1 (sans mesures cardiaques) se lit encore", () => {
    const r = parseBackup(text((b) => {
      b.format = 1
      delete (b.data as unknown as Record<string, unknown>).heartRates
    }))
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.backup.data.heartRates).toEqual([])
  })
  it('écarte les mesures dont la séance a disparu', () => {
    const r = parseBackup(text((b) => { b.data.heartRates.push({ id: 'h9', updatedAt: '', workoutId: 'perdue', samples: [[0, 90]] }) }))
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.backup.data.heartRates.map((h) => h.id)).toEqual(['h2'])
      expect(r.warnings).toEqual(['1 mesure(s) cardiaque(s) sans parent ignoré(e)s'])
    }
  })
  it("l'export porte le numéro de format 2", () => {
    expect(buildBackup(sample(), 'x').format).toBe(2)
  })
})

describe('export CSV', () => {
  const lines = setsToCsv(sample()).replace('﻿', '').trim().split('\r\n')
  it('commence par le BOM UTF-8 et l\'en-tête', () => {
    expect(setsToCsv(sample()).startsWith('﻿')).toBe(true)
    expect(lines[0]).toBe(CSV_HEADER.join(';'))
  })
  it('une ligne par série, séance en cours exclue, ordre chronologique', () => {
    expect(lines.length).toBe(1 + 3)
    expect(lines[1]).toContain('Bras')
    expect(lines[2]).toContain('Jambes')
  })
  it('virgule décimale, volume sans échauffement, entre guillemets si besoin', () => {
    expect(lines[2].split(';')).toContain('40')                       // échauffement : poids présent…
    expect(lines[2].endsWith(';oui;0')).toBe(true)                    // …mais volume 0
    expect(lines[3]).toContain(';82,5;5;')
    expect(lines[3].endsWith(';oui;412,5')).toBe(true)
    expect(lines[1]).toContain('"Curl ""marteau""; haltères"')
  })
})

describe('rappel d\'export', () => {
  const now = new Date('2026-04-01T12:00:00Z')
  const ends = (n: number, from = '2026-03-01') => Array.from({ length: n }, (_, i) => `${from}T1${i % 10}:00:00Z`)
  const ask = (o: Partial<Parameters<typeof reminderText>[0]>) =>
    reminderText({ lastExportAt: null, snoozedUntil: null, workoutEndDates: [], now, ...o })
  it('jamais exporté : attend 3 séances', () => {
    expect(ask({ workoutEndDates: ends(2) })).toBeNull()
    expect(ask({ workoutEndDates: ends(3) })).toContain('3 séances')
  })
  it('exporté il y a moins de 14 jours : pas de rappel', () => {
    expect(ask({ lastExportAt: '2026-03-25T12:00:00Z', workoutEndDates: ends(5, '2026-03-30') })).toBeNull()
  })
  it('14 jours et des séances depuis : rappel', () => {
    expect(ask({ lastExportAt: '2026-03-10T12:00:00Z', workoutEndDates: ends(2, '2026-03-20') })).toBe('2 séances depuis la dernière sauvegarde, il y a 22 jours.')
  })
  it('rien de nouveau depuis le dernier export : pas de rappel', () => {
    expect(ask({ lastExportAt: '2026-03-10T12:00:00Z', workoutEndDates: ends(5, '2026-03-01') })).toBeNull()
  })
  it('« plus tard » repousse le rappel', () => {
    expect(ask({ workoutEndDates: ends(5), snoozedUntil: '2026-04-03T00:00:00Z' })).toBeNull()
    expect(ask({ workoutEndDates: ends(5), snoozedUntil: '2026-03-30T00:00:00Z' })).not.toBeNull()
  })
})
