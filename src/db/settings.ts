import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'

/** Lit un réglage en direct ; `fallback` tant qu'il n'a jamais été enregistré. */
export function useSetting<T>(key: string, fallback: T): T {
  const row = useLiveQuery(() => db.settings.get(key), [key])
  return row ? (row.value as T) : fallback
}

export const setSetting = (key: string, value: unknown) => db.settings.put({ key, value })
export const clearSetting = (key: string) => db.settings.delete(key)
