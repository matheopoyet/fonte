// Calculs du minuteur, sans horloge ni navigateur : faciles à tester.
// Le minuteur stocke l'heure de FIN (pas un compte à rebours), donc il reste juste même si
// le navigateur ralentit les timers écran éteint ou si la page est rechargée.

export const DEFAULT_REST_SECONDS = 90
export const MIN_REST_SECONDS = 15
export const MAX_REST_SECONDS = 600
export const STEP_SECONDS = 15
/** Après la fin du repos, la barre « Repos terminé » reste affichée ce temps, puis disparaît. */
export const DONE_VISIBLE_MS = 8000

export interface RestTimer {
  endsAt: number // ms depuis 1970
  totalS: number // durée totale affichée, pour la barre de progression
}

export const remainingMs = (endsAt: number, now: number) => Math.max(0, endsAt - now)

/** Secondes à afficher : arrondies vers le haut (0:01 reste affiché jusqu'à la fin réelle). */
export const remainingSeconds = (endsAt: number, now: number) => Math.ceil(remainingMs(endsAt, now) / 1000)

/** Ajoute ou retire des secondes ; ne descend jamais sous « maintenant » (0 = terminé). */
export function adjustTimer(t: RestTimer, deltaS: number, now: number): RestTimer {
  return {
    endsAt: Math.max(now, t.endsAt + deltaS * 1000),
    totalS: Math.max(1, t.totalS + deltaS),
  }
}

/** Borne une durée de repos choisie par l'utilisateur. */
export const clampRest = (s: number) => Math.min(MAX_REST_SECONDS, Math.max(MIN_REST_SECONDS, s))

/** 90 → « 1:30 » */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
