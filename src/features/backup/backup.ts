// Format de sauvegarde, validation et CSV. Aucune dépendance à la base : tout est testable seul.
import type {
  BodyMeasure, Exercise, HeartRecord, Routine, RoutineExercise, Setting, WorkSet, Workout, WorkoutExercise,
} from '../../db/types'

export const BACKUP_APP = 'fonte'
/**
 * Numéro de format : à incrémenter si la structure change (un ancien fichier reste lisible, un plus récent est refusé).
 * 1 : version d'origine. 2 : ajout de la table `heartRates` (absente d'un fichier de format 1 : lue comme vide).
 */
export const BACKUP_FORMAT = 2
/** Tables qui peuvent manquer dans un ancien fichier. */
const OPTIONAL_TABLES: readonly string[] = ['heartRates']

/** Réglages propres à l'appareil : jamais sauvegardés. */
export const DEVICE_SETTINGS = ['restTimer', 'lastExportAt', 'reminderSnoozedUntil'] as const

export interface BackupData {
  exercises: Exercise[]
  routines: Routine[]
  routineExercises: RoutineExercise[]
  workouts: Workout[]
  workoutExercises: WorkoutExercise[]
  sets: WorkSet[]
  bodyMeasures: BodyMeasure[]
  settings: Setting[]
  heartRates: HeartRecord[]
}
export type TableName = keyof BackupData
export const TABLE_NAMES: TableName[] = [
  'exercises', 'routines', 'routineExercises', 'workouts', 'workoutExercises', 'sets', 'bodyMeasures', 'settings', 'heartRates',
]

export interface BackupFile {
  app: typeof BACKUP_APP
  format: number
  exportedAt: string
  data: BackupData
}

export function buildBackup(data: BackupData, exportedAt: string): BackupFile {
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    exportedAt,
    data: { ...data, settings: data.settings.filter((s) => !(DEVICE_SETTINGS as readonly string[]).includes(s.key)) },
  }
}

export type ParseResult =
  | { ok: true; backup: BackupFile; warnings: string[] }
  | { ok: false; error: string }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNumOrNull = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v))
const DATE = /^\d{4}-\d{2}-\d{2}$/
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isSamples = (v: unknown): boolean =>
  Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]) && p[0] >= 0 && p[1] > 0)

/** Contrôle minimal d'une ligne, table par table. Renvoie le défaut trouvé, ou null. */
function rowProblem(table: TableName, r: Record<string, unknown>): string | null {
  if (table === 'settings') return isStr(r.key) && 'value' in r ? null : 'réglage sans clé'
  if (!isStr(r.id) || r.id === '') return 'identifiant manquant'
  switch (table) {
    case 'exercises': return isStr(r.name) && isStr(r.primaryMuscle) && isStr(r.inputType) ? null : 'exercice incomplet'
    case 'routines': return isStr(r.name) ? null : 'routine sans nom'
    case 'routineExercises': return isStr(r.routineId) && isStr(r.exerciseId) ? null : 'exercice de routine incomplet'
    case 'workouts': return isStr(r.startedAt) && !Number.isNaN(Date.parse(r.startedAt)) && (r.endedAt === null || isStr(r.endedAt)) ? null : 'séance sans date valide'
    case 'workoutExercises': return isStr(r.workoutId) && isStr(r.exerciseId) ? null : 'exercice de séance incomplet'
    case 'sets': return isStr(r.workoutExerciseId) && isStr(r.type) && isNumOrNull(r.weightKg) && isNumOrNull(r.reps) ? null : 'série incomplète'
    case 'bodyMeasures': return isStr(r.date) && DATE.test(r.date) && isNumOrNull(r.weightKg) ? null : 'mesure de poids invalide'
    case 'heartRates': return isStr(r.workoutId) && isSamples(r.samples) ? null : 'mesures cardiaques invalides'
  }
}

/**
 * Lit le texte d'un fichier de sauvegarde. Refuse ce qui n'est pas une sauvegarde Fonte lisible ;
 * écarte (avec un avertissement) les lignes dont la séance, la routine ou l'exercice de séance parent n'existe plus.
 */
export function parseBackup(text: string): ParseResult {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return { ok: false, error: "Ce fichier n'est pas un JSON lisible." } }
  if (!isObj(raw) || raw.app !== BACKUP_APP) return { ok: false, error: "Ce fichier n'est pas une sauvegarde Fonte." }
  if (typeof raw.format !== 'number' || raw.format < 1) return { ok: false, error: 'Format de sauvegarde inconnu.' }
  if (raw.format > BACKUP_FORMAT) return { ok: false, error: "Cette sauvegarde vient d'une version plus récente de Fonte : mettez l'appli à jour." }
  if (!isStr(raw.exportedAt) || Number.isNaN(Date.parse(raw.exportedAt))) return { ok: false, error: "Date d'export manquante." }
  if (!isObj(raw.data)) return { ok: false, error: 'Aucune donnée dans ce fichier.' }

  const data = {} as BackupData
  for (const t of TABLE_NAMES) {
    let rows = (raw.data as Record<string, unknown>)[t]
    if (rows === undefined && OPTIONAL_TABLES.includes(t)) rows = [] // fichier d'avant l'ajout de cette table
    if (!Array.isArray(rows)) return { ok: false, error: `Table « ${t} » absente du fichier.` }
    for (const r of rows) {
      const problem = isObj(r) ? rowProblem(t, r) : 'ligne illisible'
      if (problem) return { ok: false, error: `Table « ${t} » : ${problem}.` }
    }
    ;(data as unknown as Record<string, unknown[]>)[t] = rows
  }
  for (const t of TABLE_NAMES) {
    if (t === 'settings') continue
    const ids = data[t].map((r) => (r as { id: string }).id)
    if (new Set(ids).size !== ids.length) return { ok: false, error: `Table « ${t} » : identifiants en double.` }
  }
  const dates = data.bodyMeasures.map((m) => m.date)
  if (new Set(dates).size !== dates.length) return { ok: false, error: 'Deux mesures de poids portent la même date.' }
  const heartOwners = data.heartRates.map((h) => h.workoutId)
  if (new Set(heartOwners).size !== heartOwners.length) return { ok: false, error: 'Deux séries de mesures cardiaques portent sur la même séance.' }

  // Lignes orphelines (parent absent) : on les écarte pour ne pas importer des données invisibles.
  const warnings: string[] = []
  const keep = <T>(rows: T[], ok: (r: T) => boolean, label: string): T[] => {
    const kept = rows.filter(ok)
    if (kept.length < rows.length) warnings.push(`${rows.length - kept.length} ${label} sans parent ignoré(e)s`)
    return kept
  }
  const routineIds = new Set(data.routines.map((r) => r.id))
  const workoutIds = new Set(data.workouts.map((w) => w.id))
  data.routineExercises = keep(data.routineExercises, (r) => routineIds.has(r.routineId), 'exercice(s) de routine')
  data.workoutExercises = keep(data.workoutExercises, (e) => workoutIds.has(e.workoutId), 'exercice(s) de séance')
  const weIds = new Set(data.workoutExercises.map((e) => e.id))
  data.sets = keep(data.sets, (s) => weIds.has(s.workoutExerciseId), 'série(s)')
  data.heartRates = keep(data.heartRates, (h) => workoutIds.has(h.workoutId), 'mesure(s) cardiaque(s)')
  data.settings = data.settings.filter((s) => !(DEVICE_SETTINGS as readonly string[]).includes(s.key))

  return { ok: true, backup: { app: BACKUP_APP, format: raw.format, exportedAt: raw.exportedAt, data }, warnings }
}

/** Ce que contient une sauvegarde, pour l'afficher avant de la restaurer. */
export function summarize(d: BackupData) {
  return {
    workouts: d.workouts.filter((w) => w.endedAt !== null).length,
    sets: d.sets.length,
    routines: d.routines.length,
    customExercises: d.exercises.filter((e) => e.isCustom).length,
    bodyMeasures: d.bodyMeasures.length,
    heartWorkouts: d.heartRates.length,
  }
}

// ---------- CSV ----------

const csvCell = (v: string | number | null): string => {
  if (v === null) return ''
  if (typeof v === 'number') return String(v).replace('.', ',') // virgule décimale : s'ouvre correctement dans Excel en français
  return /[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export const CSV_HEADER = [
  'Date', 'Heure', 'Séance', 'Exercice', 'Muscle', 'Ordre', 'Série', 'Type', 'Poids (kg)', 'Répétitions',
  'Durée (s)', 'Distance (m)', 'RPE', 'Validée', 'Volume (kg)',
]

/** Une ligne par série, séances terminées uniquement, dans l'ordre chronologique. Séparateur « ; », BOM UTF-8. */
export function setsToCsv(d: BackupData): string {
  const exercises = new Map(d.exercises.map((e) => [e.id, e]))
  const workouts = new Map(d.workouts.filter((w) => w.endedAt !== null).map((w) => [w.id, w]))
  const wes = d.workoutExercises.filter((e) => workouts.has(e.workoutId))
  const weById = new Map(wes.map((e) => [e.id, e]))
  const lines: (string | number | null)[][] = []

  const sorted = [...d.sets]
    .filter((s) => weById.has(s.workoutExerciseId))
    .map((s) => ({ s, we: weById.get(s.workoutExerciseId)!, w: workouts.get(weById.get(s.workoutExerciseId)!.workoutId)! }))
    .sort((a, b) => a.w.startedAt.localeCompare(b.w.startedAt) || a.we.position - b.we.position || a.s.position - b.s.position)

  for (const { s, we, w } of sorted) {
    const ex = exercises.get(we.exerciseId)
    const start = new Date(w.startedAt)
    const p = (n: number) => String(n).padStart(2, '0')
    const counted = s.type !== 'warmup' && s.doneAt !== null
    lines.push([
      `${start.getFullYear()}-${p(start.getMonth() + 1)}-${p(start.getDate())}`,
      `${p(start.getHours())}:${p(start.getMinutes())}`,
      w.name, ex?.name ?? '(exercice supprimé)', ex?.primaryMuscle ?? '',
      we.position + 1, s.position + 1, s.type, s.weightKg, s.reps, s.durationS, s.distanceM, s.rpe,
      s.doneAt !== null ? 'oui' : 'non',
      counted ? (s.weightKg ?? 0) * (s.reps ?? 0) : 0,
    ])
  }
  return '﻿' + [CSV_HEADER, ...lines].map((l) => l.map(csvCell).join(';')).join('\r\n') + '\r\n'
}

// ---------- Rappel d'export ----------

export const REMINDER_AFTER_DAYS = 14
export const REMINDER_FIRST_AFTER_WORKOUTS = 3
export const SNOOZE_DAYS = 3
const DAY = 86_400_000

/**
 * Faut-il rappeler d'exporter ? Seulement s'il y a des données non sauvegardées.
 * Jamais exporté : dès 3 séances. Sinon : 14 jours après le dernier export, s'il y a eu des séances depuis.
 */
export function reminderText(opts: {
  lastExportAt: string | null
  snoozedUntil: string | null
  workoutEndDates: string[]
  now: Date
}): string | null {
  const { lastExportAt, snoozedUntil, workoutEndDates, now } = opts
  if (snoozedUntil && Date.parse(snoozedUntil) > now.getTime()) return null
  if (lastExportAt === null) {
    return workoutEndDates.length >= REMINDER_FIRST_AFTER_WORKOUTS
      ? `Vous avez ${workoutEndDates.length} séances et aucune sauvegarde. Exportez-les pour ne rien perdre.`
      : null
  }
  const last = Date.parse(lastExportAt)
  const since = workoutEndDates.filter((d) => Date.parse(d) > last).length
  const days = Math.floor((now.getTime() - last) / DAY)
  if (since === 0 || days < REMINDER_AFTER_DAYS) return null
  return `${since} séance${since > 1 ? 's' : ''} depuis la dernière sauvegarde, il y a ${days} jours.`
}
