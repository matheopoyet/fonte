// Décodage de la caractéristique Bluetooth standard « Heart Rate Measurement » (0x2A37).
// Tous les capteurs qui respectent le profil standard (ceintures, montres en mode diffusion) l'utilisent.
//
// Octet 0 : drapeaux
//   bit 0 : 0 = fréquence sur 1 octet, 1 = sur 2 octets (little-endian)
//   bit 1 : contact avec la peau détecté        bit 2 : le capteur sait détecter le contact
//   bit 3 : énergie dépensée présente (2 octets) bit 4 : intervalles RR présents
// Puis la fréquence, puis (ignorés ici) l'énergie et les intervalles RR.

const MIN_BPM = 20
const MAX_BPM = 250

/**
 * Fréquence cardiaque contenue dans une notification, ou null si la mesure n'est pas fiable :
 * trame trop courte, valeur hors de ce qu'un cœur peut faire, ou capteur qui signale qu'il ne touche pas la peau.
 */
export function parseHeartRate(view: DataView): number | null {
  if (view.byteLength < 2) return null
  const flags = view.getUint8(0)
  const is16bit = (flags & 0x01) !== 0
  if (is16bit && view.byteLength < 3) return null
  const contactSupported = (flags & 0x04) !== 0
  const contactDetected = (flags & 0x02) !== 0
  if (contactSupported && !contactDetected) return null
  const bpm = is16bit ? view.getUint16(1, true) : view.getUint8(1)
  return bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : null
}
