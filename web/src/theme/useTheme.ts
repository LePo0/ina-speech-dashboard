// Thème clair / sombre : préférence du système par défaut, choix explicite mémorisé.
// Pas dans l'URL : c'est une préférence de l'utilisateur, pas une vue à partager.

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { PALETTES, type ThemeName } from './palette'

const STORAGE_KEY = 'theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'
const THEME_CHANGE = 'theme-change'

/** Choix fait pendant la session quand le stockage est bloqué (navigation privée stricte). */
let sessionTheme: ThemeName | null = null

function storedTheme(): ThemeName | null {
  if (sessionTheme) return sessionTheme
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null // stockage bloqué : on suit le système
  }
}

function currentTheme(): ThemeName {
  return storedTheme() ?? (window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light')
}

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(DARK_QUERY)
  media.addEventListener('change', onChange)
  window.addEventListener(THEME_CHANGE, onChange)
  window.addEventListener('storage', onChange) // autre onglet
  return () => {
    media.removeEventListener('change', onChange)
    window.removeEventListener(THEME_CHANGE, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/** Pose les couleurs du thème en variables CSS sur <html> (une seule source : palette.ts). */
function applyTheme(theme: ThemeName): void {
  const root = document.documentElement
  root.dataset.theme = theme
  root.style.colorScheme = theme // contrôles natifs et barres de défilement assortis
  for (const [name, value] of Object.entries(PALETTES[theme])) {
    if (typeof value === 'string') root.style.setProperty(`--${name}`, value)
  }
}

/** À appeler avant le premier rendu (main.tsx) : pas de flash du mauvais thème. */
export function initTheme(): void {
  applyTheme(currentTheme())
}

export function useTheme(): [ThemeName, () => void] {
  const theme = useSyncExternalStore(subscribe, currentTheme)

  useEffect(() => applyTheme(theme), [theme])

  const toggle = useCallback(() => {
    const next: ThemeName = currentTheme() === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      sessionTheme = next // sans stockage, le choix vaut pour la page en cours
    }
    window.dispatchEvent(new Event(THEME_CHANGE))
  }, [])

  return [theme, toggle]
}
