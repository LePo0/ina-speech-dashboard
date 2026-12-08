// Export CSV des données déjà chargées par un graphique : aucun appel supplémentaire à l'API.
// Format RFC 4180 (virgule, guillemets doublés, fin de ligne CRLF) avec BOM UTF-8 pour que
// Excel lise les accents. Les parts restent des nombres entre 0 et 1, sans arrondi.

import type { ChannelSeries, HourPoint, RankingItem } from '../api/types'

/** Marque d'ordre des octets UTF-8 : sans elle, Excel lit le fichier en Windows-1252. */
const BOM = String.fromCharCode(0xfeff)

type Cell = string | number | boolean | null

/** Une cellule CSV : guillemets si elle contient séparateur, guillemet ou saut de ligne. */
function escapeCell(value: Cell): string {
  if (value === null) return ''
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function toCsv(header: readonly string[], rows: readonly (readonly Cell[])[]): string {
  return [header, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n') + '\r\n'
}

export function timeseriesCsv(series: readonly ChannelSeries[]): string {
  const rows = series.flatMap((s) =>
    s.points.map((p) => [s.channel_id, s.channel_name, p.year, p.month, p.female_share, p.n_slots]),
  )
  return toCsv(['channel_id', 'channel_name', 'year', 'month', 'female_share', 'n_slots'], rows)
}

export function rankingCsv(items: readonly RankingItem[]): string {
  const rows = items.map((i, index) => [
    index + 1,
    i.channel_id,
    i.channel_name,
    i.is_public_channel,
    i.female_share,
    i.n_slots,
  ])
  return toCsv(
    ['rank', 'channel_id', 'channel_name', 'is_public_channel', 'female_share', 'n_slots'],
    rows,
  )
}

export function hourlyCsv(points: readonly HourPoint[]): string {
  return toCsv(
    ['hour', 'female_share', 'n_slots'],
    points.map((p) => [p.hour, p.female_share, p.n_slots]),
  )
}

/** Déclenche le téléchargement d'un fichier généré dans le navigateur. */
export function downloadFile(filename: string, content: Blob | string, type = 'text/csv'): void {
  const blob = typeof content === 'string' ? new Blob([BOM, content], { type }) : content
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  // Libéré un peu plus tard : certains navigateurs lisent l'URL après le clic.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Téléchargement d'une image donnée en data URL (export PNG d'ECharts). */
export function downloadDataUrl(filename: string, dataUrl: string): void {
  const link = document.createElement('a')
  link.href = dataUrl
  link.download = filename
  link.click()
}
