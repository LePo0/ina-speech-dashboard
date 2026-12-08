// Objets `option` ECharts des trois graphiques.
//
// Chaque fonction reçoit les données de l'API, jamais vides (ChartState gère ce cas),
// et renvoie l'option complète. Fonctions pures : testées dans options.test.ts.
//
// - female_share est entre 0 et 1, ou null (aucune parole mesurée) : null = trou ;
// - les périodes sans mesure sont absentes de `points` : on les remet à null pour couper la courbe ;
// - un point calculé sur moins de LOW_SLOTS tranches est affiché en pâle ;
// - n_slots (nombre de tranches mesurées) est affiché dans les tooltips ;
// - modules disponibles : voir echarts.ts (line, bar, grid, legend, tooltip, title, markLine).

import type { DefaultLabelFormatterCallbackParams as CallbackDataParams } from 'echarts'
import type { ChannelSeries, Granularity, HourPoint, RankingItem } from '../api/types'
import { type Palette, PALETTES } from '../theme/palette'
import type { EChartsOption } from './echarts'

/**
 * Hachures des barres « service public » : la distinction public / privé ne repose pas
 * que sur la couleur (WCAG 1.4.1). Rayures claires sur barre foncée, et inversement.
 */
function publicDecal(palette: Palette) {
  return {
    symbol: 'rect',
    symbolSize: 1,
    dashArrayX: [1, 0],
    dashArrayY: [3, 3],
    rotation: -Math.PI / 4,
    color: palette === PALETTES.dark ? 'rgba(0, 0, 0, 0.35)' : 'rgba(255, 255, 255, 0.4)',
  }
}

/** Élément de `data` : la valeur tracée + le nombre de tranches, relu par le tooltip. */
export interface DataItem {
  value: number | null
  n_slots: number
  itemStyle?: { opacity: number }
}

export function formatShare(share: number | null | undefined): string {
  return share === null || share === undefined ? '—' : `${Math.round(share * 100)} %`
}

function slotsLabel(n: number): string {
  return `${n.toLocaleString('fr-FR')} tranche${n > 1 ? 's' : ''} mesurée${n > 1 ? 's' : ''}`
}

/** Une ligne de tooltip : pastille de couleur, nom, part, nombre de tranches. */
function tooltipLine(p: CallbackDataParams): string {
  const item = p.data as DataItem | null
  const marker = typeof p.marker === 'string' ? p.marker : ''
  if (!item) return `${marker}${p.seriesName} : pas de mesure`
  const fragile = item.n_slots < LOW_SLOTS ? ', estimation fragile' : ''
  return `${marker}${p.seriesName} : <b>${formatShare(item.value)}</b> (${slotsLabel(item.n_slots)}${fragile})`
}

const percentAxis = {
  type: 'value',
  min: 0,
  axisLabel: { formatter: (v: number) => formatShare(v) },
} as const

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

/** Sous ce nombre de tranches mesurées, un point est affiché en pâle : estimation fragile. */
export const LOW_SLOTS = 5

/** Clé d'une période sur l'axe : « 2015 » par année, « 2015-03 » par mois. */
export function periodKey(year: number, month: number | null): string {
  return month === null ? String(year) : `${year}-${String(month).padStart(2, '0')}`
}

/** Libellé lisible : « 2015 » ou « mars 2015 ». */
export function periodLabel(key: string): string {
  const [year, month] = key.split('-')
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : year
}

/** Toutes les périodes de la première à la dernière mesurée, sans trou. */
export function periodAxis(series: ChannelSeries[], granularity: Granularity): string[] {
  // Index continu : année * 12 + (mois - 1), ou l'année seule.
  const index = (year: number, month: number | null) =>
    granularity === 'month' ? year * 12 + (month ?? 1) - 1 : year
  const all = series.flatMap((s) => s.points.map((p) => index(p.year, p.month)))
  const first = Math.min(...all)
  const last = Math.max(...all)
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const n = first + i
    return granularity === 'month' ? periodKey(Math.floor(n / 12), (n % 12) + 1) : String(n)
  })
}

/** Graphique 1 : part de parole des femmes par année ou par mois, une courbe par chaîne. */
export function timeseriesOption(
  series: ChannelSeries[],
  granularity: Granularity = 'year',
): EChartsOption {
  const periods = periodAxis(series, granularity)
  const monthly = granularity === 'month'

  return {
    tooltip: {
      trigger: 'axis',
      formatter: (params) => {
        const list = Array.isArray(params) ? params : [params]
        const title = periodLabel(list[0]?.name ?? '')
        return [`<b>${title}</b>`, ...list.map(tooltipLine)].join('<br/>')
      },
    },
    legend: { top: 0 },
    grid: { top: 40, left: 50, right: 30, bottom: 30 },
    xAxis: {
      type: 'category',
      data: periods,
      boundaryGap: false,
      axisLabel: { formatter: (key: string) => periodLabel(key) },
    },
    yAxis: percentAxis,
    series: series.map((s) => {
      const byPeriod = new Map(s.points.map((p) => [periodKey(p.year, p.month), p]))
      const renamedKey = s.renamed_on ? s.renamed_on.slice(0, monthly ? 7 : 4) : null
      return {
        type: 'line',
        name: s.channel_name,
        // Période absente -> null : la courbe est coupée au lieu de relier les deux bords.
        data: periods.map((key): DataItem | null => {
          const point = byPeriod.get(key)
          if (!point) return null
          return {
            value: point.female_share,
            n_slots: point.n_slots,
            ...(point.n_slots < LOW_SLOTS ? { itemStyle: { opacity: 0.35 } } : {}),
          }
        }),
        connectNulls: false,
        symbolSize: monthly ? 4 : 6,
        markLine:
          renamedKey && periods.includes(renamedKey)
            ? {
                symbol: 'none',
                silent: true,
                lineStyle: { type: 'dashed' },
                label: { formatter: 'Changement de nom', position: 'insideEndTop' },
                data: [{ xAxis: renamedKey }],
              }
            : undefined,
      }
    }),
  }
}

/** Graphique 2 : classement des chaînes par part de parole des femmes (barres horizontales). */
export function rankingOption(
  items: RankingItem[],
  palette: Palette = PALETTES.light,
): EChartsOption {
  const publicStyle = { color: palette.public, decal: publicDecal(palette) }
  const privateStyle = { color: palette.private }
  return {
    tooltip: {
      trigger: 'item',
      formatter: (params) => {
        const p = Array.isArray(params) ? params[0] : params
        if (!p) return ''
        const item = items[p.dataIndex]
        const status = item?.is_public_channel ? 'service public' : 'privé'
        return `<b>${p.name}</b> (${status})<br/>${tooltipLine({ ...p, seriesName: 'Part des femmes' })}`
      },
    },
    legend: {
      top: 0,
      data: [
        { name: 'Service public', itemStyle: publicStyle },
        { name: 'Privé', itemStyle: privateStyle },
      ],
      selectedMode: false,
    },
    grid: { top: 30, left: 10, right: 50, bottom: 20, containLabel: true },
    xAxis: percentAxis,
    // L'API trie par part décroissante ; inverse : la première chaîne en haut.
    yAxis: { type: 'category', inverse: true, data: items.map((i) => i.channel_name) },
    series: [
      {
        type: 'bar',
        name: 'Part des femmes',
        data: items.map((i) => ({
          value: i.female_share,
          n_slots: i.n_slots,
          itemStyle: i.is_public_channel ? publicStyle : privateStyle,
        })),
        label: {
          show: true,
          position: 'right',
          formatter: (p: CallbackDataParams) => formatShare((p.data as DataItem).value),
        },
        barMaxWidth: 18,
        stack: 'ranking',
      },
      // Séries vides, empilées sur la même barre : seulement pour les deux entrées de la légende.
      {
        type: 'bar',
        name: 'Service public',
        data: [],
        stack: 'ranking',
        itemStyle: publicStyle,
      },
      { type: 'bar', name: 'Privé', data: [], stack: 'ranking', itemStyle: privateStyle },
    ],
  }
}

/** Graphique 3 : part de parole des femmes selon l'heure de la journée. */
export function hourlyOption(
  points: HourPoint[],
  palette: Palette = PALETTES.light,
): EChartsOption {
  return {
    tooltip: {
      trigger: 'axis',
      formatter: (params) => {
        const p = Array.isArray(params) ? params[0] : params
        if (!p) return ''
        return `<b>${p.name}</b><br/>${tooltipLine(p)}`
      },
    },
    grid: { top: 20, left: 50, right: 20, bottom: 30 },
    xAxis: { type: 'category', data: points.map((p) => `${p.hour} h`) },
    yAxis: percentAxis,
    series: [
      {
        type: 'bar',
        name: 'Part des femmes',
        data: points.map((p): DataItem => ({ value: p.female_share, n_slots: p.n_slots })),
        itemStyle: { color: palette.accent },
        barMaxWidth: 28,
      },
    ],
  }
}
