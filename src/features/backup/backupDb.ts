import { db, now } from '../../db/db'
import { setSetting } from '../../db/settings'
import { buildBackup, parseBackup, setsToCsv, TABLE_NAMES, type BackupData, type BackupFile } from './backup'

export const LAST_EXPORT_KEY = 'lastExportAt'

export async function readAll(): Promise<BackupData> {
  const [exercises, routines, routineExercises, workouts, workoutExercises, sets, bodyMeasures, settings] = await Promise.all(
    TABLE_NAMES.map((t) => db.table(t).toArray()),
  )
  return { exercises, routines, routineExercises, workouts, workoutExercises, sets, bodyMeasures, settings } as BackupData
}

export async function exportBackup(): Promise<{ file: BackupFile; text: string }> {
  const file = buildBackup(await readAll(), now())
  return { file, text: JSON.stringify(file) }
}

export async function exportCsv(): Promise<string> {
  return setsToCsv(await readAll())
}

/**
 * Remplace TOUTES les données par celles de la sauvegarde, en une seule transaction :
 * si quelque chose échoue, rien n'est modifié. Un minuteur de repos en cours est abandonné.
 */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const t of TABLE_NAMES) await db.table(t).clear()
    for (const t of TABLE_NAMES) await db.table(t).bulkPut(backup.data[t])
    await db.settings.put({ key: LAST_EXPORT_KEY, value: backup.exportedAt })
  })
}

/** Aller-retour complet export → lecture → comparaison : prouve que la sauvegarde actuelle se relit sans perte. */
export async function verifyRoundTrip(): Promise<{ ok: boolean; detail: string }> {
  const { text } = await exportBackup()
  const parsed = parseBackup(text)
  if (!parsed.ok) return { ok: false, detail: parsed.error }
  const live = await readAll()
  const wanted = buildBackup(live, parsed.backup.exportedAt).data
  for (const t of TABLE_NAMES) {
    if (JSON.stringify(parsed.backup.data[t]) !== JSON.stringify(wanted[t])) return { ok: false, detail: `Écart dans « ${t} ».` }
  }
  return { ok: true, detail: `${TABLE_NAMES.reduce((n, t) => n + parsed.backup.data[t].length, 0)} lignes relues à l'identique.` }
}

export const markExported = (at: string) => setSetting(LAST_EXPORT_KEY, at)
