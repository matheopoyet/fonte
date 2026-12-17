import { describe, expect, it } from 'vitest'
import type { WorkSet } from '../../db/types'
import { matchNextWorkSet, matchPrevious } from './match'

const set = (id: string, type: WorkSet['type'] = 'normal'): WorkSet => ({
  id, updatedAt: '', workoutExerciseId: 'we', position: 0, type, weightKg: null, reps: null,
  durationS: null, distanceM: null, rpe: null, doneAt: null,
})

describe('série correspondante de la dernière séance', () => {
  const previous = [set('pw', 'warmup'), set('p1'), set('p2'), set('p3')]
  it('les séries de travail ne se comparent pas aux échauffements', () => {
    const current = [set('c1'), set('c2')]
    expect(matchPrevious(previous, current, current[0])?.id).toBe('p1')
    expect(matchPrevious(previous, current, current[1])?.id).toBe('p2')
  })
  it('un échauffement se compare à l\'échauffement', () => {
    const current = [set('cw', 'warmup'), set('c1')]
    expect(matchPrevious(previous, current, current[0])?.id).toBe('pw')
    expect(matchPrevious(previous, current, current[1])?.id).toBe('p1')
  })
  it('rien au-delà de ce qui existait', () => {
    const current = [set('c1'), set('c2'), set('c3'), set('c4')]
    expect(matchPrevious(previous, current, current[3])).toBeUndefined()
  })
  it('prochaine série ajoutée', () => {
    expect(matchNextWorkSet(previous, [set('cw', 'warmup')])?.id).toBe('p1')
    expect(matchNextWorkSet(previous, [set('c1'), set('c2')])?.id).toBe('p3')
    expect(matchNextWorkSet(previous, [set('c1'), set('c2'), set('c3')])).toBeUndefined()
  })
})
