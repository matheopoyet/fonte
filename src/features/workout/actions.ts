import { db, newId, now } from '../../db/db'
import type { WorkSet, Workout, WorkoutExercise } from '../../db/types'
import { totalVolume } from '../../lib/calc'
import { matchNextWorkSet } from './match'

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position

// IndexedDB n'indexe pas `null` : on cherche la séance en cours en partant de la plus récente.
export const findActiveWorkout = () =>
  db.workouts.orderBy('startedAt').reverse().filter((w) => w.endedAt === null).first()

/** Démarre une séance vide. S'il en existe déjà une en cours, la renvoie (jamais deux en parallèle). */
export function startWorkout(): Promise<string> {
  return db.transaction('rw', db.workouts, async () => {
    const existing = await findActiveWorkout()
    if (existing) return existing.id
    const stamp = now()
    const day = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
    const id = newId()
    await db.workouts.add({ id, updatedAt: stamp, name: `Séance du ${day}`, startedAt: stamp, endedAt: null, routineId: null, notes: '' })
    return id
  })
}

/**
 * Séries validées de la dernière séance terminée contenant cet exercice (pour préremplir et comparer).
 * `before` : ne regarde que les séances commencées avant cette date (pour éditer une séance passée).
 */
export async function lastSets(exerciseId: string, before?: string): Promise<WorkSet[]> {
  const wes = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray()
  const workouts = await db.workouts.bulkGet(wes.map((e) => e.workoutId))
  let best: { we: WorkoutExercise; startedAt: string } | null = null
  wes.forEach((we, i) => {
    const w = workouts[i]
    if (w && w.endedAt !== null && (!before || w.startedAt < before) && (!best || w.startedAt > best.startedAt)) best = { we, startedAt: w.startedAt }
  })
  if (!best) return []
  const sets = await db.sets.where('workoutExerciseId').equals((best as { we: WorkoutExercise }).we.id).toArray()
  return sets.filter((s) => s.doneAt !== null).sort(byPosition)
}

function newSet(workoutExerciseId: string, position: number, from: WorkSet | null, type: WorkSet['type'], doneAt: string | null = null): WorkSet {
  return {
    id: newId(), updatedAt: now(), workoutExerciseId, position, type,
    weightKg: from?.weightKg ?? null, reps: from?.reps ?? null,
    durationS: from?.durationS ?? null, distanceM: from?.distanceM ?? null,
    rpe: null, doneAt,
  }
}

/** Ajoute des exercices en fin de séance, avec autant de séries que la dernière fois, déjà remplies. */
export async function addExercises(workoutId: string, exerciseIds: string[], pastWorkout?: Workout): Promise<void> {
  // Séance passée : on compare à la séance d'avant, et les séries ajoutées comptent tout de suite.
  const previous = await Promise.all(exerciseIds.map((id) => lastSets(id, pastWorkout?.startedAt)))
  const doneAt = pastWorkout?.endedAt ?? null
  await db.transaction('rw', db.workoutExercises, db.sets, async () => {
    const existing = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
    let position = existing.reduce((max, e) => Math.max(max, e.position), -1) + 1
    for (const [i, exerciseId] of exerciseIds.entries()) {
      const id = newId()
      await db.workoutExercises.add({
        id, updatedAt: now(), workoutId, exerciseId, position: position++, supersetGroup: null, restSeconds: null, notes: '',
      })
      const prev = previous[i]
      const sets = prev.length ? prev.map((p, k) => newSet(id, k, p, p.type, doneAt)) : [newSet(id, 0, null, 'normal', doneAt)]
      await db.sets.bulkAdd(sets)
    }
  })
}

/** Nouvelle série : la correspondante de la dernière séance si elle existe, sinon copie de la dernière saisie. */
export async function addSet(workoutExerciseId: string, previous: WorkSet[], doneAt: string | null = null): Promise<void> {
  const current = (await db.sets.where('workoutExerciseId').equals(workoutExerciseId).toArray()).sort(byPosition)
  const matching = matchNextWorkSet(previous, current)
  const last = current[current.length - 1] ?? null
  const position = (last?.position ?? -1) + 1
  await db.sets.add(matching ? newSet(workoutExerciseId, position, matching, matching.type, doneAt) : newSet(workoutExerciseId, position, last, 'normal', doneAt))
}

export const updateSet = (id: string, patch: Partial<WorkSet>) => db.sets.update(id, { ...patch, updatedAt: now() })

export const updateWorkoutExercise = (id: string, patch: Partial<WorkoutExercise>) =>
  db.workoutExercises.update(id, { ...patch, updatedAt: now() })

export const updateWorkout = (id: string, patch: { name?: string; notes?: string }) =>
  db.workouts.update(id, { ...patch, updatedAt: now() })

/** Supprime une série ; renvoie la fonction qui la remet (pour « Annuler »). */
export async function removeSet(id: string): Promise<() => Promise<void>> {
  const set = await db.sets.get(id)
  await db.sets.delete(id)
  return async () => { if (set) await db.sets.put(set) }
}

/** Supprime un exercice et ses séries ; renvoie la fonction qui les remet. */
export async function removeExercise(id: string): Promise<() => Promise<void>> {
  const we = await db.workoutExercises.get(id)
  const sets = await db.sets.where('workoutExerciseId').equals(id).toArray()
  await db.transaction('rw', db.workoutExercises, db.sets, async () => {
    await db.sets.bulkDelete(sets.map((s) => s.id))
    await db.workoutExercises.delete(id)
  })
  return async () => {
    if (!we) return
    await db.transaction('rw', db.workoutExercises, db.sets, async () => {
      await db.workoutExercises.put(we)
      await db.sets.bulkPut(sets)
    })
  }
}

async function sortedExercises(workoutId: string) {
  return (await db.workoutExercises.where('workoutId').equals(workoutId).toArray()).sort(byPosition)
}

/** Échange la position d'un exercice avec son voisin. */
export async function moveExercise(workoutId: string, id: string, dir: -1 | 1): Promise<void> {
  const list = await sortedExercises(workoutId)
  const i = list.findIndex((e) => e.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return
  await db.transaction('rw', db.workoutExercises, async () => {
    await updateWorkoutExercise(list[i].id, { position: list[j].position })
    await updateWorkoutExercise(list[j].id, { position: list[i].position })
  })
}

/** Lie l'exercice au suivant en superset, ou délie s'ils le sont déjà. */
export async function toggleSuperset(workoutId: string, id: string): Promise<void> {
  const list = await sortedExercises(workoutId)
  const i = list.findIndex((e) => e.id === id)
  const cur = list[i]
  const next = list[i + 1]
  if (!cur || !next) return
  await db.transaction('rw', db.workoutExercises, async () => {
    if (cur.supersetGroup !== null && cur.supersetGroup === next.supersetGroup) {
      await updateWorkoutExercise(cur.id, { supersetGroup: null })
      // Un groupe d'un seul exercice n'a pas de sens : on le dissout.
      const rest = list.filter((e) => e.id !== cur.id && e.supersetGroup === next.supersetGroup)
      if (rest.length < 2) for (const e of rest) await updateWorkoutExercise(e.id, { supersetGroup: null })
    } else {
      const group = cur.supersetGroup ?? next.supersetGroup ?? list.reduce((m, e) => Math.max(m, e.supersetGroup ?? 0), 0) + 1
      await updateWorkoutExercise(cur.id, { supersetGroup: group })
      await updateWorkoutExercise(next.id, { supersetGroup: group })
    }
  })
}

export interface WorkoutSummary {
  workoutId: string
  durationMs: number
  volume: number
  sets: number
  exercises: number
}

/** Termine la séance : les séries non validées (préremplies mais jamais faites) sont retirées. */
export function finishWorkout(workoutId: string): Promise<WorkoutSummary> {
  return db.transaction('rw', db.workouts, db.workoutExercises, db.sets, async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout) throw new Error('Séance introuvable')
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
    const all = await db.sets.where('workoutExerciseId').anyOf(wes.map((e) => e.id)).toArray()
    await db.sets.bulkDelete(all.filter((s) => s.doneAt === null).map((s) => s.id))
    const kept = all.filter((s) => s.doneAt !== null)
    const keptExercises = new Set(kept.map((s) => s.workoutExerciseId))
    await db.workoutExercises.bulkDelete(wes.filter((e) => !keptExercises.has(e.id)).map((e) => e.id))
    const endedAt = now()
    await db.workouts.update(workoutId, { endedAt, updatedAt: endedAt })
    return {
      workoutId,
      durationMs: Date.parse(endedAt) - Date.parse(workout.startedAt),
      volume: totalVolume(kept),
      sets: kept.filter((s) => s.type !== 'warmup').length,
      exercises: keptExercises.size,
    }
  })
}

/** Abandonne : supprime la séance en cours et tout ce qu'elle contient. */
export function abandonWorkout(workoutId: string): Promise<void> {
  return db.transaction('rw', db.workouts, db.workoutExercises, db.sets, db.heartRates, async () => {
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
    await db.sets.where('workoutExerciseId').anyOf(wes.map((e) => e.id)).delete()
    await db.workoutExercises.bulkDelete(wes.map((e) => e.id))
    await db.heartRates.where('workoutId').equals(workoutId).delete()
    await db.workouts.delete(workoutId)
  })
}

/** Supprime une séance terminée ; renvoie la fonction qui la remet entière (pour « Annuler »). */
export async function deleteWorkout(workoutId: string): Promise<() => Promise<void>> {
  const workout = await db.workouts.get(workoutId)
  const wes = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
  const sets = await db.sets.where('workoutExerciseId').anyOf(wes.map((e) => e.id)).toArray()
  const heart = await db.heartRates.where('workoutId').equals(workoutId).toArray()
  await db.transaction('rw', db.workouts, db.workoutExercises, db.sets, db.heartRates, async () => {
    await db.sets.bulkDelete(sets.map((s) => s.id))
    await db.workoutExercises.bulkDelete(wes.map((e) => e.id))
    await db.heartRates.bulkDelete(heart.map((h) => h.id))
    await db.workouts.delete(workoutId)
  })
  return async () => {
    if (!workout) return
    await db.transaction('rw', db.workouts, db.workoutExercises, db.sets, db.heartRates, async () => {
      await db.workouts.put(workout)
      await db.workoutExercises.bulkPut(wes)
      await db.sets.bulkPut(sets)
      await db.heartRates.bulkPut(heart)
    })
  }
}
