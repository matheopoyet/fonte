import { describe, expect, it } from 'vitest'
import type { WorkSet } from '../../db/types'
import { metricsFor, series } from './exerciseStats'

const set = (p: Partial<WorkSet>): WorkSet => ({
  id: 'x', updatedAt: '', workoutExerciseId: 'we', position: 0, type: 'normal',
  weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, doneAt: '2026-01-01T10:00:00Z', ...p,
})
const metric = (input: Parameters<typeof metricsFor>[0], key: string) => metricsFor(input).find((m) => m.key === key)!

describe('grandeurs par séance', () => {
  const sets = [
    set({ type: 'warmup', weightKg: 40, reps: 10 }),
    set({ weightKg: 100, reps: 5 }),
    set({ weightKg: 90, reps: 8 }),
    set({ weightKg: 120, reps: 3, doneAt: null }), // jamais faite : ignorée
  ]
  it('poids max : ignore échauffement et série non validée', () => {
    expect(metric('weight_reps', 'weight').of(sets, 'epley')).toBe(100)
  })
  it('1RM estimé : meilleur de 100×5 (116,7) et 90×8 (114)', () => {
    expect(metric('weight_reps', '1rm').of(sets, 'epley')).toBeCloseTo(116.667, 2)
    expect(metric('weight_reps', '1rm').of(sets, 'brzycki')).toBeCloseTo(112.5, 1) // 90×8 → 111,7 ; 100×5 → 112,5
  })
  it('volume : 100×5 + 90×8 = 1220', () => {
    expect(metric('weight_reps', 'volume').of(sets, 'epley')).toBe(1220)
  })
  it('renvoie null quand il n\'y a rien à mesurer', () => {
    expect(metric('weight_reps', 'weight').of([set({ type: 'warmup', weightKg: 40, reps: 10 })], 'epley')).toBeNull()
    expect(metric('weight_reps', 'volume').of([], 'epley')).toBeNull()
  })
  it('exercices sans poids : répétitions, durée, distance', () => {
    const reps = [set({ reps: 10 }), set({ reps: 8 })]
    expect(metric('reps_only', 'maxReps').of(reps, 'epley')).toBe(10)
    expect(metric('reps_only', 'totalReps').of(reps, 'epley')).toBe(18)
    expect(metric('duration', 'totalDuration').of([set({ durationS: 60 }), set({ durationS: 45 })], 'epley')).toBe(105)
    expect(metric('distance', 'maxDistance').of([set({ distanceM: 500 }), set({ distanceM: 1200 })], 'epley')).toBe(1200)
  })
})

describe('courbe', () => {
  it('un point par séance, dans l\'ordre, en sautant les séances sans valeur', () => {
    const w = metric('weight_reps', 'weight')
    const pts = series([
      { startedAt: '2026-01-01T10:00:00Z', sets: [set({ weightKg: 80, reps: 5 })] },
      { startedAt: '2026-01-08T10:00:00Z', sets: [set({ type: 'warmup', weightKg: 40, reps: 5 })] },
      { startedAt: '2026-01-15T10:00:00Z', sets: [set({ weightKg: 85, reps: 5 })] },
    ], w, 'epley')
    expect(pts.map((p) => p.value)).toEqual([80, 85])
    expect(pts[1].at).toBeGreaterThan(pts[0].at)
  })
})
