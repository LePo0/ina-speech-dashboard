// ECharts « à la carte » : seuls les modules enregistrés ici sont inclus dans le bundle
// (environ 3 fois plus léger que `import * as echarts from 'echarts'`).
// Si une option utilise un autre composant (dataZoom, visualMap, markArea...), l'ajouter ici,
// sinon ECharts l'ignore sans erreur.

import { BarChart, LineChart } from 'echarts/charts'
import {
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([
  LineChart,
  BarChart,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
  CanvasRenderer,
])

export { echarts }
export type { EChartsOption } from 'echarts'
