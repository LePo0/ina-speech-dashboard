// Alternative textuelle des graphiques (RGAA 1.x, WCAG 1.1.1) : les mêmes données qu'à l'écran,
// en tableau, lisibles au clavier et par les lecteurs d'écran.

import type { ChannelSeries, Granularity, HourPoint, RankingItem } from '../api/types'
import { MESSAGES, type Messages } from '../i18n/messages'
import { periodAxis, periodKey, periodLabel } from './options'

const FR = MESSAGES.fr

export interface DataTableModel {
  columns: string[]
  rows: string[][]
}

/** Une ligne par période, une colonne par chaîne : le format lu le plus naturellement. */
export function timeseriesTable(
  series: ChannelSeries[],
  granularity: Granularity,
  m: Messages = FR,
): DataTableModel {
  const byChannel = series.map(
    (s) => new Map(s.points.map((p) => [periodKey(p.year, p.month), p.female_share])),
  )
  return {
    columns: [
      granularity === 'month' ? m.columns.month : m.columns.year,
      ...series.map((s) => s.channel_name),
    ],
    rows: periodAxis(series, granularity).map((key) => [
      periodLabel(key, m),
      ...byChannel.map((values) => (values.has(key) ? m.share(values.get(key)) : m.noMeasure)),
    ]),
  }
}

export function rankingTable(items: RankingItem[], m: Messages = FR): DataTableModel {
  return {
    columns: [m.columns.rank, m.columns.channel, m.columns.status, m.femaleShare, m.columns.slots],
    rows: items.map((i, index) => [
      String(index + 1),
      i.channel_name,
      i.is_public_channel ? m.publicChannel : m.privateChannel,
      m.share(i.female_share),
      m.number(i.n_slots),
    ]),
  }
}

export function hourlyTable(points: HourPoint[], m: Messages = FR): DataTableModel {
  return {
    columns: [m.columns.hour, m.femaleShare, m.columns.slots],
    rows: points.map((p) => [m.hour(p.hour), m.share(p.female_share), m.number(p.n_slots)]),
  }
}
