// Gère les trois états d'un graphique : chargement, erreur, aucune donnée.
// Le graphique lui-même (children) ne reçoit que des données non vides.

import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'

interface ChartStateProps<T> {
  query: UseQueryResult<T[]>
  children: (data: T[]) => ReactNode
  /** Message quand la requête n'est pas lancée (ex. aucune chaîne choisie) */
  idleMessage?: string
  emptyMessage?: string
}

export function ChartState<T>({
  query,
  children,
  idleMessage = 'Choisissez des filtres pour afficher ce graphique.',
  emptyMessage = 'Aucune donnée pour ces filtres.',
}: ChartStateProps<T>) {
  // TanStack Query v5 : une requête désactivée (enabled: false) reste « pending » sans rien charger.
  if (query.isPending && query.fetchStatus === 'idle') {
    return <p className="chart-message">{idleMessage}</p>
  }

  if (query.isPending) {
    return (
      <div className="chart-message chart-loading" role="status">
        Chargement…
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="chart-message chart-error" role="alert">
        <p>Impossible de charger les données : {query.error.message}</p>
        <button type="button" onClick={() => void query.refetch()}>
          Réessayer
        </button>
      </div>
    )
  }

  if (query.data.length === 0) {
    return <p className="chart-message">{emptyMessage}</p>
  }

  return (
    // Pendant un rechargement, l'ancien graphique reste affiché, atténué (placeholderData).
    <div className={query.isPlaceholderData ? 'chart-stale' : undefined} aria-busy={query.isFetching}>
      {children(query.data)}
    </div>
  )
}
