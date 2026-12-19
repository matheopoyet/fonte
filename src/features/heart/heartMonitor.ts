// Connexion à un capteur cardiaque Bluetooth (Web Bluetooth, profil standard « heart_rate »).
//
// - Fonctionne avec toute ceinture ou montre qui diffuse sa fréquence cardiaque au format standard.
// - Une valeur moyenne est enregistrée par tranche de 5 s, rattachée à la séance en cours.
// - Si la liaison tombe, on réessaie tout seul (1 s, 2 s, 4 s… jusqu'à 30 s) tant que la séance n'est pas terminée.
// - Les dépendances (Bluetooth, enregistrement, horloge) sont injectées : le comportement se teste sans appareil.
import { parseHeartRate } from './parse'
import { SAMPLE_EVERY_S } from './heartMath'

// Types minimaux de Web Bluetooth (non fournis par TypeScript).
interface GattCharacteristic extends EventTarget {
  value?: DataView
  startNotifications(): Promise<unknown>
}
interface GattServer { getPrimaryService(service: string): Promise<{ getCharacteristic(c: string): Promise<GattCharacteristic> }> }
export interface BluetoothDeviceLike extends EventTarget {
  name?: string
  gatt?: { connect(): Promise<GattServer>; disconnect(): void }
}
export interface BluetoothLike {
  requestDevice(options: { filters: { services: string[] }[] }): Promise<BluetoothDeviceLike>
}

export type HeartStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting'
export interface HeartState {
  status: HeartStatus
  /** Dernière fréquence reçue ; null si aucune depuis 10 s (capteur mal placé, hors de portée…). */
  bpm: number | null
  deviceName: string | null
  error: string | null
}
const INITIAL: HeartState = { status: 'idle', bpm: null, deviceName: null, error: null }

export interface HeartDeps {
  bluetooth: () => BluetoothLike | undefined
  save: (workoutId: string, t: number, bpm: number) => Promise<void>
  now: () => number
}

/** Séance à laquelle rattacher les mesures. */
export interface HeartTarget { workoutId: string; startedAtMs: number }

const STALE_MS = 10_000
const MAX_RETRY_DELAY_MS = 30_000

const MSG = {
  unsupported: "Ce navigateur ne gère pas le Bluetooth. Utilisez Chrome ou Edge (Android ou ordinateur).",
  denied: "Bluetooth refusé. Autorisez-le pour ce site dans les réglages de Chrome, puis réessayez.",
  noHeartService: "Cet appareil ne diffuse pas de fréquence cardiaque. Sur une montre, activez la diffusion de la fréquence cardiaque.",
  failed: "Connexion impossible. Vérifiez que la diffusion de la fréquence cardiaque est activée et que le capteur n'est pas déjà connecté à une autre appli.",
  save: "Une mesure n'a pas pu être enregistrée.",
}

const errName = (e: unknown) => (e instanceof Error ? e.name : '')

export function createHeartMonitor(deps: HeartDeps) {
  let state: HeartState = INITIAL
  const listeners = new Set<() => void>()
  const set = (patch: Partial<HeartState>) => {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
  }

  let target: HeartTarget | null = null
  let device: BluetoothDeviceLike | null = null
  let characteristic: GattCharacteristic | null = null
  let stopped = true
  let tick: ReturnType<typeof setInterval> | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let retries = 0
  let lastReadingAt = 0
  /** Lectures de la séance, regroupées par tranche de 5 s : numéro de tranche → somme et nombre. */
  const buckets = new Map<number, { sum: number; n: number }>()
  let saving: Promise<void> = Promise.resolve()

  const bucketOf = (atMs: number) => Math.max(0, Math.floor((atMs - target!.startedAtMs) / (SAMPLE_EVERY_S * 1000)))

  /** Enregistre les tranches terminées (toutes si `all`), dans l'ordre, une écriture à la fois. */
  function flush(all: boolean): void {
    if (!target) return
    const current = bucketOf(deps.now())
    const { workoutId } = target
    for (const idx of [...buckets.keys()].sort((a, b) => a - b)) {
      if (!all && idx >= current) break
      const { sum, n } = buckets.get(idx)!
      buckets.delete(idx)
      const bpm = Math.round(sum / n)
      saving = saving.then(() => deps.save(workoutId, idx * SAMPLE_EVERY_S, bpm)).catch(() => set({ error: MSG.save }))
    }
  }

  function onValue(ev: Event): void {
    const view = (ev.target as { value?: DataView } | null)?.value
    const bpm = view ? parseHeartRate(view) : null
    if (bpm === null || !target) return
    const at = deps.now()
    lastReadingAt = at
    const idx = bucketOf(at)
    const b = buckets.get(idx)
    if (b) { b.sum += bpm; b.n++ } else buckets.set(idx, { sum: bpm, n: 1 })
    set({ bpm })
  }

  function detachCharacteristic(): void {
    characteristic?.removeEventListener('characteristicvaluechanged', onValue)
    characteristic = null
  }

  /** Ouvre la liaison et s'abonne aux mesures (première connexion comme reconnexion). */
  async function open(): Promise<void> {
    const server = await device!.gatt!.connect()
    const service = await server.getPrimaryService('heart_rate')
    const ch = await service.getCharacteristic('heart_rate_measurement')
    ch.addEventListener('characteristicvaluechanged', onValue)
    try { await ch.startNotifications() } catch (e) { ch.removeEventListener('characteristicvaluechanged', onValue); throw e }
    characteristic = ch
  }

  function onDisconnected(): void {
    if (stopped) return
    detachCharacteristic()
    retries = 0
    set({ status: 'reconnecting', bpm: null })
    scheduleRetry()
  }

  function scheduleRetry(): void {
    const delay = Math.min(MAX_RETRY_DELAY_MS, 1000 * 2 ** retries)
    retryTimer = setTimeout(async () => {
      retryTimer = null
      if (stopped) return
      try {
        await open()
        if (stopped) { detachCharacteristic(); return }
        retries = 0
        set({ status: 'connected', error: null })
      } catch {
        retries++
        if (!stopped) scheduleRetry()
      }
    }, delay)
  }

  function startTick(): void {
    tick = setInterval(() => {
      if (state.bpm !== null && deps.now() - lastReadingAt > STALE_MS) set({ bpm: null })
      flush(false)
    }, 1000)
  }

  function explain(e: unknown): string {
    switch (errName(e)) {
      case 'SecurityError': case 'NotAllowedError': return MSG.denied
      case 'NotFoundError': return MSG.noHeartService
      default: return MSG.failed
    }
  }

  /** À appeler depuis un geste de l'utilisateur (touche d'un bouton) : le navigateur l'exige pour ouvrir la liste des appareils. */
  async function connect(next: HeartTarget): Promise<void> {
    if (state.status !== 'idle') return
    const bluetooth = deps.bluetooth()
    if (!bluetooth) { set({ error: MSG.unsupported }); return }
    stopped = false
    target = next
    buckets.clear()
    set({ status: 'connecting', bpm: null, deviceName: null, error: null })

    try {
      device = await bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] })
    } catch (e) {
      // Liste fermée sans choisir un appareil : ce n'est pas une erreur.
      reset(errName(e) === 'NotFoundError' ? null : explain(e))
      return
    }
    if (stopped) return
    device.addEventListener('gattserverdisconnected', onDisconnected)
    set({ deviceName: device.name || 'Capteur cardiaque' })
    try {
      await open()
    } catch (e) {
      const message = explain(e)
      try { device?.gatt?.disconnect() } catch { /* déjà déconnecté */ }
      reset(message)
      return
    }
    if (stopped) { detachCharacteristic(); return }
    lastReadingAt = deps.now()
    startTick()
    set({ status: 'connected' })
  }

  /** Remet tout à zéro sans enregistrer (échec de connexion). */
  function reset(error: string | null): void {
    stopped = true
    if (tick) clearInterval(tick)
    if (retryTimer) clearTimeout(retryTimer)
    tick = retryTimer = null
    device?.removeEventListener('gattserverdisconnected', onDisconnected)
    detachCharacteristic()
    device = null
    target = null
    buckets.clear()
    set({ ...INITIAL, error })
  }

  /** Termine : enregistre ce qui reste, coupe la liaison. À appeler avant de terminer ou d'abandonner la séance. */
  async function stop(): Promise<void> {
    if (state.status === 'idle') { if (state.error) set({ error: null }); return }
    stopped = true
    if (tick) clearInterval(tick)
    if (retryTimer) clearTimeout(retryTimer)
    tick = retryTimer = null
    flush(true)
    device?.removeEventListener('gattserverdisconnected', onDisconnected)
    detachCharacteristic()
    try { device?.gatt?.disconnect() } catch { /* déjà déconnecté */ }
    device = null
    target = null
    set({ ...INITIAL })
    await saving
  }

  return {
    connect,
    stop,
    isSupported: () => deps.bluetooth() !== undefined,
    getState: () => state,
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } },
    clearError: () => set({ error: null }),
  }
}

export type HeartMonitor = ReturnType<typeof createHeartMonitor>
