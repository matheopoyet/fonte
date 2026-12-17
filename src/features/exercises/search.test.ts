import { describe, expect, it } from 'vitest'
import type { Exercise } from '../../db/types'
import catalog from './catalog.json'
import { EQUIPMENT, INPUT_TYPES, MUSCLES } from './labels'
import { searchExercises } from './search'
import { slug } from './seed'

const ex = (name: string, primaryMuscle = 'Pectoraux'): Exercise => ({
  id: name, updatedAt: '', name, primaryMuscle, secondaryMuscles: [], equipment: 'Barre',
  inputType: 'weight_reps', isCustom: false, archived: false,
})
const all = catalog.map((c) => ex(c.name, c.primaryMuscle))
const names = (q: string, m: string | null = null) => searchExercises(all, q, m).map((e) => e.name)

describe('recherche', () => {
  it('trouve « Développé couché » en trois lettres, en premier', () => {
    expect(names('dev')[0]).toBe('Développé couché')
    expect(names('dev')).toContain('Développé militaire')
  })
  it('ignore accents et majuscules', () => {
    expect(names('ÉCARTÉ')).toEqual(names('ecarte'))
    expect(names('ecarte').length).toBe(2)
  })
  it('combine plusieurs mots, dans n\'importe quel ordre', () => {
    expect(names('cou dev')).toContain('Développé couché')
    expect(names('dev cou haltères')).toEqual(['Développé couché haltères'])
  })
  it('ne cherche qu\'en début de mot', () => {
    expect(names('ouche')).toEqual([])
  })
  it('filtre par muscle, avec ou sans texte', () => {
    expect(names('', 'Cardio').sort()).toEqual(['Corde à sauter', 'Course à pied', 'Rameur', 'Vélo'])
    expect(names('curl', 'Avant-bras')).toEqual(['Curl poignets'])
  })
  it('sans filtre, renvoie tout', () => {
    expect(names('').length).toBe(catalog.length)
  })
})

describe('catalogue de départ', () => {
  it('a des noms uniques et des ids uniques', () => {
    expect(new Set(catalog.map((c) => slug(c.name))).size).toBe(catalog.length)
  })
  it('n\'utilise que des valeurs connues', () => {
    const types = INPUT_TYPES.map((t) => t.value as string)
    for (const c of catalog) {
      expect(MUSCLES, c.name).toContain(c.primaryMuscle)
      for (const m of c.secondaryMuscles) expect(MUSCLES, c.name).toContain(m)
      expect(EQUIPMENT, c.name).toContain(c.equipment)
      expect(types, c.name).toContain(c.inputType)
    }
  })
})
