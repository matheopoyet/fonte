// Cas connus, calculés à la main : si l'un d'eux casse, un chiffre affiché à l'écran serait faux.
import { describe, expect, it } from 'vitest'
import type { WorkSet } from '../db/types'
import { computeRecords, describeRecord, findRecords } from '../features/records/records'
import { estimate1RM, totalVolume } from './calc'
import { formatNumber, formatSet, parseNum } from './format'
import { fmtWeight, round2, toDisplay, toKg } from './units'

let n = 0
const set = (weightKg: number | null, reps: number | null, p: Partial<WorkSet> = {}): WorkSet => ({
  id: `s${++n}`, updatedAt: '', workoutExerciseId: 'we', position: n, type: 'normal', weightKg, reps,
  durationS: null, distanceM: null, rpe: null, doneAt: '2026-01-01T10:00:00Z', ...p,
})
const warmup = (w: number, r: number) => set(w, r, { type: 'warmup' })

describe('1RM estimé : valeurs de référence', () => {
  it.each([
    // poids, reps, Epley = p(1 + r/30), Brzycki = 36p / (37 − r)
    [60, 12, 84, 86.4],
    [140, 3, 154, 148.235],
    [100, 2, 106.667, 102.857],
    [50, 20, 83.333, 105.882],
  ])('%d kg × %d → Epley %f, Brzycki %f', (w, r, epley, brzycki) => {
    expect(estimate1RM(w, r, 'epley')).toBeCloseTo(epley, 2)
    expect(estimate1RM(w, r, 'brzycki')).toBeCloseTo(brzycki, 2)
  })
  it('1 répétition : le 1RM est le poids soulevé, avec les deux formules', () => {
    expect(estimate1RM(125, 1, 'epley')).toBe(125)
    expect(estimate1RM(125, 1, 'brzycki')).toBe(125)
  })
})

describe('volume : valeurs de référence', () => {
  it('décimales : 3 × (62,5 × 8) = 1 500 et 22,5 × 12 = 270', () => {
    expect(totalVolume([set(62.5, 8), set(62.5, 8), set(62.5, 8)])).toBe(1500)
    expect(totalVolume([set(22.5, 12)])).toBe(270)
  })
  it('séance type : échauffement exclu, série non validée exclue, drop set compté', () => {
    const session = [warmup(60, 10), set(100, 5), set(100, 5), set(90, 8), set(100, 5, { doneAt: null }), set(70, 10, { type: 'drop' })]
    expect(totalVolume(session)).toBe(500 + 500 + 720 + 700)
  })
})

describe('unités : valeurs de référence', () => {
  it('100 kg = 220,46 lb ; 45 lb = 20,41 kg ; 135 lb = 61,23 kg ; 225 lb = 102,06 kg', () => {
    expect(round2(toDisplay(100, 'lb'))).toBe(220.46)
    expect(round2(toKg(45, 'lb'))).toBe(20.41)
    expect(round2(toKg(135, 'lb'))).toBe(61.23)
    expect(round2(toKg(225, 'lb'))).toBe(102.06)
  })
  it('une valeur saisie en lb se réaffiche à l\'identique après stockage en kg', () => {
    for (const lb of [45, 95, 135, 187.5, 225, 315, 12.5]) expect(round2(toDisplay(toKg(lb, 'lb'), 'lb'))).toBe(lb)
  })
  it('affichage : « 62,5 kg », « 137,8 lb »', () => {
    expect(fmtWeight(62.5, 'kg')).toBe('62,5 kg')
    expect(fmtWeight(62.5, 'lb')).toBe('137,8 lb')
  })
})

describe('saisie et affichage', () => {
  it('parseNum accepte virgule et point, refuse le reste', () => {
    expect(parseNum('82,5')).toBe(82.5)
    expect(parseNum(' 82.5 ')).toBe(82.5)
    expect(parseNum('0')).toBe(0)
    for (const bad of ['', '  ', 'abc', '-5', '8 2', '8,2,1']) expect(parseNum(bad)).toBeNull()
  })
  it('formatNumber : séparateur français, 2 décimales au plus', () => {
    expect(formatNumber(1234.5).replace(/\s/g, ' ')).toBe('1 234,5')
    expect(formatNumber(0.333333)).toBe('0,33')
  })
  it('formatSet selon le type d\'exercice', () => {
    expect(formatSet(set(80, 8), 'weight_reps')).toBe('80 × 8')
    expect(formatSet(set(80, 8), 'weight_reps', 'lb')).toBe('176,37 × 8')
    expect(formatSet(set(null, 12), 'bodyweight_weighted')).toBe('PC × 12')
    expect(formatSet(set(10, 8), 'bodyweight_weighted')).toBe('+10 × 8')
    expect(formatSet(set(null, 15), 'reps_only')).toBe('× 15')
    expect(formatSet(set(null, null, { durationS: 60 }), 'duration')).toBe('60 s')
  })
})

describe('scénario complet : trois séances de squat (Epley), records calculés à la main', () => {
  // Séance 1 : 60×10 (échauffement), 100×5, 100×5          → poids max 100 · 1RM 116,67 · volume 1 000
  // Séance 2 : 100×6, 105×3                                 → 100×6 bat « 5 reps à 100 » et le 1RM (120) ; 105 bat le poids max ; volume 915 < 1 000
  // Séance 3 : 125×1                                        → poids max 125 ; 1RM = 125 (1 répétition) ; volume 125
  const s1 = [warmup(60, 10), set(100, 5), set(100, 5)]
  const s2 = [set(100, 6), set(105, 3)]
  const s3 = [set(125, 1)]

  it('records après la séance 1', () => {
    const r = computeRecords([s1], 'epley')
    expect(r.maxWeight).toBe(100)
    expect(r.best1RM).toBeCloseTo(116.667, 2)
    expect(r.maxVolume).toBe(1000)
    expect(r.repsAtWeight.get(100)).toBe(5)
    expect(r.repsAtWeight.has(60)).toBe(false) // l'échauffement ne compte pas
  })
  it('la première séance ne bat aucun record (elle fixe la référence)', () => {
    expect(findRecords(computeRecords([], 'epley'), s1, 'epley').session).toEqual([])
  })
  it('séance 2 : 3 records, pas de record de volume', () => {
    const found = findRecords(computeRecords([s1], 'epley'), s2, 'epley')
    const byKind = Object.fromEntries(found.session.map((h) => [h.kind, h]))
    expect(byKind.weight).toMatchObject({ value: 105, previous: 100 })
    expect(byKind.repsAtWeight).toMatchObject({ value: 6, previous: 5, weightKg: 100 })
    expect(byKind.oneRm.value).toBeCloseTo(120, 5)
    expect(byKind.oneRm.previous).toBeCloseTo(116.667, 2)
    expect(byKind.volume).toBeUndefined()
  })
  it('séance 3 : 125 × 1 → poids max 125 et 1RM 125 (pas 129,2)', () => {
    const found = findRecords(computeRecords([s1, s2], 'epley'), s3, 'epley')
    expect(found.session.find((h) => h.kind === 'weight')).toMatchObject({ value: 125, previous: 105 })
    expect(found.session.find((h) => h.kind === 'oneRm')).toMatchObject({ value: 125 })
  })
  it('les mêmes records se lisent en livres', () => {
    const found = findRecords(computeRecords([s1], 'epley'), s2, 'epley')
    const w = found.session.find((h) => h.kind === 'weight')!
    expect(describeRecord(w, 'kg')).toBe('Poids max : 105 kg (avant : 100)')
    expect(describeRecord(w, 'lb')).toBe('Poids max : 231,5 lb (avant : 220,5)')
  })
  it('avec Brzycki, le 1RM de la séance 1 est 112,5', () => {
    expect(computeRecords([s1], 'brzycki').best1RM).toBeCloseTo(112.5, 5)
  })
})
