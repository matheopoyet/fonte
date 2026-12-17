import { describe, expect, it } from 'vitest'
import type { WorkSet } from '../../db/types'
import { computeRecords, describeRecord, findRecords } from './records'

let n = 0
const set = (p: Partial<WorkSet>): WorkSet => ({
  id: `s${n++}`, updatedAt: '', workoutExerciseId: 'we', position: n, type: 'normal',
  weightKg: 100, reps: 5, durationS: null, distanceM: null, rpe: null, doneAt: '2026-01-01T10:00:00Z', ...p,
})
const f = 'epley' as const

describe('records de référence', () => {
  const r = computeRecords([
    [set({ type: 'warmup', weightKg: 200, reps: 1 }), set({ weightKg: 100, reps: 5 }), set({ weightKg: 90, reps: 8 })],
    [set({ weightKg: 100, reps: 6 })],
  ], f)
  it('poids max : ignore l\'échauffement à 200 kg', () => expect(r.maxWeight).toBe(100))
  it('répétitions max par poids', () => {
    expect(r.repsAtWeight.get(100)).toBe(6)
    expect(r.repsAtWeight.get(90)).toBe(8)
  })
  it('1RM estimé max : 100×6 → 120', () => expect(r.best1RM).toBeCloseTo(120, 5))
  it('volume de séance max : 100×5 + 90×8 = 1220', () => expect(r.maxVolume).toBe(1220))
})

describe('records battus', () => {
  const baseline = computeRecords([[set({ weightKg: 100, reps: 5 }), set({ weightKg: 100, reps: 5 })]], f)

  it('première séance de l\'exercice : aucun record, juste une référence', () => {
    const found = findRecords(computeRecords([], f), [set({ weightKg: 150, reps: 5 })], f)
    expect(found.session).toEqual([])
  })
  it('égaler n\'est pas battre', () => {
    expect(findRecords(baseline, [set({ weightKg: 100, reps: 5 })], f).session).toEqual([])
  })
  it('plus lourd : poids max et 1RM', () => {
    const s = set({ weightKg: 105, reps: 5 })
    const found = findRecords(baseline, [s], f)
    expect(found.bySet.get(s.id)?.map((h) => h.kind)).toEqual(['weight', 'oneRm'])
    expect(found.session.find((h) => h.kind === 'weight')).toMatchObject({ value: 105, previous: 100 })
  })
  it('plus de répétitions au même poids', () => {
    const s = set({ weightKg: 100, reps: 6 })
    const hit = findRecords(baseline, [s], f).bySet.get(s.id)!
    expect(hit.some((h) => h.kind === 'repsAtWeight' && h.value === 6 && h.previous === 5)).toBe(true)
  })
  it('un poids jamais utilisé n\'est pas un record de répétitions', () => {
    const s = set({ weightKg: 60, reps: 20 })
    expect(findRecords(baseline, [s], f).bySet.get(s.id)).toBeUndefined()
  })
  it('les échauffements ne battent aucun record', () => {
    expect(findRecords(baseline, [set({ type: 'warmup', weightKg: 140, reps: 5 })], f).session).toEqual([])
  })
  it('une série non validée ne bat rien', () => {
    expect(findRecords(baseline, [set({ weightKg: 140, reps: 5, doneAt: null })], f).session).toEqual([])
  })
  it('volume de séance : battu au total, pas série par série', () => {
    const found = findRecords(baseline, [set({ weightKg: 100, reps: 5 }), set({ weightKg: 100, reps: 5 }), set({ weightKg: 90, reps: 5 })], f)
    expect(found.session.find((h) => h.kind === 'volume')).toMatchObject({ value: 1450, previous: 1000 })
    expect([...found.bySet.values()].flat().some((h) => h.kind === 'volume')).toBe(false)
  })
  it('compte un record une fois dans la synthèse, avec la meilleure valeur', () => {
    const found = findRecords(baseline, [set({ weightKg: 105, reps: 5 }), set({ weightKg: 110, reps: 5 })], f)
    expect(found.session.filter((h) => h.kind === 'weight')).toEqual([{ kind: 'weight', value: 110, previous: 100 }])
  })
  it('exercice au poids de corps : répétitions max', () => {
    const base = computeRecords([[set({ weightKg: null, reps: 10 })]], f)
    const s = set({ weightKg: null, reps: 12 })
    expect(findRecords(base, [s], f).session[0]).toMatchObject({ kind: 'repsAtWeight', value: 12, previous: 10 })
  })
  it('décrit les records en français', () => {
    expect(describeRecord({ kind: 'weight', value: 105, previous: 100 })).toBe('Poids max : 105 kg (avant : 100)')
    expect(describeRecord({ kind: 'repsAtWeight', value: 6, previous: 5, weightKg: 100 })).toBe('100 kg : 6 répétitions (avant : 5)')
  })
})
