// Hook qui lit les filtres depuis l'URL et les y réécrit, sans dépendance de routeur.

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { type Filters, parseFilters, serializeFilters } from './urlState'

// pushState / replaceState ne déclenchent pas d'événement : on en émet un nous-mêmes.
const URL_CHANGE = 'filters-url-change'

/** Abonnement aux changements d'URL (filtres, langue, bouton « précédent »). */
export function subscribeToUrl(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange)
  window.addEventListener(URL_CHANGE, onChange)
  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener(URL_CHANGE, onChange)
  }
}

export const getSearch = () => window.location.search

/** Nouvelle entrée d'historique : le bouton « précédent » annule le dernier changement. */
export function pushSearch(params: URLSearchParams): void {
  window.history.pushState(null, '', `${window.location.pathname}?${params.toString()}`)
  window.dispatchEvent(new Event(URL_CHANGE))
}

/** Paramètres de l'URL qui ne sont pas des filtres de données, gardés tels quels. */
const KEPT_PARAMS = ['lang'] as const

export function useFilters(): [Filters, (patch: Partial<Filters>) => void] {
  const search = useSyncExternalStore(subscribeToUrl, getSearch)
  const filters = useMemo(() => parseFilters(search), [search])

  const setFilters = useCallback((patch: Partial<Filters>) => {
    const current = new URLSearchParams(window.location.search)
    const next = new URLSearchParams(
      serializeFilters({ ...parseFilters(window.location.search), ...patch }),
    )
    for (const key of KEPT_PARAMS) {
      const value = current.get(key)
      if (value !== null) next.set(key, value)
    }
    pushSearch(next)
  }, [])

  return [filters, setFilters]
}
