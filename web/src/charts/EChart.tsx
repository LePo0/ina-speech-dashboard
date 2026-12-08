// Enveloppe commune : ECharts allégé (echarts.ts), taille fixe, exports CSV / PNG
// et clic sur un élément (drill-down).

import ReactEChartsCore from 'echarts-for-react/lib/core'
import { useMemo, useRef } from 'react'
import { downloadDataUrl, downloadFile } from '../export/csv'
import { echarts, type EChartsOption } from './echarts'

interface EChartProps {
  option: EChartsOption
  height?: number
  /** Texte lu par les lecteurs d'écran à la place du canvas */
  label: string
  /** Nom des fichiers exportés, sans extension (ex. « classement-tv-2018 ») */
  exportName: string
  /** Données du graphique au format CSV, générées à la demande */
  toCsv: () => string
  /** Clic sur un élément de la première série, par son index dans les données */
  onItemClick?: (dataIndex: number) => void
}

interface ClickParams {
  seriesIndex?: number
  dataIndex: number
}

export function EChart({ option, height = 360, label, exportName, toCsv, onItemClick }: EChartProps) {
  const chartRef = useRef<ReactEChartsCore>(null)

  // Objet stable : echarts-for-react ne rebranche les événements que s'il change.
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
    // Fond blanc explicite (sinon transparent) et double résolution pour les écrans denses.
    const url = instance.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#ffffff' })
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
          ref={chartRef}
          echarts={echarts}
          option={option}
          // notMerge : quand les chaînes changent, les anciennes séries disparaissent.
          notMerge
          onEvents={onEvents}
          style={{ height, width: '100%' }}
        />
      </div>
    </div>
  )
}
