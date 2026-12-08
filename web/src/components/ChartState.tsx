// Gère les trois états d'un graphique : chargement, erreur, aucune donnée.
// Le graphique lui-même (children) ne reçoit que des données non vides.

import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useI18n } from '../i18n/useI18n'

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
  idleMessage,
  emptyMessage,
}: ChartStateProps<T>) {
  const { m } = useI18n()

  // TanStack Query v5 : une requête désactivée (enabled: false) reste « pending » sans rien charger.
  if (query.isPending && query.fetchStatus === 'idle') {
    return <p className="chart-message">{idleMessage ?? m.idleDefault}</p>
  }

  if (query.isPending) {
    return (
      <div className="chart-message chart-loading" role="status">
        {m.loading}
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="chart-message chart-error" role="alert">
        <p>{m.loadError(query.error.message)}</p>
        <button type="button" onClick={() => void query.refetch()}>
          {m.retry}
        </button>
      </div>
    )
  }

  if (query.data.length === 0) {
    return <p className="chart-message">{emptyMessage ?? m.emptyDefault}</p>
  }

  return (
    // Pendant un rechargement, l'ancien graphique reste affiché, atténué (placeholderData).
    <div className={query.isPlaceholderData ? 'chart-stale' : undefined} aria-busy={query.isFetching}>
      {children(query.data)}
    </div>
  )
}
