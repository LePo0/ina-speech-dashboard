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
import { type Palette, PALETTES, type ThemeName } from '../theme/palette'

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

/** Thème ECharts tiré de la palette : textes, axes, grille, tooltip, couleurs des séries. */
function chartTheme(p: Palette) {
  const axis = {
    axisLine: { lineStyle: { color: p.muted } },
    axisTick: { lineStyle: { color: p.muted } },
    axisLabel: { color: p.muted },
    splitLine: { lineStyle: { color: p.grid } },
  }
  return {
    color: p.series,
    backgroundColor: 'transparent',
    textStyle: { color: p.text },
    legend: { textStyle: { color: p.text } },
    tooltip: {
      backgroundColor: p.card,
      borderColor: p.border,
      textStyle: { color: p.text },
    },
    categoryAxis: axis,
    valueAxis: axis,
    line: { label: { color: p.text } },
    bar: { label: { color: p.text } },
  }
}

for (const name of Object.keys(PALETTES) as ThemeName[]) {
  echarts.registerTheme(name, chartTheme(PALETTES[name]))
}

export { echarts }
export type { EChartsOption } from 'echarts'
