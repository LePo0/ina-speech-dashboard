// Les filtres vivent dans la query string : une vue = un lien partageable.
// Mêmes noms que les paramètres de l'API (media, year, year_from, year_to, channels).

import type { Granularity, MediaType } from '../api/types'

export const YEAR_MIN = 1995
export const YEAR_MAX = 2019
export const MAX_CHANNELS = 5

export interface Filters {
  media: MediaType
  /** Année du classement (graphique 2) */
  year: number
  /** Période des courbes et du profil horaire (graphiques 1 et 3), bornes incluses */
  yearFrom: number
  yearTo: number
  /** Pas des courbes (graphique 1) : par année ou par mois */
  granularity: Granularity
  /** channel_id des chaînes comparées (graphique 1), 5 au plus */
  channels: string[]
}

/** Chaînes affichées par défaut quand l'URL n'en donne pas. */
export const DEFAULT_CHANNELS: Record<MediaType, string[]> = {
  tv: ['tf1', 'france-2'],
  radio: ['france-inter', 'rtl'],
}

/** Première année couverte par le média : la TV commence en 2010. */
export const FIRST_YEAR: Record<MediaType, number> = { tv: 2010, radio: YEAR_MIN }

export function defaultFilters(media: MediaType = 'tv'): Filters {
  return {
    media,
    // 2019 ne couvre que janvier-février : 2018 est la dernière année complète.
    year: 2018,
    yearFrom: FIRST_YEAR[media],
    yearTo: YEAR_MAX,
    granularity: 'year',
    channels: [...DEFAULT_CHANNELS[media]],
  }
}

/** Année valide pour le média (TV : 2010-2019, radio : 1995-2019), sinon undefined. */
function parseYear(value: string | null, media: MediaType): number | undefined {
  if (value === null || !/^\d{4}$/.test(value)) return undefined
  const year = Number(value)
  return year >= FIRST_YEAR[media] && year <= YEAR_MAX ? year : undefined
}

const CHANNEL_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** Lit les filtres de la query string ; toute valeur invalide est remplacée par le défaut. */
export function parseFilters(search: string): Filters {
  const params = new URLSearchParams(search)
  const mediaParam = params.get('media')
  const media: MediaType = mediaParam === 'radio' ? 'radio' : 'tv'
  const defaults = defaultFilters(media)

  let yearFrom = parseYear(params.get('year_from'), media) ?? defaults.yearFrom
  let yearTo = parseYear(params.get('year_to'), media) ?? defaults.yearTo
  if (yearFrom > yearTo) [yearFrom, yearTo] = [yearTo, yearFrom]

  const channels = [...new Set(params.getAll('channels'))]
    .filter((id) => CHANNEL_ID.test(id))
    .slice(0, MAX_CHANNELS)

  return {
    media,
    year: parseYear(params.get('year'), media) ?? defaults.year,
    yearFrom,
    yearTo,
    granularity: params.get('granularity') === 'month' ? 'month' : 'year',
    channels: params.has('channels') ? channels : defaults.channels,
  }
}

/** Écrit les filtres en query string (sans « ? »). Ordre stable pour des liens identiques. */
export function serializeFilters(filters: Filters): string {
  const params = new URLSearchParams()
  params.set('media', filters.media)
  params.set('year', String(filters.year))
  params.set('year_from', String(filters.yearFrom))
  params.set('year_to', String(filters.yearTo))
  params.set('granularity', filters.granularity)
  for (const id of filters.channels) params.append('channels', id)
  // Aucune chaîne choisie : on le note explicitement, sinon le défaut reviendrait au rechargement.
  if (filters.channels.length === 0) params.set('channels', '')
  return params.toString()
}

/**
 * Ajoute une chaîne à la comparaison (drill-down depuis le classement). Déjà présente : rien ne
 * change. Liste pleine : la plus ancienne sort, pour que le clic ait toujours un effet visible.
 */
export function addChannel(channels: readonly string[], channelId: string): string[] {
  if (channels.includes(channelId)) return [...channels]
  return [...channels, channelId].slice(-MAX_CHANNELS)
}
