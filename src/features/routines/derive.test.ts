import { describe, expect, it } from 'vitest'
import type { WorkSet } from '../../db/types'
import { formatTarget, targetFromSets } from './derive'

const set = (p: Partial<WorkSet>): WorkSet => ({
  id: 'x', updatedAt: '', workoutExerciseId: 'we', position: 0, type: 'normal',
  weightKg: 80, reps: 8, durationS: null, distanceM: null, rpe: null, doneAt: '2026-01-01T10:00:00Z', ...p,
})

describe('objectif déduit d\'une séance', () => {
  it('compte les séries de travail et lit la fourchette de répétitions', () => {
    const t = targetFromSets([set({ type: 'warmup', reps: 15 }), set({ reps: 10 }), set({ reps: 8 }), set({ reps: 9 })])
    expect(t).toEqual({ targetSets: 3, repMin: 8, repMax: 10 })
  })
  it('valeurs par défaut sans série de travail', () => {
    expect(targetFromSets([set({ type: 'warmup' })])).toEqual({ targetSets: 1, repMin: 8, repMax: 12 })
  })
  it('formate l\'objectif', () => {
    expect(formatTarget({ targetSets: 3, repMin: 8, repMax: 12 })).toBe('3 × 8–12')
    expect(formatTarget({ targetSets: 5, repMin: 5, repMax: 5 })).toBe('5 × 5')
  })
})
