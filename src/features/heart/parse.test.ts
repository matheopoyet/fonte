import { describe, expect, it } from 'vitest'
import { parseHeartRate } from './parse'

const view = (...bytes: number[]) => new DataView(new Uint8Array(bytes).buffer)

describe('décodage Heart Rate Measurement (0x2A37)', () => {
  it('fréquence sur 1 octet', () => {
    expect(parseHeartRate(view(0x00, 72))).toBe(72)
  })
  it('fréquence sur 2 octets (little-endian) : 0x0096 = 150', () => {
    expect(parseHeartRate(view(0x01, 0x96, 0x00))).toBe(150)
  })
  it('ignore l\'énergie dépensée et les intervalles RR qui suivent', () => {
    // drapeaux 0x18 = énergie + RR ; fréquence 64 ; énergie 2 octets ; un intervalle RR de 2 octets
    expect(parseHeartRate(view(0x18, 64, 0x10, 0x00, 0x20, 0x03))).toBe(64)
  })
  it('contact avec la peau détecté : mesure valide', () => {
    expect(parseHeartRate(view(0b0000_0110, 88))).toBe(88)
  })
  it('capteur qui signale ne pas toucher la peau : mesure écartée', () => {
    expect(parseHeartRate(view(0b0000_0100, 88))).toBeNull()
  })
  it('contact non géré par le capteur : la mesure est gardée', () => {
    expect(parseHeartRate(view(0b0000_0000, 88))).toBe(88)
  })
  it.each([
    ['trame vide', []],
    ['un seul octet', [0x00]],
    ['16 bits tronqué', [0x01, 0x96]],
    ['0 bpm', [0x00, 0]],
    ['19 bpm (trop bas)', [0x00, 19]],
    ['251 bpm (trop haut)', [0x00, 251]],
    ['300 bpm sur 2 octets', [0x01, 0x2c, 0x01]],
  ])('refuse : %s', (_label, bytes) => {
    expect(parseHeartRate(view(...(bytes as number[])))).toBeNull()
  })
  it('limites acceptées : 20 et 250 bpm', () => {
    expect(parseHeartRate(view(0x00, 20))).toBe(20)
    expect(parseHeartRate(view(0x00, 250))).toBe(250)
  })
})
