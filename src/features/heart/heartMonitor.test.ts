import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHeartMonitor, type BluetoothLike } from './heartMonitor'

class FakeChar extends EventTarget {
  value?: DataView
  startNotifications = vi.fn(async () => undefined)
  emit(bpm: number, flags = 0) {
    this.value = new DataView(new Uint8Array([flags, bpm]).buffer)
    this.dispatchEvent(new Event('characteristicvaluechanged'))
  }
}
class FakeDevice extends EventTarget {
  name = 'Capteur test'
  char = new FakeChar()
  getCharacteristic = vi.fn(async () => this.char)
  getPrimaryService = vi.fn(async () => ({ getCharacteristic: this.getCharacteristic }))
  connect = vi.fn(async () => ({ getPrimaryService: this.getPrimaryService }))
  disconnect = vi.fn()
  gatt = { connect: this.connect, disconnect: this.disconnect }
  drop() { this.dispatchEvent(new Event('gattserverdisconnected')) }
}
const fail = (name: string) => Object.assign(new Error(name), { name })

function setup(opts: { bluetooth?: boolean } = {}) {
  const device = new FakeDevice()
  const requestDevice = vi.fn(async () => device)
  const saves: [string, number, number][] = []
  const save = vi.fn(async (w: string, t: number, bpm: number) => { saves.push([w, t, bpm]) })
  const bluetooth = { requestDevice } as unknown as BluetoothLike
  const monitor = createHeartMonitor({
    bluetooth: () => (opts.bluetooth === false ? undefined : bluetooth),
    save,
    now: () => Date.now(),
  })
  const target = { workoutId: 'w1', startedAtMs: Date.now() }
  return { monitor, device, requestDevice, saves, save, target }
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-06-01T10:00:00Z')) })
afterEach(() => { vi.useRealTimers() })

describe('capteur cardiaque : connexion', () => {
  it('se connecte et affiche la fréquence reçue', async () => {
    const { monitor, device, target } = setup()
    await monitor.connect(target)
    expect(monitor.getState()).toMatchObject({ status: 'connected', deviceName: 'Capteur test', bpm: null, error: null })
    device.char.emit(128)
    expect(monitor.getState().bpm).toBe(128)
    await monitor.stop()
  })

  it("demande bien un appareil qui diffuse le service « heart_rate »", async () => {
    const { monitor, requestDevice, device, target } = setup()
    await monitor.connect(target)
    expect(requestDevice).toHaveBeenCalledWith({ filters: [{ services: ['heart_rate'] }] })
    expect(device.getPrimaryService).toHaveBeenCalledWith('heart_rate')
    expect(device.getCharacteristic).toHaveBeenCalledWith('heart_rate_measurement')
    await monitor.stop()
  })

  it('une seconde demande pendant une connexion est ignorée', async () => {
    const { monitor, requestDevice, target } = setup()
    await monitor.connect(target)
    await monitor.connect(target)
    expect(requestDevice).toHaveBeenCalledTimes(1)
    await monitor.stop()
  })

  it('liste fermée sans choisir : retour au repos, sans message d\'erreur', async () => {
    const { monitor, requestDevice, target } = setup()
    requestDevice.mockRejectedValueOnce(fail('NotFoundError'))
    await monitor.connect(target)
    expect(monitor.getState()).toMatchObject({ status: 'idle', error: null })
  })

  it('Bluetooth indisponible : message clair, rien ne démarre', async () => {
    const { monitor, target } = setup({ bluetooth: false })
    expect(monitor.isSupported()).toBe(false)
    await monitor.connect(target)
    expect(monitor.getState().status).toBe('idle')
    expect(monitor.getState().error).toMatch(/ne gère pas le Bluetooth/)
  })

  it('appareil sans fréquence cardiaque : message clair et liaison coupée', async () => {
    const { monitor, device, target } = setup()
    device.getPrimaryService.mockRejectedValueOnce(fail('NotFoundError'))
    await monitor.connect(target)
    expect(monitor.getState()).toMatchObject({ status: 'idle' })
    expect(monitor.getState().error).toMatch(/ne diffuse pas de fréquence cardiaque/)
    expect(device.disconnect).toHaveBeenCalled()
  })

  it('échec de liaison : message avec la marche à suivre', async () => {
    const { monitor, device, target } = setup()
    device.connect.mockRejectedValueOnce(fail('NetworkError'))
    await monitor.connect(target)
    expect(monitor.getState().status).toBe('idle')
    expect(monitor.getState().error).toMatch(/Connexion impossible/)
  })

  it('Bluetooth bloqué par l\'utilisateur : message dédié', async () => {
    const { monitor, requestDevice, target } = setup()
    requestDevice.mockRejectedValueOnce(fail('SecurityError'))
    await monitor.connect(target)
    expect(monitor.getState().error).toMatch(/Bluetooth refusé/)
  })

  it('on peut réessayer après une erreur', async () => {
    const { monitor, requestDevice, target } = setup()
    requestDevice.mockRejectedValueOnce(fail('SecurityError'))
    await monitor.connect(target)
    await monitor.connect(target)
    expect(monitor.getState()).toMatchObject({ status: 'connected', error: null })
    await monitor.stop()
  })
})

describe('capteur cardiaque : enregistrement', () => {
  it('enregistre la moyenne de chaque tranche de 5 s, avec le temps depuis le début de la séance', async () => {
    const { monitor, device, saves, target } = setup()
    await monitor.connect(target)
    device.char.emit(100)
    await vi.advanceTimersByTimeAsync(2000)
    device.char.emit(110) // tranche 0 (0 à 5 s) : (100 + 110) / 2 = 105
    await vi.advanceTimersByTimeAsync(4000) // t = 6 s
    device.char.emit(130) // tranche 1
    await vi.advanceTimersByTimeAsync(5000) // t = 11 s : tranches 0 et 1 terminées
    expect(saves).toEqual([['w1', 0, 105], ['w1', 5, 130]])
    await monitor.stop()
  })

  it('une tranche en cours n\'est pas encore enregistrée', async () => {
    const { monitor, device, saves, target } = setup()
    await monitor.connect(target)
    await vi.advanceTimersByTimeAsync(1000)
    device.char.emit(90)
    await vi.advanceTimersByTimeAsync(2000)
    expect(saves).toEqual([])
    await monitor.stop()
  })

  it('« stop » enregistre la tranche en cours, coupe la liaison et remet à zéro', async () => {
    const { monitor, device, saves, target } = setup()
    await monitor.connect(target)
    await vi.advanceTimersByTimeAsync(7000)
    device.char.emit(120) // tranche 1, jamais terminée
    await monitor.stop()
    expect(saves).toEqual([['w1', 5, 120]])
    expect(device.disconnect).toHaveBeenCalled()
    expect(monitor.getState()).toMatchObject({ status: 'idle', bpm: null, deviceName: null })
    // plus aucune mesure prise en compte après l'arrêt
    device.char.emit(150)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(saves).toHaveLength(1)
  })

  it('début tardif : le temps est compté depuis le début de la séance, pas de la connexion', async () => {
    const { monitor, device, saves } = setup()
    const startedAtMs = Date.now() - 600_000 // séance commencée il y a 10 min
    await monitor.connect({ workoutId: 'w1', startedAtMs })
    device.char.emit(95)
    await monitor.stop()
    expect(saves).toEqual([['w1', 600, 95]])
  })

  it('mesures non fiables (capteur sans contact, valeur absurde) : ignorées', async () => {
    const { monitor, device, saves, target } = setup()
    await monitor.connect(target)
    device.char.emit(80, 0b0000_0100) // contact perdu
    device.char.emit(255) // hors limites
    expect(monitor.getState().bpm).toBeNull()
    await monitor.stop()
    expect(saves).toEqual([])
  })

  it('sans mesure depuis 10 s, la fréquence affichée disparaît', async () => {
    const { monitor, device, target } = setup()
    await monitor.connect(target)
    device.char.emit(120)
    await vi.advanceTimersByTimeAsync(9000)
    expect(monitor.getState().bpm).toBe(120)
    await vi.advanceTimersByTimeAsync(2000)
    expect(monitor.getState().bpm).toBeNull()
    await monitor.stop()
  })

  it('un échec d\'enregistrement est signalé sans arrêter la suite', async () => {
    const { monitor, device, save, saves, target } = setup()
    save.mockRejectedValueOnce(new Error('disque plein'))
    await monitor.connect(target)
    device.char.emit(100)
    await vi.advanceTimersByTimeAsync(6000)
    expect(monitor.getState().error).toMatch(/pas pu être enregistrée/)
    device.char.emit(110)
    await monitor.stop()
    expect(saves).toEqual([['w1', 5, 110]])
  })
})

describe('capteur cardiaque : liaison perdue', () => {
  it('se reconnecte tout seul et reprend les mesures', async () => {
    const { monitor, device, target } = setup()
    await monitor.connect(target)
    device.char.emit(120)
    device.drop()
    expect(monitor.getState()).toMatchObject({ status: 'reconnecting', bpm: null })
    await vi.advanceTimersByTimeAsync(1000)
    expect(monitor.getState().status).toBe('connected')
    device.char.emit(125)
    expect(monitor.getState().bpm).toBe(125)
    await monitor.stop()
  })

  it('réessaie avec des délais croissants (1 s, 2 s, 4 s) tant que ça échoue', async () => {
    const { monitor, device, target } = setup()
    await monitor.connect(target)
    device.connect.mockClear()
    device.connect.mockRejectedValueOnce(fail('NetworkError')).mockRejectedValueOnce(fail('NetworkError'))
    device.drop()
    await vi.advanceTimersByTimeAsync(1000)
    expect(device.connect).toHaveBeenCalledTimes(1)
    expect(monitor.getState().status).toBe('reconnecting')
    await vi.advanceTimersByTimeAsync(2000)
    expect(device.connect).toHaveBeenCalledTimes(2)
    expect(monitor.getState().status).toBe('reconnecting')
    await vi.advanceTimersByTimeAsync(4000)
    expect(device.connect).toHaveBeenCalledTimes(3)
    expect(monitor.getState().status).toBe('connected')
    await monitor.stop()
  })

  it('« stop » pendant la reconnexion annule les nouvelles tentatives', async () => {
    const { monitor, device, target } = setup()
    await monitor.connect(target)
    device.connect.mockClear()
    device.drop()
    await monitor.stop()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(device.connect).not.toHaveBeenCalled()
    expect(monitor.getState().status).toBe('idle')
  })

  it('la coupure volontaire (stop) ne déclenche pas de reconnexion', async () => {
    const { monitor, device, target } = setup()
    await monitor.connect(target)
    device.connect.mockClear()
    await monitor.stop()
    device.drop()
    await vi.advanceTimersByTimeAsync(5000)
    expect(device.connect).not.toHaveBeenCalled()
  })
})
