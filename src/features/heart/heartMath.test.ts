import { describe, expect, it } from 'vitest'
import { appendSample, segments, summarizeHeart, yRange, type Sample } from './heartMath'

describe('appendSample', () => {
  it('ajoute à la suite', () => {
    expect(appendSample([[0, 100]], 5, 110)).toEqual([[0, 100], [5, 110]])
  })
  it('liste vide', () => {
    expect(appendSample([], 0, 90)).toEqual([[0, 90]])
  })
  it('même seconde : la dernière valeur remplace', () => {
    expect(appendSample([[0, 100], [5, 110]], 5, 115)).toEqual([[0, 100], [5, 115]])
  })
  it('échantillon en retard : replacé dans l\'ordre', () => {
    expect(appendSample([[0, 100], [10, 120]], 5, 110)).toEqual([[0, 100], [5, 110], [10, 120]])
  })
  it('ne modifie pas la liste d\'origine', () => {
    const src: Sample[] = [[0, 100]]
    appendSample(src, 5, 110)
    expect(src).toEqual([[0, 100]])
  })
})

describe('summarizeHeart', () => {
  it('aucune mesure : null', () => {
    expect(summarizeHeart([])).toBeNull()
  })
  it('un seul point', () => {
    expect(summarizeHeart([[0, 123]])).toEqual({ avg: 123, max: 123, min: 123, count: 1 })
  })
  it('moyenne, maximum, minimum : (100 + 120 + 140 + 160) / 4 = 130', () => {
    expect(summarizeHeart([[0, 100], [5, 120], [10, 140], [15, 160]])).toEqual({ avg: 130, max: 160, min: 100, count: 4 })
  })
  it('moyenne arrondie : (100 + 101 + 101) / 3 = 100,67 → 101', () => {
    expect(summarizeHeart([[0, 100], [5, 101], [10, 101]])?.avg).toBe(101)
  })
})

describe('segments', () => {
  it('une courbe continue reste en un morceau', () => {
    expect(segments([[0, 90], [5, 95], [10, 99]])).toHaveLength(1)
  })
  it('un trou de plus de 30 s coupe la courbe', () => {
    const s = segments([[0, 90], [5, 95], [60, 120], [65, 121]])
    expect(s).toEqual([[[0, 90], [5, 95]], [[60, 120], [65, 121]]])
  })
  it('un trou de exactement 30 s ne coupe pas', () => {
    expect(segments([[0, 90], [30, 95]])).toHaveLength(1)
  })
  it('aucune mesure : aucun morceau', () => {
    expect(segments([])).toEqual([])
  })
})

describe('yRange', () => {
  it('arrondi à la dizaine avec 5 bpm d\'air : 97..143 → 90..150', () => {
    expect(yRange({ avg: 120, min: 97, max: 143, count: 2 })).toEqual({ lo: 90, hi: 150 })
  })
  it('valeurs déjà rondes : 100..140 → 90..150', () => {
    expect(yRange({ avg: 120, min: 100, max: 140, count: 2 })).toEqual({ lo: 90, hi: 150 })
  })
})
