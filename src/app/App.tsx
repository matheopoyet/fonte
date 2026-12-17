import { Home } from '../features/home/Home'
import { History } from '../features/history/History'
import { Exercises } from '../features/exercises/Exercises'
import { Stats } from '../features/stats/Stats'
import { Settings } from '../features/settings/Settings'
import { RoutineEditor } from '../features/routines/RoutineEditor'
import { Workout } from '../features/workout/Workout'
import { useActiveWorkout, useElapsed } from '../features/workout/useActiveWorkout'
import { RestBar } from '../features/rest/RestBar'
import { formatDuration } from '../lib/calc'
import { useTheme } from '../lib/useTheme'
import { useWakeLock } from '../lib/useWakeLock'
import { ToastProvider } from './Toast'
import { useRoute, type RouteName } from './useRoute'

const TABS: { route: RouteName; label: string; icon: string }[] = [
  { route: 'accueil', label: 'Accueil', icon: '🏠' },
  { route: 'historique', label: 'Historique', icon: '📋' },
  { route: 'exercices', label: 'Exercices', icon: '🏋️' },
  { route: 'stats', label: 'Stats', icon: '📈' },
]

const TITLES: Record<RouteName, string> = {
  accueil: 'Fonte', historique: 'Historique', exercices: 'Exercices', stats: 'Statistiques', reglages: 'Réglages', seance: 'Séance en cours', routine: 'Routine',
}

export function App() {
  const [route, go] = useRoute()
  const page = route.name
  const active = useActiveWorkout()
  useTheme()
  useWakeLock(!!active) // écran allumé pendant toute la séance
  return (
    <ToastProvider>
      <div className="shell">
        <header className="topbar">
          <h1>{TITLES[page]}</h1>
          <button
            className="icon-btn"
            aria-label="Réglages"
            aria-current={page === 'reglages' ? 'page' : undefined}
            onClick={() => go('reglages')}
          >
            ⚙️
          </button>
        </header>

        <main className="screen">
          {page === 'accueil' && <Home go={go} />}
          {page === 'historique' && <History id={route.param} go={go} />}
          {page === 'exercices' && <Exercises id={route.param} go={go} />}
          {page === 'stats' && <Stats />}
          {page === 'reglages' && <Settings />}
          {page === 'routine' && route.param && <RoutineEditor id={route.param} go={go} />}
          {page === 'seance' && <Workout go={go} />}
        </main>

        <RestBar />

        {/* Bannière de retour vers la séance, visible sur tous les écrans sauf la séance elle-même. */}
        {active && page !== 'seance' && <WorkoutBanner startedAt={active.startedAt} name={active.name} onOpen={() => go('seance')} />}

        <nav className="tabbar" aria-label="Navigation principale">
          {TABS.map((t) => (
            <button
              key={t.route}
              className="tab"
              aria-current={page === t.route || (t.route === 'accueil' && page === 'routine') ? 'page' : undefined}
              onClick={() => go(t.route)}
            >
              <span className="tab-icon" aria-hidden>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>
      </div>
    </ToastProvider>
  )
}

function WorkoutBanner({ startedAt, name, onOpen }: { startedAt: string; name: string; onOpen: () => void }) {
  const elapsed = useElapsed(startedAt)
  return (
    <button className="banner" onClick={onOpen}>
      <span>▶ {name || 'Séance en cours'}</span>
      <b>{formatDuration(elapsed)}</b>
    </button>
  )
}
