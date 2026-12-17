import { useEffect } from 'react'

/**
 * Garde l'écran allumé tant que `active` est vrai (séance en cours).
 * Le navigateur relâche le verrou quand l'onglet passe en arrière-plan : on le redemande au retour.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false

    const acquire = async () => {
      try {
        const l = await navigator.wakeLock.request('screen')
        if (cancelled) void l.release()
        else lock = l
      } catch { /* refusé (économiseur de batterie, onglet caché) : on réessaiera au retour */ }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') void acquire() }

    void acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release()
    }
  }, [active])
}
