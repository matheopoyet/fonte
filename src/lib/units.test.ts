import { describe, expect, it } from 'vitest'
import { fmtWeight, round2, toDisplay, toKg } from './units'

describe('unités', () => {
  it('kg : aucune conversion', () => {
    expect(toDisplay(80, 'kg')).toBe(80)
    expect(toKg(80, 'kg')).toBe(80)
  })
  it('100 kg = 220,46 lb, et retour', () => {
    expect(toDisplay(100, 'lb')).toBeCloseTo(220.46, 2)
    expect(toKg(220.462262185, 'lb')).toBeCloseTo(100, 6)
  })
  it('un aller-retour saisie → stockage → affichage garde la valeur saisie (135 lb)', () => {
    expect(round2(toDisplay(toKg(135, 'lb'), 'lb'))).toBe(135)
    expect(round2(toDisplay(toKg(45.5, 'lb'), 'lb'))).toBe(45.5)
  })
  it('formate avec l\'unité choisie', () => {
    expect(fmtWeight(62.5, 'kg')).toBe('62,5 kg')
    expect(fmtWeight(100, 'lb')).toBe('220,5 lb')
    expect(fmtWeight(1500, 'kg', 0).replace(/\s/g, ' ')).toBe('1 500 kg')
  })
})
