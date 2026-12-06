// Hook qui lit les filtres depuis l'URL et les y réécrit, sans dépendance de routeur.

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { type Filters, parseFilters, serializeFilters } from './urlState'

// pushState / replaceState ne déclenchent pas d'événement : on en émet un nous-mêmes.
const URL_CHANGE = 'filters-url-change'

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange)
  window.addEventListener(URL_CHANGE, onChange)
  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener(URL_CHANGE, onChange)
  }
}

const getSearch = () => window.location.search

export function useFilters(): [Filters, (patch: Partial<Filters>) => void] {
  const search = useSyncExternalStore(subscribe, getSearch)
  const filters = useMemo(() => parseFilters(search), [search])

  const setFilters = useCallback((patch: Partial<Filters>) => {
    const next = { ...parseFilters(window.location.search), ...patch }
    const url = `${window.location.pathname}?${serializeFilters(next)}`
    // pushState : le bouton « précédent » du navigateur annule le dernier changement de filtre.
    window.history.pushState(null, '', url)
    window.dispatchEvent(new Event(URL_CHANGE))
  }, [])

  return [filters, setFilters]
}
