// Rendu SVG côté serveur : pas besoin du DOM (jsdom n'a pas de canvas pour mesurer le texte).
// @vitest-environment node
import { SVGRenderer } from 'echarts/renderers'
import { describe, expect, it } from 'vitest'
import type { ChannelSeries, HourPoint, RankingItem } from '../api/types'
import { echarts, type EChartsOption } from './echarts'
import {
  type DataItem,
  formatShare,
  hourlyOption,
  rankingOption,
  periodAxis,
  periodLabel,
  timeseriesOption,
} from './options'
import { PALETTES } from '../theme/palette'

echarts.use([SVGRenderer])

/** Rendu côté serveur en SVG : vérifie qu'ECharts accepte l'option et dessine quelque chose. */
function renderSvg(option: EChartsOption): string {
  const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 800, height: 500 })
  chart.setOption(option)
  const svg = chart.renderToSVGString()
  chart.dispose()
  return svg
}

function seriesList(option: EChartsOption): Record<string, unknown>[] {
  const series = option.series
  return (Array.isArray(series) ? series : [series]) as Record<string, unknown>[]
}

const SERIES: ChannelSeries[] = [
  {
    channel_id: 'tf1',
    channel_name: 'TF1',
    renamed_on: null,
    points: [
      { year: 2010, month: null, female_share: 0.1, n_slots: 30 },
      { year: 2013, month: null, female_share: 0.4375, n_slots: 50 },
    ],
  },
  {
    channel_id: 'd8-c8',
    channel_name: 'D8/C8',
    renamed_on: '2016-09-05',
    points: [
      { year: 2015, month: null, female_share: 0.5, n_slots: 20 },
      { year: 2017, month: null, female_share: null, n_slots: 20 },
    ],
  },
]

const RANKING: RankingItem[] = [
  { channel_id: 'france-2', channel_name: 'France 2', is_public_channel: true, female_share: 0.5, n_slots: 2 },
  { channel_id: 'tf1', channel_name: 'TF1', is_public_channel: false, female_share: 0.4375, n_slots: 5 },
]

const HOURS: HourPoint[] = [
  { hour: 5, female_share: null, n_slots: 5 },
  { hour: 9, female_share: 0.75, n_slots: 1 },
]

describe('formatShare', () => {
  it('affiche un pourcentage arrondi, ou un tiret si null', () => {
    expect(formatShare(0.4375)).toBe('44 %')
    expect(formatShare(0)).toBe('0 %')
    expect(formatShare(null)).toBe('—')
  })
})

describe('timeseriesOption', () => {
  const option = timeseriesOption(SERIES)
  const series = seriesList(option)

  it('couvre toutes les années de la première à la dernière mesure', () => {
    expect(periodAxis(SERIES, 'year')).toEqual(['2010', '2011', '2012', '2013', '2014', '2015', '2016', '2017'])
  })

  it('trace une courbe par chaîne', () => {
    expect(series.map((s) => s.name)).toEqual(['TF1', 'D8/C8'])
    expect(series.every((s) => s.type === 'line')).toBe(true)
  })

  it('met null aux années sans mesure pour couper la courbe', () => {
    const tf1 = series[0].data as (DataItem | null)[]
    expect(tf1).toHaveLength(8)
    expect(tf1[0]).toEqual({ value: 0.1, n_slots: 30 })
    expect(tf1.slice(1, 3)).toEqual([null, null]) // 2011, 2012
    expect(tf1[3]).toEqual({ value: 0.4375, n_slots: 50 })
    expect(series[0].connectNulls).toBe(false)
  })

  it('garde une part null (aucune parole) comme trou', () => {
    const d8 = series[1].data as (DataItem | null)[]
    expect(d8[7]).toEqual({ value: null, n_slots: 20 }) // 2017
  })

  it('annote le changement de nom, seulement pour la chaîne renommée', () => {
    expect(series[0].markLine).toBeUndefined()
    expect(series[1].markLine).toMatchObject({ data: [{ xAxis: '2016' }] })
  })

  it('est dessinée par ECharts', () => {
    const svg = renderSvg(option)
    expect(svg).toContain('<path')
    expect(svg).toContain('D8/C8') // légende
    expect(svg).toContain('Changement de nom')
  })
})

describe('timeseriesOption par mois', () => {
  const MONTHLY: ChannelSeries[] = [
    {
      channel_id: 'rfm',
      channel_name: 'RFM',
      renamed_on: null,
      points: [
        { year: 2001, month: 11, female_share: 0.3, n_slots: 12 },
        { year: 2002, month: 2, female_share: 0.25, n_slots: 2 },
      ],
    },
    {
      channel_id: 'd8-c8',
      channel_name: 'D8/C8',
      renamed_on: '2001-12-05',
      points: [{ year: 2001, month: 12, female_share: 0.4, n_slots: 9 }],
    },
  ]
  const option = timeseriesOption(MONTHLY, 'month')
  const series = seriesList(option)

  it('couvre tous les mois, y compris au passage d’année', () => {
    expect(periodAxis(MONTHLY, 'month')).toEqual(['2001-11', '2001-12', '2002-01', '2002-02'])
  })

  it('coupe la courbe aux mois sans mesure', () => {
    const rfm = series[0].data as (DataItem | null)[]
    expect(rfm.map((d) => d?.value ?? null)).toEqual([0.3, null, null, 0.25])
  })

  it('affiche en pâle un point calculé sur peu de tranches', () => {
    const rfm = series[0].data as (DataItem | null)[]
    expect(rfm[0]?.itemStyle).toBeUndefined()
    expect(rfm[3]?.itemStyle).toEqual({ opacity: 0.35 })
  })

  it('place le changement de nom sur le bon mois', () => {
    expect(series[1].markLine).toMatchObject({ data: [{ xAxis: '2001-12' }] })
  })

  it('libelle les mois en français', () => {
    expect(periodLabel('2001-11')).toBe('nov. 2001')
    expect(periodLabel('2015')).toBe('2015')
  })

  it('est dessinée par ECharts', () => {
    const svg = renderSvg(option)
    expect(svg).toContain('<path')
    expect(svg).toContain('RFM')
  })
})

describe('rankingOption', () => {
  const option = rankingOption(RANKING)
  const [bars] = seriesList(option)

  it('garde l’ordre de l’API, première chaîne en haut', () => {
    expect(option.yAxis).toMatchObject({
      type: 'category',
      inverse: true,
      data: ['France 2', 'TF1'],
    })
  })

  it('distingue public et privé par la couleur et par des hachures', () => {
    const data = bars.data as { itemStyle: { color: string; decal?: unknown } }[]
    expect(data[0].itemStyle.color).not.toBe(data[1].itemStyle.color)
    expect(data[0].itemStyle.decal).toBeDefined() // France 2, public
    expect(data[1].itemStyle.decal).toBeUndefined() // TF1, privé
  })

  it('prend les couleurs du thème sombre', () => {
    const [darkBars] = seriesList(rankingOption(RANKING, PALETTES.dark))
    const data = darkBars.data as { itemStyle: { color: string } }[]
    expect(data[0].itemStyle.color).toBe(PALETTES.dark.public)
  })

  it('est dessinée par ECharts avec les parts en étiquette', () => {
    const svg = renderSvg(option)
    expect(svg).toContain('France 2')
    expect(svg).toContain('44 %')
    expect(svg).toContain('Service public')
  })
})

describe('hourlyOption', () => {
  const option = hourlyOption(HOURS)

  it('libelle les heures et garde null pour une tranche sans parole', () => {
    expect(option.xAxis).toMatchObject({ data: ['5 h', '9 h'] })
    expect(seriesList(option)[0].data).toEqual([
      { value: null, n_slots: 5 },
      { value: 0.75, n_slots: 1 },
    ])
  })

  it('est dessinée par ECharts', () => {
    const svg = renderSvg(option)
    expect(svg).toContain('9 h')
    expect(svg).toContain('<path')
  })
})
