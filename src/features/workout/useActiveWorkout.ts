import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { findActiveWorkout } from './actions'

/** Séance en cours : undefined pendant le chargement, null s'il n'y en a pas. */
export const useActiveWorkout = () => useLiveQuery(async () => (await findActiveWorkout()) ?? null, [])

/** Millisecondes écoulées depuis `since`, rafraîchies chaque seconde. */
export function useElapsed(since: string): number {
  const [nowMs, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return nowMs - Date.parse(since)
}
