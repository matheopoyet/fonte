import { db } from '../../db/db'
import { clearSetting, setSetting } from '../../db/settings'
import { adjustTimer, DEFAULT_REST_SECONDS, type RestTimer } from './restMath'

export const TIMER_KEY = 'restTimer'
export const DEFAULT_REST_KEY = 'defaultRestSeconds'

// --- Son -------------------------------------------------------------------------------------
// Les navigateurs n'autorisent le son qu'après un geste de l'utilisateur : unlockAudio() est
// appelé dans le clic de validation d'une série. Le bip de fin est PROGRAMMÉ à l'avance dans
// le moteur audio (et non déclenché par un timer JS), ce qui le fait sonner même si la page est
// ralentie écran éteint, tant que le navigateur garde le son actif.
let ctx: AudioContext | null = null
let beeps: OscillatorNode[] = []
let scheduledFor: number | null = null

export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch { /* pas de son disponible : la vibration et l'affichage suffisent */ }
}

function cancelBeeps(): void {
  for (const o of beeps) { try { o.stop() } catch { /* déjà arrêté */ } }
  beeps = []
  scheduledFor = null
}

/** Trois bips courts, le premier dans `delayS` secondes. */
function scheduleBeeps(delayS: number): void {
  if (!ctx) return
  for (let k = 0; k < 3; k++) {
    const start = ctx.currentTime + delayS + k * 0.3
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.4, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2)
    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.25)
    beeps.push(osc)
  }
}

function programBeeps(endsAt: number): void {
  cancelBeeps()
  const delay = (endsAt - Date.now()) / 1000
  if (ctx && delay > 0) {
    scheduleBeeps(delay)
    scheduledFor = endsAt
  }
}

/** Appelé une fois à la fin : vibration, et bip de secours si le bip programmé n'a pas pu sonner. */
export function signalRestEnd(endsAt: number): void {
  try { navigator.vibrate?.([250, 120, 250, 120, 500]) } catch { /* vibration refusée */ }
  const programmed = scheduledFor === endsAt && ctx?.state === 'running'
  if (!programmed && ctx?.state === 'running') scheduleBeeps(0)
  scheduledFor = null
}

// --- État du minuteur (persistant : survit au rechargement) -----------------------------------
export async function startRest(seconds: number): Promise<void> {
  const timer: RestTimer = { endsAt: Date.now() + seconds * 1000, totalS: seconds }
  await setSetting(TIMER_KEY, timer)
  programBeeps(timer.endsAt)
}

/** Lance le repos d'un exercice : sa durée propre, sinon la durée par défaut des réglages. */
export async function startRestFor(restSeconds: number | null): Promise<void> {
  const fallback = (await db.settings.get(DEFAULT_REST_KEY))?.value as number | undefined
  await startRest(restSeconds ?? fallback ?? DEFAULT_REST_SECONDS)
}

export async function adjustRest(deltaS: number): Promise<void> {
  const current = (await db.settings.get(TIMER_KEY))?.value as RestTimer | undefined
  if (!current) return
  const next = adjustTimer(current, deltaS, Date.now())
  await setSetting(TIMER_KEY, next)
  programBeeps(next.endsAt)
}

export async function stopRest(): Promise<void> {
  cancelBeeps()
  await clearSetting(TIMER_KEY)
}
