import { useSetting } from '../db/settings'
import type { Unit } from './units'

export const UNIT_KEY = 'unit'

/** Unité d'affichage des poids choisie dans les réglages. */
export const useUnit = () => useSetting<Unit>(UNIT_KEY, 'kg')
