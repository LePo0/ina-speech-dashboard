// Enveloppe commune : ECharts allégé (echarts.ts) + taille fixe.

import ReactEChartsCore from 'echarts-for-react/lib/core'
import { echarts, type EChartsOption } from './echarts'

interface EChartProps {
  option: EChartsOption
  height?: number
  /** Texte lu par les lecteurs d'écran à la place du canvas */
  label: string
}

export function EChart({ option, height = 360, label }: EChartProps) {
  return (
    <div role="img" aria-label={label}>
      <ReactEChartsCore
        echarts={echarts}
        option={option}
        // notMerge : quand les chaînes changent, les anciennes séries disparaissent.
        notMerge
        style={{ height, width: '100%' }}
      />
    </div>
  )
}
