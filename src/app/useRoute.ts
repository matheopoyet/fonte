import { useEffect, useState } from 'react'

// Routage minimal par hash : #/historique, #/historique/<id de séance>, #/exercices/<id d'exercice>, #/routine/<id de routine>.
// Pas de dépendance, marche hors ligne et en sous-dossier ; le bouton Retour du téléphone fonctionne.
export type RouteName = 'accueil' | 'historique' | 'exercices' | 'stats' | 'reglages' | 'seance' | 'routine'
export interface Route { name: RouteName; param?: string }
const NAMES: RouteName[] = ['accueil', 'historique', 'exercices', 'stats', 'reglages', 'seance', 'routine']

const read = (): Route => {
  const [name, param] = location.hash.replace(/^#\/?/, '').split('/')
  return {
    name: NAMES.includes(name as RouteName) ? (name as RouteName) : 'accueil',
    param: param ? decodeURIComponent(param) : undefined,
  }
}

export type Go = (name: RouteName, param?: string) => void

export function useRoute(): [Route, Go] {
  const [route, setRoute] = useState<Route>(read)
  useEffect(() => {
    const onChange = () => setRoute(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return [route, (name, param) => { location.hash = param ? `/${name}/${encodeURIComponent(param)}` : `/${name}` }]
}
