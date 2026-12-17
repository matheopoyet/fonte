import { describe, expect, it } from 'vitest'
import type { WorkSet } from '../db/types'
import { estimate1RM, formatDuration, isCounted, setVolume, totalVolume } from './calc'

const set = (p: Partial<WorkSet>): WorkSet => ({
  id: 'x', updatedAt: '', workoutExerciseId: 'we', position: 0, type: 'normal',
  weightKg: 100, reps: 5, durationS: null, distanceM: null, rpe: null, doneAt: '2026-01-01T10:00:00Z', ...p,
})

describe('volume', () => {
  it('= poids × répétitions', () => expect(setVolume(set({ weightKg: 80, reps: 8 }))).toBe(640))
  it('somme les séries : 100×5 + 100×5 + 90×8 = 1720', () => {
    expect(totalVolume([set({}), set({}), set({ weightKg: 90, reps: 8 })])).toBe(1720)
  })
  it('exclut les échauffements', () => {
    expect(totalVolume([set({ type: 'warmup', weightKg: 40, reps: 10 }), set({})])).toBe(500)
  })
  it('exclut les séries non validées', () => {
    expect(isCounted(set({ doneAt: null }))).toBe(false)
    expect(totalVolume([set({ doneAt: null }), set({})])).toBe(500)
  })
  it('compte drop sets et séries à l\'échec', () => {
    expect(totalVolume([set({ type: 'drop', weightKg: 60, reps: 10 }), set({ type: 'failure' })])).toBe(1100)
  })
  it('vaut 0 sans poids ou sans répétitions', () => {
    expect(setVolume(set({ weightKg: null }))).toBe(0)
    expect(setVolume(set({ reps: null }))).toBe(0)
  })
})

describe('durée', () => {
  it('formate mm:ss puis h:mm:ss', () => {
    expect(formatDuration(0)).toBe('00:00')
    expect(formatDuration(65_000)).toBe('01:05')
    expect(formatDuration(3_909_000)).toBe('1:05:09')
  })
})

describe('1RM estimé', () => {
  it('Epley : 100 kg × 5 → 116,7 kg', () => expect(estimate1RM(100, 5)).toBeCloseTo(116.667, 2))
  it('Epley : 80 kg × 10 → 106,7 kg', () => expect(estimate1RM(80, 10, 'epley')).toBeCloseTo(106.667, 2))
  it('Brzycki : 100 kg × 5 → 112,5 kg', () => expect(estimate1RM(100, 5, 'brzycki')).toBeCloseTo(112.5, 5))
  it('Brzycki : 100 kg × 10 → 133,3 kg', () => expect(estimate1RM(100, 10, 'brzycki')).toBeCloseTo(133.333, 2))
  it('refuse les cas sans sens', () => {
    expect(estimate1RM(0, 5)).toBeNull()
    expect(estimate1RM(100, 0)).toBeNull()
    expect(estimate1RM(100, 37, 'brzycki')).toBeNull()
  })
})
