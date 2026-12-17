import { db, newId, now } from '../../db/db'
import type { Routine, RoutineExercise, WorkSet } from '../../db/types'
import { DEFAULT_REST_SECONDS } from '../rest/restMath'
import { DEFAULT_REST_KEY } from '../rest/restTimer'
import { lastSets } from '../workout/actions'
import { targetFromSets } from './derive'

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position

const defaultRest = async () => ((await db.settings.get(DEFAULT_REST_KEY))?.value as number | undefined) ?? DEFAULT_REST_SECONDS
const nextRoutinePosition = async () => (await db.routines.toArray()).reduce((m, r) => Math.max(m, r.position), -1) + 1

/** Crée une routine vide ; renvoie son id. */
export async function createRoutine(name = 'Nouvelle routine'): Promise<string> {
  const id = newId()
  await db.routines.add({ id, updatedAt: now(), name, position: await nextRoutinePosition(), notes: '' })
  return id
}

export const updateRoutine = (id: string, patch: Partial<Pick<Routine, 'name' | 'notes'>>) =>
  db.routines.update(id, { ...patch, updatedAt: now() })

export const updateRoutineExercise = (id: string, patch: Partial<RoutineExercise>) =>
  db.routineExercises.update(id, { ...patch, updatedAt: now() })

/** Ajoute des exercices à une routine avec des objectifs par défaut (3 × 8–12, repos par défaut). */
export async function addRoutineExercises(routineId: string, exerciseIds: string[]): Promise<void> {
  const rest = await defaultRest()
  await db.transaction('rw', db.routineExercises, async () => {
    const existing = await db.routineExercises.where('routineId').equals(routineId).toArray()
    let position = existing.reduce((m, e) => Math.max(m, e.position), -1) + 1
    for (const exerciseId of exerciseIds) {
      await db.routineExercises.add({
        id: newId(), updatedAt: now(), routineId, exerciseId, position: position++,
        targetSets: 3, repMin: 8, repMax: 12, restSeconds: rest,
      })
    }
  })
}

export async function removeRoutineExercise(id: string): Promise<() => Promise<void>> {
  const row = await db.routineExercises.get(id)
  await db.routineExercises.delete(id)
  return async () => { if (row) await db.routineExercises.put(row) }
}

export async function moveRoutineExercise(routineId: string, id: string, dir: -1 | 1): Promise<void> {
  const list = (await db.routineExercises.where('routineId').equals(routineId).toArray()).sort(byPosition)
  const i = list.findIndex((e) => e.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return
  await db.transaction('rw', db.routineExercises, async () => {
    await updateRoutineExercise(list[i].id, { position: list[j].position })
    await updateRoutineExercise(list[j].id, { position: list[i].position })
  })
}

export async function moveRoutine(id: string, dir: -1 | 1): Promise<void> {
  const list = (await db.routines.toArray()).sort(byPosition)
  const i = list.findIndex((r) => r.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return
  await db.transaction('rw', db.routines, async () => {
    await db.routines.update(list[i].id, { position: list[j].position, updatedAt: now() })
    await db.routines.update(list[j].id, { position: list[i].position, updatedAt: now() })
  })
}

export async function duplicateRoutine(id: string): Promise<string> {
  const routine = await db.routines.get(id)
  if (!routine) throw new Error('Routine introuvable')
  const items = await db.routineExercises.where('routineId').equals(id).toArray()
  const copyId = newId()
  await db.transaction('rw', db.routines, db.routineExercises, async () => {
    await db.routines.add({ ...routine, id: copyId, name: `${routine.name} (copie)`, position: await nextRoutinePosition(), updatedAt: now() })
    await db.routineExercises.bulkAdd(items.map((e) => ({ ...e, id: newId(), routineId: copyId, updatedAt: now() })))
  })
  return copyId
}

/** Supprime une routine (les séances déjà faites ne changent pas) ; renvoie la fonction qui la remet. */
export async function deleteRoutine(id: string): Promise<() => Promise<void>> {
  const routine = await db.routines.get(id)
  const items = await db.routineExercises.where('routineId').equals(id).toArray()
  await db.transaction('rw', db.routines, db.routineExercises, async () => {
    await db.routineExercises.bulkDelete(items.map((e) => e.id))
    await db.routines.delete(id)
  })
  return async () => {
    if (!routine) return
    await db.transaction('rw', db.routines, db.routineExercises, async () => {
      await db.routines.put(routine)
      await db.routineExercises.bulkPut(items)
    })
  }
}

/** Enregistre une séance terminée comme routine : mêmes exercices, séries visées et fourchette observées. */
export async function routineFromWorkout(workoutId: string): Promise<string> {
  const workout = await db.workouts.get(workoutId)
  if (!workout) throw new Error('Séance introuvable')
  const wes = (await db.workoutExercises.where('workoutId').equals(workoutId).toArray()).sort(byPosition)
  const sets = await db.sets.where('workoutExerciseId').anyOf(wes.map((e) => e.id)).toArray()
  const rest = await defaultRest()
  // Le nom automatique « Séance du jeudi… » n'a pas de sens pour une routine : on repart d'un nom neutre.
  const name = workout.name && !workout.name.startsWith('Séance du') ? workout.name : 'Nouvelle routine'
  const id = newId()
  await db.transaction('rw', db.routines, db.routineExercises, async () => {
    await db.routines.add({ id, updatedAt: now(), name, position: await nextRoutinePosition(), notes: '' })
    await db.routineExercises.bulkAdd(wes.map((we, i) => ({
      id: newId(), updatedAt: now(), routineId: id, exerciseId: we.exerciseId, position: i,
      ...targetFromSets(sets.filter((s) => s.workoutExerciseId === we.id)),
      restSeconds: we.restSeconds ?? rest,
    })))
  })
  return id
}

/** Démarre une séance depuis une routine : exercices, nombre de séries et repos de la routine, valeurs de la dernière fois. */
export async function startFromRoutine(routineId: string): Promise<string> {
  const routine = await db.routines.get(routineId)
  if (!routine) throw new Error('Routine introuvable')
  const items = (await db.routineExercises.where('routineId').equals(routineId).toArray()).sort(byPosition)
  const previous = await Promise.all(items.map((e) => lastSets(e.exerciseId)))

  return db.transaction('rw', db.workouts, db.workoutExercises, db.sets, async () => {
    const active = await db.workouts.orderBy('startedAt').reverse().filter((w) => w.endedAt === null).first()
    if (active) return active.id
    const stamp = now()
    const workoutId = newId()
    await db.workouts.add({ id: workoutId, updatedAt: stamp, name: routine.name, startedAt: stamp, endedAt: null, routineId, notes: '' })
    for (const [i, item] of items.entries()) {
      const weId = newId()
      await db.workoutExercises.add({
        id: weId, updatedAt: stamp, workoutId, exerciseId: item.exerciseId, position: i,
        supersetGroup: null, restSeconds: item.restSeconds, notes: '',
      })
      // Préremplissage depuis les séries de travail de la dernière séance ; la dernière sert de modèle au-delà.
      const work = previous[i].filter((s) => s.type !== 'warmup')
      const sets: WorkSet[] = Array.from({ length: item.targetSets }, (_, k) => {
        const from = work[k] ?? work[work.length - 1] ?? null
        return {
          id: newId(), updatedAt: stamp, workoutExerciseId: weId, position: k, type: 'normal' as const,
          weightKg: from?.weightKg ?? null, reps: from?.reps ?? null,
          durationS: from?.durationS ?? null, distanceM: from?.distanceM ?? null, rpe: null, doneAt: null,
        }
      })
      await db.sets.bulkAdd(sets)
    }
    return workoutId
  })
}
