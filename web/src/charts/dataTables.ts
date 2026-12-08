// Alternative textuelle des graphiques (RGAA 1.x, WCAG 1.1.1) : les mêmes données qu'à l'écran,
// en tableau, lisibles au clavier et par les lecteurs d'écran.

import type { ChannelSeries, Granularity, HourPoint, RankingItem } from '../api/types'
import { formatShare, periodAxis, periodKey, periodLabel } from './options'

export interface DataTableModel {
  columns: string[]
  rows: string[][]
}

/** Une ligne par période, une colonne par chaîne : le format lu le plus naturellement. */
export function timeseriesTable(series: ChannelSeries[], granularity: Granularity): DataTableModel {
  const byChannel = series.map(
    (s) => new Map(s.points.map((p) => [periodKey(p.year, p.month), p.female_share])),
  )
  return {
    columns: [granularity === 'month' ? 'Mois' : 'Année', ...series.map((s) => s.channel_name)],
    rows: periodAxis(series, granularity).map((key) => [
      periodLabel(key),
      ...byChannel.map((values) => (values.has(key) ? formatShare(values.get(key)) : 'pas de mesure')),
    ]),
  }
}

export function rankingTable(items: RankingItem[]): DataTableModel {
  return {
    columns: ['Rang', 'Chaîne', 'Statut', 'Part des femmes', 'Tranches mesurées'],
    rows: items.map((i, index) => [
      String(index + 1),
      i.channel_name,
      i.is_public_channel ? 'Service public' : 'Privé',
      formatShare(i.female_share),
      i.n_slots.toLocaleString('fr-FR'),
    ]),
  }
}

export function hourlyTable(points: HourPoint[]): DataTableModel {
  return {
    columns: ['Heure', 'Part des femmes', 'Tranches mesurées'],
    rows: points.map((p) => [`${p.hour} h`, formatShare(p.female_share), p.n_slots.toLocaleString('fr-FR')]),
  }
}
