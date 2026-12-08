// Objets `option` ECharts des trois graphiques.
//
// Chaque fonction reçoit les données de l'API, jamais vides (ChartState gère ce cas),
// et renvoie l'option complète. Fonctions pures : testées dans options.test.ts.
//
// - female_share est entre 0 et 1, ou null (aucune parole mesurée) : null = trou ;
// - les périodes sans mesure sont absentes de `points` : on les remet à null pour couper la courbe ;
// - un point calculé sur moins de LOW_SLOTS tranches est affiché en pâle ;
// - n_slots (nombre de tranches mesurées) est affiché dans les tooltips ;
// - textes et formats dans la langue de `m` (i18n/messages.ts), français par défaut ;
// - modules disponibles : voir echarts.ts (line, bar, grid, legend, tooltip, title, markLine).

import type { DefaultLabelFormatterCallbackParams as CallbackDataParams } from 'echarts'
import type { ChannelSeries, Granularity, HourPoint, RankingItem } from '../api/types'
import { MESSAGES, type Messages } from '../i18n/messages'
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

const FR = MESSAGES.fr

export function formatShare(share: number | null | undefined, m: Messages = FR): string {
  return m.share(share)
}

/** Une ligne de tooltip : pastille de couleur, nom, part, nombre de tranches. */
function tooltipLine(p: CallbackDataParams, m: Messages): string {
  const item = p.data as DataItem | null
  const marker = typeof p.marker === 'string' ? p.marker : ''
  // Deux-points précédé d'une espace en français, pas en anglais.
  const colon = m === FR ? ' :' : ':'
  if (!item) return `${marker}${p.seriesName}${colon} ${m.noMeasure}`
  const fragile = item.n_slots < LOW_SLOTS ? `, ${m.fragile}` : ''
  return `${marker}${p.seriesName}${colon} <b>${m.share(item.value)}</b> (${m.slots(item.n_slots)}${fragile})`
}

function percentAxis(m: Messages) {
  return {
    type: 'value',
    min: 0,
    axisLabel: { formatter: (v: number) => m.share(v) },
  } as const
}

/** Sous ce nombre de tranches mesurées, un point est affiché en pâle : estimation fragile. */
export const LOW_SLOTS = 5

/** Clé d'une période sur l'axe : « 2015 » par année, « 2015-03 » par mois. */
export function periodKey(year: number, month: number | null): string {
  return month === null ? String(year) : `${year}-${String(month).padStart(2, '0')}`
}

/** Libellé lisible : « 2015 » ou « mars 2015 ». */
export function periodLabel(key: string, m: Messages = FR): string {
  const [year, month] = key.split('-')
  return month ? `${m.months[Number(month) - 1]} ${year}` : year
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
  m: Messages = FR,
): EChartsOption {
  const periods = periodAxis(series, granularity)
  const monthly = granularity === 'month'

  return {
    tooltip: {
      trigger: 'axis',
      formatter: (params) => {
        const list = Array.isArray(params) ? params : [params]
        const title = periodLabel(list[0]?.name ?? '', m)
        return [`<b>${title}</b>`, ...list.map((p) => tooltipLine(p, m))].join('<br/>')
      },
    },
    legend: { top: 0 },
    grid: { top: 40, left: 50, right: 30, bottom: 30 },
    xAxis: {
      type: 'category',
      data: periods,
      boundaryGap: false,
      axisLabel: { formatter: (key: string) => periodLabel(key, m) },
    },
    yAxis: percentAxis(m),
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
                label: { formatter: m.renamed, position: 'insideEndTop' },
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
  m: Messages = FR,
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
        const status = item?.is_public_channel ? m.publicChannel : m.privateChannel
        const line = tooltipLine({ ...p, seriesName: m.femaleShare }, m)
        return `<b>${p.name}</b> (${status.toLowerCase()})<br/>${line}`
      },
    },
    legend: {
      top: 0,
      data: [
        { name: m.publicChannel, itemStyle: publicStyle },
        { name: m.privateChannel, itemStyle: privateStyle },
      ],
      selectedMode: false,
    },
    grid: { top: 30, left: 10, right: 50, bottom: 20, containLabel: true },
    xAxis: percentAxis(m),
    // L'API trie par part décroissante ; inverse : la première chaîne en haut.
    yAxis: { type: 'category', inverse: true, data: items.map((i) => i.channel_name) },
    series: [
      {
        type: 'bar',
        name: m.femaleShare,
        data: items.map((i) => ({
          value: i.female_share,
          n_slots: i.n_slots,
          itemStyle: i.is_public_channel ? publicStyle : privateStyle,
        })),
        label: {
          show: true,
          position: 'right',
          formatter: (p: CallbackDataParams) => m.share((p.data as DataItem).value),
        },
        barMaxWidth: 18,
        stack: 'ranking',
      },
      // Séries vides, empilées sur la même barre : seulement pour les deux entrées de la légende.
      {
        type: 'bar',
        name: m.publicChannel,
        data: [],
        stack: 'ranking',
        itemStyle: publicStyle,
      },
      { type: 'bar', name: m.privateChannel, data: [], stack: 'ranking', itemStyle: privateStyle },
    ],
  }
}

/** Graphique 3 : part de parole des femmes selon l'heure de la journée. */
export function hourlyOption(
  points: HourPoint[],
  palette: Palette = PALETTES.light,
  m: Messages = FR,
): EChartsOption {
  return {
    tooltip: {
      trigger: 'axis',
      formatter: (params) => {
        const p = Array.isArray(params) ? params[0] : params
        if (!p) return ''
        return `<b>${p.name}</b><br/>${tooltipLine(p, m)}`
      },
    },
    grid: { top: 20, left: 50, right: 20, bottom: 30 },
    xAxis: { type: 'category', data: points.map((p) => m.hour(p.hour)) },
    yAxis: percentAxis(m),
    series: [
      {
        type: 'bar',
        name: m.femaleShare,
        data: points.map((p): DataItem => ({ value: p.female_share, n_slots: p.n_slots })),
        itemStyle: { color: palette.accent },
        barMaxWidth: 28,
      },
    ],
  }
}
