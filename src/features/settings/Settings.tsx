import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Segmented } from '../../app/Segmented'
import { Sheet } from '../../app/Sheet'
import { db } from '../../db/db'
import { BackupSection } from '../backup/BackupSection'
import { seedExercises } from '../exercises/seed'
import { setSetting, useSetting } from '../../db/settings'
import type { OneRmFormula } from '../../lib/calc'
import type { Unit } from '../../lib/units'
import { UNIT_KEY } from '../../lib/useUnit'
import { THEME_KEY, type Theme } from '../../lib/useTheme'
import { WEEK_START_KEY } from '../../lib/useWeekStart'
import { clampRest, DEFAULT_REST_SECONDS, formatClock, STEP_SECONDS } from '../rest/restMath'
import { DEFAULT_REST_KEY } from '../rest/restTimer'
import type { WeekStart } from '../stats/weeks'

const TABLES = [
  ['exercises', 'Exercices'], ['routines', 'Routines'], ['workouts', 'Séances'],
  ['sets', 'Séries'], ['bodyMeasures', 'Mesures de poids'],
] as const

export function Settings() {
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [online, setOnline] = useState(navigator.onLine)
  const [erasing, setErasing] = useState(false)
  const defaultRest = useSetting(DEFAULT_REST_KEY, DEFAULT_REST_SECONDS)
  const unit = useSetting<Unit>(UNIT_KEY, 'kg')
  const theme = useSetting<Theme>(THEME_KEY, 'auto')
  const weekStart = useSetting<WeekStart>(WEEK_START_KEY, 'monday')
  const formula = useSetting<OneRmFormula>('oneRmFormula', 'epley')

  // Compteurs lus en direct dans IndexedDB : prouve que la base locale fonctionne.
  const counts = useLiveQuery(
    async () => Object.fromEntries(await Promise.all(TABLES.map(async ([t]) => [t, await db[t].count()]))),
    [],
  )

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted)
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])

  return (
    <>
      <h2>Affichage</h2>
      <div className="setting">
        <span>Thème</span>
        <Segmented<Theme> label="Thème" value={theme} onChange={(v) => setSetting(THEME_KEY, v)}
          options={[{ value: 'auto', label: 'Auto' }, { value: 'light', label: 'Clair' }, { value: 'dark', label: 'Sombre' }]} />
      </div>
      <div className="setting">
        <span>Unité de poids</span>
        <Segmented<Unit> label="Unité de poids" value={unit} onChange={(v) => setSetting(UNIT_KEY, v)}
          options={[{ value: 'kg', label: 'Kilogrammes' }, { value: 'lb', label: 'Livres' }]} />
        <small className="hint">Les poids restent enregistrés en kg : changer d'unité ne modifie aucune donnée.</small>
      </div>
      <div className="setting">
        <span>La semaine commence le</span>
        <Segmented<WeekStart> label="Premier jour de la semaine" value={weekStart} onChange={(v) => setSetting(WEEK_START_KEY, v)}
          options={[{ value: 'monday', label: 'Lundi' }, { value: 'sunday', label: 'Dimanche' }, { value: 'saturday', label: 'Samedi' }]} />
      </div>

      <h2>Entraînement</h2>
      <div className="setting">
        <span>Formule du 1RM estimé</span>
        <Segmented<OneRmFormula> label="Formule du 1RM" value={formula} onChange={(v) => setSetting('oneRmFormula', v)}
          options={[{ value: 'epley', label: 'Epley' }, { value: 'brzycki', label: 'Brzycki' }]} />
        <small className="hint">Epley : poids × (1 + répétitions / 30). Brzycki : poids × 36 / (37 − répétitions). Changer de formule recalcule les records.</small>
      </div>
      <div className="setting row-setting">
        <span>Repos par défaut</span>
        <div className="stepper">
          <button aria-label="Moins 15 secondes" onClick={() => setSetting(DEFAULT_REST_KEY, clampRest(defaultRest - STEP_SECONDS))}>−15</button>
          <b>{formatClock(defaultRest)}</b>
          <button aria-label="Plus 15 secondes" onClick={() => setSetting(DEFAULT_REST_KEY, clampRest(defaultRest + STEP_SECONDS))}>+15</button>
        </div>
      </div>

      <h2>État de l'appli</h2>
      <ul className="list">
        <li><span>Réseau</span><b>{online ? 'en ligne' : 'hors ligne'}</b></li>
        <li><span>Stockage protégé</span><b>{persisted === null ? '…' : persisted ? 'oui' : 'non demandé / refusé'}</b></li>
      </ul>
      <h2>Base locale</h2>
      <ul className="list">
        {TABLES.map(([t, label]) => (
          <li key={t}><span>{label}</span><b>{counts ? counts[t] : '…'}</b></li>
        ))}
      </ul>

      <BackupSection />

      <h2>Zone dangereuse</h2>
      <p className="hint">Effacer supprime tout de ce téléphone. Exportez d'abord : c'est définitif.</p>
      <button className="big-btn secondary danger" onClick={() => setErasing(true)}>Effacer toutes mes données</button>
      {erasing && <EraseSheet onClose={() => setErasing(false)} />}
    </>
  )
}

/** Efface séances, routines, exercices, mesures et réglages, puis recrée la liste d'exercices de départ. */
async function eraseEverything(): Promise<void> {
  await db.transaction('rw', db.tables, async () => { await Promise.all(db.tables.map((t) => t.clear())) })
  localStorage.removeItem('fonte-theme')
  await seedExercises()
  location.hash = '#/accueil'
  location.reload()
}

function EraseSheet({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <Sheet title="Tout effacer ?" onClose={onClose}>
      <p>Toutes les séances, routines, mesures de poids, exercices créés et réglages seront supprimés de cet appareil. Cette action est définitive.</p>
      <button className="big-btn danger-fill" disabled={busy} onClick={() => { setBusy(true); void eraseEverything() }}>
        Effacer définitivement
      </button>
      <button className="big-btn secondary" onClick={onClose}>Annuler</button>
    </Sheet>
  )
}
