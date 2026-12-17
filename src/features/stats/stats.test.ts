import { describe, expect, it } from 'vitest'
import type { WorkSet } from '../../db/types'
import { periodStart, smoothTrend, volumeByMuscle } from './overview'
import { sessionsPerWeek, startOfWeek, weekStreak } from './weeks'

const d = (s: string) => new Date(`${s}T12:00:00`) // midi local, à l'abri des décalages d'heure
const ymd = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`

describe('semaines', () => {
  // 2026-12-17 est un jeudi
  it('début de semaine selon le réglage', () => {
    expect(ymd(startOfWeek(d('2026-12-17'), 'monday'))).toBe('2026-12-14')
    expect(ymd(startOfWeek(d('2026-12-17'), 'sunday'))).toBe('2026-12-13')
    expect(ymd(startOfWeek(d('2026-12-17'), 'saturday'))).toBe('2026-12-12')
  })
  it('un dimanche appartient à la semaine qui commence le lundi précédent', () => {
    expect(ymd(startOfWeek(d('2026-12-20'), 'monday'))).toBe('2026-12-14')
    expect(ymd(startOfWeek(d('2026-12-20'), 'sunday'))).toBe('2026-12-20')
  })
  it('séances par semaine, semaines vides incluses', () => {
    const weeks = sessionsPerWeek([d('2026-12-01'), d('2026-12-03'), d('2026-12-15')], d('2026-11-24'), d('2026-12-17'), 'monday')
    expect(weeks.map((w) => [ymd(w.start), w.count])).toEqual([
      ['2026-11-23', 0], ['2026-11-30', 2], ['2026-12-07', 0], ['2026-12-14', 1],
    ])
  })
  it('traverse un changement d\'heure sans décaler les semaines', () => {
    const weeks = sessionsPerWeek([], d('2026-10-20'), d('2026-11-05'), 'monday') // fin du passage à l'heure d'hiver : 25 oct.
    expect(weeks.map((w) => ymd(w.start))).toEqual(['2026-10-19', '2026-10-26', '2026-11-02'])
  })
})

describe('série de semaines', () => {
  const now = d('2026-12-17') // jeudi
  it('compte les semaines consécutives jusqu\'à la semaine en cours', () => {
    expect(weekStreak([d('2026-12-15'), d('2026-12-09'), d('2026-12-02')], now, 'monday')).toBe(3)
  })
  it('une semaine sautée rompt la série', () => {
    expect(weekStreak([d('2026-12-15'), d('2026-12-02')], now, 'monday')).toBe(1)
  })
  it('semaine en cours encore vide : la série n\'est pas rompue', () => {
    expect(weekStreak([d('2026-12-09'), d('2026-12-02')], now, 'monday')).toBe(2)
  })
  it('deux semaines sans séance : série à zéro', () => {
    expect(weekStreak([d('2026-11-30')], now, 'monday')).toBe(0)
  })
  it('plusieurs séances dans une semaine ne comptent qu\'une fois', () => {
    expect(weekStreak([d('2026-12-14'), d('2026-12-15'), d('2026-12-16')], now, 'monday')).toBe(1)
  })
})

describe('période', () => {
  it('début des périodes', () => {
    const now = d('2026-12-17')
    expect(ymd(periodStart('4w', now)!)).toBe('2026-11-19')
    expect(ymd(periodStart('3m', now)!)).toBe('2026-09-17')
    expect(ymd(periodStart('1y', now)!)).toBe('2025-12-17')
    expect(periodStart('all', now)).toBeNull()
  })
})

const set = (p: Partial<WorkSet>): WorkSet => ({
  id: 'x', updatedAt: '', workoutExerciseId: 'we', position: 0, type: 'normal',
  weightKg: 100, reps: 5, durationS: null, distanceM: null, rpe: null, doneAt: '2026-01-01T10:00:00Z', ...p,
})

describe('volume par muscle', () => {
  it('additionne par groupe, trie, exclut échauffements et groupes à zéro', () => {
    const res = volumeByMuscle([
      { muscle: 'Dos', sets: [set({ weightKg: 50, reps: 10 })] },
      { muscle: 'Pectoraux', sets: [set({}), set({}), set({ type: 'warmup', weightKg: 40, reps: 10 })] },
      { muscle: 'Dos', sets: [set({ weightKg: 60, reps: 10 })] },
      { muscle: 'Abdos', sets: [set({ weightKg: null, reps: 20 })] },
    ])
    expect(res).toEqual([{ muscle: 'Dos', volume: 1100 }, { muscle: 'Pectoraux', volume: 1000 }])
  })
})

describe('tendance du poids de corps', () => {
  it('commence à la première mesure', () => expect(smoothTrend([80])).toEqual([80]))
  it('lisse : 80 puis 82 → 80,5 (alpha 0,25)', () => {
    const t = smoothTrend([80, 82])
    expect(t[1]).toBeCloseTo(80.5, 10)
  })
  it('suit lentement une vraie baisse', () => {
    const t = smoothTrend([80, 79, 78, 77, 76, 75])
    expect(t.at(-1)!).toBeLessThan(80)
    expect(t.at(-1)!).toBeGreaterThan(75)
    expect(t.every((v, i) => i === 0 || v < t[i - 1])).toBe(true)
  })
})
