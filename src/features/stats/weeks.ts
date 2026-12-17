// Calculs par semaine. Tout se fait en heure locale (une séance à 23 h 30 compte pour le jour où on l'a faite).

export type WeekStart = 'monday' | 'sunday' | 'saturday'
const DAY_INDEX: Record<WeekStart, number> = { sunday: 0, monday: 1, saturday: 6 }

/** Minuit local du premier jour de la semaine contenant `d`. */
export function startOfWeek(d: Date, weekStart: WeekStart): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - ((x.getDay() - DAY_INDEX[weekStart] + 7) % 7))
  return x
}

export function addWeeks(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + 7 * n)
  return x
}

export interface WeekCount { start: Date; count: number }

/** Nombre de séances par semaine entre `from` et `to` ; les semaines sans séance sont incluses (barre à zéro). */
export function sessionsPerWeek(dates: Date[], from: Date, to: Date, weekStart: WeekStart): WeekCount[] {
  const counts = new Map<number, number>()
  for (const d of dates) {
    const key = startOfWeek(d, weekStart).getTime()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const weeks: WeekCount[] = []
  const last = startOfWeek(to, weekStart).getTime()
  for (let w = startOfWeek(from, weekStart); w.getTime() <= last; w = addWeeks(w, 1)) {
    weeks.push({ start: w, count: counts.get(w.getTime()) ?? 0 })
  }
  return weeks
}

/**
 * Série de semaines consécutives avec au moins une séance, jusqu'à la semaine en cours.
 * Tant que la semaine en cours est vide, la série n'est pas rompue : elle s'arrête à la semaine précédente.
 */
export function weekStreak(dates: Date[], now: Date, weekStart: WeekStart): number {
  const active = new Set(dates.map((d) => startOfWeek(d, weekStart).getTime()))
  let cursor = startOfWeek(now, weekStart)
  if (!active.has(cursor.getTime())) cursor = addWeeks(cursor, -1)
  let streak = 0
  while (active.has(cursor.getTime())) {
    streak++
    cursor = addWeeks(cursor, -1)
  }
  return streak
}
