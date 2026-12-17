import { describe, expect, it } from 'vitest'
import { adjustTimer, clampRest, formatClock, remainingMs, remainingSeconds } from './restMath'

describe('minuteur de repos', () => {
  it('compte à rebours à partir de l\'heure de fin', () => {
    expect(remainingMs(10_000, 4_000)).toBe(6_000)
    expect(remainingMs(10_000, 12_000)).toBe(0)
  })
  it('affiche la seconde entamée (arrondi vers le haut)', () => {
    expect(remainingSeconds(10_000, 9_001)).toBe(1)
    expect(remainingSeconds(10_000, 10_000)).toBe(0)
  })
  it('+15 s repousse la fin et allonge la durée totale', () => {
    expect(adjustTimer({ endsAt: 100_000, totalS: 90 }, 15, 50_000)).toEqual({ endsAt: 115_000, totalS: 105 })
  })
  it('-15 s ne passe jamais sous « maintenant »', () => {
    expect(adjustTimer({ endsAt: 60_000, totalS: 90 }, -15, 50_000).endsAt).toBe(50_000)
    expect(adjustTimer({ endsAt: 100_000, totalS: 90 }, -15, 50_000).endsAt).toBe(85_000)
  })
  it('borne les durées de repos entre 15 s et 10 min', () => {
    expect(clampRest(0)).toBe(15)
    expect(clampRest(75)).toBe(75)
    expect(clampRest(9999)).toBe(600)
  })
  it('formate en m:ss', () => {
    expect(formatClock(90)).toBe('1:30')
    expect(formatClock(5)).toBe('0:05')
    expect(formatClock(600)).toBe('10:00')
  })
})
