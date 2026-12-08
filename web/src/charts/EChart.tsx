// Enveloppe commune : ECharts allégé (echarts.ts) au thème courant, exports CSV / PNG,
// clic sur un élément (drill-down) et tableau des données en alternative textuelle.

import ReactEChartsCore from 'echarts-for-react/lib/core'
import { useMemo, useRef } from 'react'
import { downloadDataUrl, downloadFile } from '../export/csv'
import { PALETTES } from '../theme/palette'
import { useTheme } from '../theme/useTheme'
import type { DataTableModel } from './dataTables'
import { echarts, type EChartsOption } from './echarts'

interface EChartProps {
  option: EChartsOption
  height?: number
  /** Résumé lu par les lecteurs d'écran à la place du canvas */
  label: string
  /** Nom des fichiers exportés, sans extension (ex. « classement-tv-2018 ») */
  exportName: string
  /** Données du graphique au format CSV, générées à la demande */
  toCsv: () => string
  /** Les données du graphique en tableau (alternative textuelle détaillée) */
  table: DataTableModel
  /** Clic sur un élément de la première série, par son index dans les données */
  onItemClick?: (dataIndex: number) => void
}

interface ClickParams {
  seriesIndex?: number
  dataIndex: number
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function EChart({
  option,
  height = 360,
  label,
  exportName,
  toCsv,
  table,
  onItemClick,
}: EChartProps) {
  const chartRef = useRef<ReactEChartsCore>(null)
  const [theme] = useTheme()

  // Mouvements réduits demandés par le système : pas d'animation d'entrée ni de transition.
  const finalOption = useMemo(
    () => (prefersReducedMotion() ? { ...option, animation: false } : option),
    [option],
  )

  const onEvents = useMemo(
    () =>
      onItemClick
        ? {
            click: (params: ClickParams) => {
              if ((params.seriesIndex ?? 0) === 0) onItemClick(params.dataIndex)
            },
          }
        : undefined,
    [onItemClick],
  )

  const exportPng = () => {
    const instance = chartRef.current?.getEchartsInstance()
    if (!instance) return
    // Fond du thème (le canvas est transparent) et double résolution pour les écrans denses.
    const url = instance.getDataURL({
      type: 'png',
      pixelRatio: 2,
      backgroundColor: PALETTES[theme].card,
    })
    downloadDataUrl(`${exportName}.png`, url)
  }

  return (
    <div className="chart">
      <div className="chart-toolbar">
        <button
          type="button"
          title="Télécharger les données affichées (CSV)"
          aria-label="Télécharger les données affichées au format CSV"
          onClick={() => downloadFile(`${exportName}.csv`, toCsv())}
        >
          CSV
        </button>
        <button
          type="button"
          title="Télécharger le graphique (PNG)"
          aria-label="Télécharger le graphique en image PNG"
          onClick={exportPng}
        >
          PNG
        </button>
      </div>
      <div role="img" aria-label={label}>
        <ReactEChartsCore
          // Changer de thème recrée l'instance ECharts : la clé force le remontage.
          key={theme}
          ref={chartRef}
          echarts={echarts}
          option={finalOption}
          theme={theme}
          // notMerge : quand les chaînes changent, les anciennes séries disparaissent.
          notMerge
          onEvents={onEvents}
          style={{ height, width: '100%' }}
        />
      </div>
      <details className="chart-table">
        <summary>Voir les données en tableau</summary>
        {/* Zone défilante : focusable pour défiler au clavier (WCAG 2.1.1). */}
        <div className="table-scroll" tabIndex={0} role="region" aria-label={`Données : ${label}`}>
          <table>
            <caption className="visually-hidden">{label}</caption>
            <thead>
              <tr>
                {table.columns.map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row[0]}>
                  <th scope="row">{row[0]}</th>
                  {row.slice(1).map((cell, index) => (
                    <td key={table.columns[index + 1]}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
