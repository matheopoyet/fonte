import { useSyncExternalStore } from 'react'
import { saveHeartSample } from './heartDb'
import { createHeartMonitor, type BluetoothLike } from './heartMonitor'

/** Le moniteur est unique pour toute l'appli : la liaison reste active quand on change d'écran pendant la séance. */
export const heartMonitor = createHeartMonitor({
  bluetooth: () => (navigator as unknown as { bluetooth?: BluetoothLike }).bluetooth,
  save: saveHeartSample,
  now: () => Date.now(),
})

export const useHeartState = () => useSyncExternalStore(heartMonitor.subscribe, heartMonitor.getState)
