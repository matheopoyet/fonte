// Calculs sur les mesures cardiaques d'une séance. Fonctions pures, sans base ni Bluetooth.

/** [secondes depuis le début de la séance, battements par minute] */
export type Sample = [number, number]

/** Une valeur moyenne est enregistrée par tranche de 5 secondes. */
export const SAMPLE_EVERY_S = 5
/** Au-delà de cet écart sans mesure (capteur déconnecté), la courbe est coupée au lieu de relier les points. */
export const MAX_GAP_S = 30

/** Ajoute un échantillon en gardant l'ordre chronologique ; une même seconde est remplacée par la dernière valeur. */
export function appendSample(samples: Sample[], t: number, bpm: number): Sample[] {
  const last = samples[samples.length - 1]
  if (!last || t > last[0]) return [...samples, [t, bpm]]
  if (t === last[0]) return [...samples.slice(0, -1), [t, bpm]]
  // Échantillon en retard (rare) : on le replace à sa place.
  return [...samples.filter((s) => s[0] !== t), [t, bpm] as Sample].sort((a, b) => a[0] - b[0])
}

export interface HeartSummary {
  avg: number
  max: number
  min: number
  /** Nombre de tranches de 5 s mesurées. */
  count: number
}

/** Moyenne, maximum et minimum ; null s'il n'y a aucune mesure. La moyenne est celle des tranches de 5 s (donc pondérée par le temps mesuré). */
export function summarizeHeart(samples: Sample[]): HeartSummary | null {
  if (samples.length === 0) return null
  let sum = 0
  let max = -Infinity
  let min = Infinity
  for (const [, bpm] of samples) {
    sum += bpm
    if (bpm > max) max = bpm
    if (bpm < min) min = bpm
  }
  return { avg: Math.round(sum / samples.length), max, min, count: samples.length }
}

/** Découpe en tronçons continus : un trou de plus de `maxGapS` secondes ouvre un nouveau tronçon. */
export function segments(samples: Sample[], maxGapS = MAX_GAP_S): Sample[][] {
  const out: Sample[][] = []
  for (const s of samples) {
    const cur = out[out.length - 1]
    if (cur && s[0] - cur[cur.length - 1][0] <= maxGapS) cur.push(s)
    else out.push([s])
  }
  return out
}

/** Bornes de l'axe vertical : arrondies à la dizaine, avec un peu d'air autour des extrêmes. */
export function yRange(summary: HeartSummary): { lo: number; hi: number } {
  return { lo: Math.floor((summary.min - 5) / 10) * 10, hi: Math.ceil((summary.max + 5) / 10) * 10 }
}
