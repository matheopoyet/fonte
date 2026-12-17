import { useEffect } from 'react'
import { useSetting } from '../db/settings'

export type Theme = 'auto' | 'light' | 'dark'
export const THEME_KEY = 'theme'

/**
 * Applique le thème des réglages. Le choix est aussi copié dans localStorage : le petit script
 * d'index.html le lit avant le premier affichage, ce que la base (asynchrone) ne permet pas.
 */
export function useTheme(): void {
  const theme = useSetting<Theme>(THEME_KEY, 'auto')
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'auto') {
      delete root.dataset.theme
      localStorage.removeItem('fonte-theme')
    } else {
      root.dataset.theme = theme
      localStorage.setItem('fonte-theme', theme)
    }
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim()
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
  }, [theme])
}
