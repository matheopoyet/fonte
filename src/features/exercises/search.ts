import type { Exercise } from '../../db/types'

/** Minuscules sans accents : « Développé » et « dev » se rencontrent. */
export const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const words = (s: string) => normalize(s).split(/[^a-z0-9]+/).filter(Boolean)

/**
 * Filtre et classe les exercices. Chaque mot tapé doit commencer un mot du nom (« dev cou » trouve
 * « Développé couché »). Classement : le premier mot tapé tombe tôt dans le nom, puis nom court, puis ordre alphabétique.
 */
export function searchExercises(list: Exercise[], query: string, muscle: string | null): Exercise[] {
  const tokens = words(query)
  const scored: { e: Exercise; score: number }[] = []
  for (const e of list) {
    if (muscle && e.primaryMuscle !== muscle) continue
    let score = 0
    if (tokens.length) {
      const nameWords = words(e.name)
      const positions = tokens.map((t) => nameWords.findIndex((w) => w.startsWith(t)))
      if (positions.includes(-1)) continue
      score = positions[0]
    }
    scored.push({ e, score })
  }
  return scored
    .sort((a, b) => a.score - b.score || a.e.name.length - b.e.name.length || a.e.name.localeCompare(b.e.name, 'fr'))
    .map((s) => s.e)
}
