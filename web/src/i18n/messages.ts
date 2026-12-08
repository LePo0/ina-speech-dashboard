// Textes de l'interface, sans bibliothèque : un objet par langue, même interface.
// TypeScript refuse une langue à laquelle il manque une clé ; pluriels et textes à variables
// sont des fonctions. Ajouter une langue (ex. allemand) = un objet de plus ici.

import type { Granularity, MediaType } from '../api/types'

export type Lang = 'fr' | 'en'
export const LANGS: readonly Lang[] = ['fr', 'en']
export const DEFAULT_LANG: Lang = 'fr'

export interface Messages {
  /** Nom de la langue, dans cette langue (sélecteur) */
  languageName: string
  locale: string

  // Formats
  share: (share: number | null | undefined) => string
  number: (n: number) => string
  months: readonly string[]
  hour: (hour: number) => string

  // Page
  documentTitle: string
  title: (media: MediaType) => string
  subtitle: string
  skipLink: string
  darkTheme: string
  languageLabel: string
  footer: string

  // Filtres
  filters: string
  media: string
  mediaName: Record<MediaType, string>
  period: string
  from: string
  to: string
  granularityLabel: string
  granularityName: Record<Granularity, string>
  rankingYear: string
  comparedChannels: (selected: number, max: number) => string
  loadingChannels: string
  channelsUnavailable: (error: string) => string
  publicBadge: string

  // États des graphiques
  loading: string
  loadError: (error: string) => string
  retry: string
  idleDefault: string
  emptyDefault: string

  // Graphiques
  timeseriesTitle: (granularity: Granularity, from: number, to: number) => string
  timeseriesLabel: (granularity: Granularity, from: number, to: number) => string
  timeseriesIdle: string
  timeseriesEmpty: string
  rankingTitle: (year: number) => string
  rankingHint: string
  rankingLabel: (year: number) => string
  rankingEmpty: (year: number) => string
  hourlyTitle: (from: number, to: number) => string
  hourlyLabel: (from: number, to: number) => string

  // Contenu des graphiques
  femaleShare: string
  publicChannel: string
  privateChannel: string
  renamed: string
  noMeasure: string
  slots: (n: number) => string
  fragile: string

  // Exports et tableaux
  csvTitle: string
  csvLabel: string
  pngTitle: string
  pngLabel: string
  showTable: string
  tableRegion: (label: string) => string
  columns: {
    year: string
    month: string
    rank: string
    channel: string
    status: string
    slots: string
    hour: string
  }
}

const fr: Messages = {
  languageName: 'Français',
  locale: 'fr-FR',

  share: (s) => (s === null || s === undefined ? '—' : `${Math.round(s * 100)} %`),
  number: (n) => n.toLocaleString('fr-FR'),
  months: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  hour: (h) => `${h} h`,

  documentTitle: 'Temps de parole des femmes à la TV et à la radio',
  title: (media) => `Temps de parole des femmes à la ${media === 'tv' ? 'télévision' : 'radio'}`,
  subtitle:
    "Part du temps de parole des femmes dans le temps de parole total, mesurée par l'INA sur des tranches d'une heure échantillonnées.",
  skipLink: 'Aller aux graphiques',
  darkTheme: 'Thème sombre',
  languageLabel: 'Langue',
  footer:
    'Source : INA, « Temps de parole des hommes et des femmes à la télévision et à la radio », data.gouv.fr, Licence Ouverte. Données de 1995 (radio) ou 2010 (TV) à février 2019.',

  filters: 'Filtres',
  media: 'Média',
  mediaName: { tv: 'Télévision', radio: 'Radio' },
  period: 'Période des courbes',
  from: 'De',
  to: 'à',
  granularityLabel: 'Pas des courbes',
  granularityName: { year: 'Par année', month: 'Par mois' },
  rankingYear: 'Année du classement',
  comparedChannels: (n, max) => `Chaînes comparées (${n}/${max})`,
  loadingChannels: 'Chargement des chaînes…',
  channelsUnavailable: (e) => `Chaînes indisponibles : ${e}`,
  publicBadge: 'public',

  loading: 'Chargement…',
  loadError: (e) => `Impossible de charger les données : ${e}`,
  retry: 'Réessayer',
  idleDefault: 'Choisissez des filtres pour afficher ce graphique.',
  emptyDefault: 'Aucune donnée pour ces filtres.',

  timeseriesTitle: (g, from, to) => `Évolution par ${g === 'month' ? 'mois' : 'année'} (${from}-${to})`,
  timeseriesLabel: (g, from, to) =>
    `Part de parole des femmes par ${g === 'month' ? 'mois' : 'année'}, ${from}-${to}`,
  timeseriesIdle: 'Choisissez au moins une chaîne à comparer.',
  timeseriesEmpty: 'Aucune mesure pour ces chaînes sur cette période.',
  rankingTitle: (year) => `Classement des chaînes en ${year}`,
  rankingHint: "Cliquez sur une chaîne pour l'ajouter à la comparaison.",
  rankingLabel: (year) => `Classement des chaînes par part de parole des femmes en ${year}`,
  rankingEmpty: (year) => `Aucune chaîne mesurée en ${year}.`,
  hourlyTitle: (from, to) => `Selon l'heure de la journée (${from}-${to})`,
  hourlyLabel: (from, to) => `Part de parole des femmes selon l'heure, ${from}-${to}`,

  femaleShare: 'Part des femmes',
  publicChannel: 'Service public',
  privateChannel: 'Privé',
  renamed: 'Changement de nom',
  noMeasure: 'pas de mesure',
  slots: (n) => `${fr.number(n)} tranche${n > 1 ? 's' : ''} mesurée${n > 1 ? 's' : ''}`,
  fragile: 'estimation fragile',

  csvTitle: 'Télécharger les données affichées (CSV)',
  csvLabel: 'Télécharger les données affichées au format CSV',
  pngTitle: 'Télécharger le graphique (PNG)',
  pngLabel: 'Télécharger le graphique en image PNG',
  showTable: 'Voir les données en tableau',
  tableRegion: (label) => `Données : ${label}`,
  columns: {
    year: 'Année',
    month: 'Mois',
    rank: 'Rang',
    channel: 'Chaîne',
    status: 'Statut',
    slots: 'Tranches mesurées',
    hour: 'Heure',
  },
}

const en: Messages = {
  languageName: 'English',
  locale: 'en-GB',

  share: (s) => (s === null || s === undefined ? '—' : `${Math.round(s * 100)}%`),
  number: (n) => n.toLocaleString('en-GB'),
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  hour: (h) => `${String(h).padStart(2, '0')}:00`,

  documentTitle: "Women's speaking time on French TV and radio",
  title: (media) => `Women's speaking time on French ${media === 'tv' ? 'television' : 'radio'}`,
  subtitle:
    "Women's share of total speaking time, measured by INA (French national audiovisual institute) on sampled one-hour slots.",
  skipLink: 'Skip to charts',
  darkTheme: 'Dark theme',
  languageLabel: 'Language',
  footer:
    'Source: INA, "Temps de parole des hommes et des femmes à la télévision et à la radio", data.gouv.fr, Open Licence. Data from 1995 (radio) or 2010 (TV) to February 2019.',

  filters: 'Filters',
  media: 'Media',
  mediaName: { tv: 'Television', radio: 'Radio' },
  period: 'Period (line chart)',
  from: 'From',
  to: 'to',
  granularityLabel: 'Line chart step',
  granularityName: { year: 'By year', month: 'By month' },
  rankingYear: 'Ranking year',
  comparedChannels: (n, max) => `Compared channels (${n}/${max})`,
  loadingChannels: 'Loading channels…',
  channelsUnavailable: (e) => `Channels unavailable: ${e}`,
  publicBadge: 'public',

  loading: 'Loading…',
  loadError: (e) => `Could not load data: ${e}`,
  retry: 'Retry',
  idleDefault: 'Choose filters to display this chart.',
  emptyDefault: 'No data for these filters.',

  timeseriesTitle: (g, from, to) => `Trend by ${g} (${from}-${to})`,
  timeseriesLabel: (g, from, to) => `Women's share of speaking time by ${g}, ${from}-${to}`,
  timeseriesIdle: 'Choose at least one channel to compare.',
  timeseriesEmpty: 'No measurement for these channels over this period.',
  rankingTitle: (year) => `Channel ranking in ${year}`,
  rankingHint: 'Click a channel to add it to the comparison.',
  rankingLabel: (year) => `Channels ranked by women's share of speaking time in ${year}`,
  rankingEmpty: (year) => `No channel measured in ${year}.`,
  hourlyTitle: (from, to) => `By time of day (${from}-${to})`,
  hourlyLabel: (from, to) => `Women's share of speaking time by hour, ${from}-${to}`,

  femaleShare: "Women's share",
  publicChannel: 'Public service',
  privateChannel: 'Private',
  renamed: 'Renamed',
  noMeasure: 'no measurement',
  slots: (n) => `${en.number(n)} slot${n > 1 ? 's' : ''} measured`,
  fragile: 'low-confidence estimate',

  csvTitle: 'Download the data shown (CSV)',
  csvLabel: 'Download the data shown as CSV',
  pngTitle: 'Download the chart (PNG)',
  pngLabel: 'Download the chart as a PNG image',
  showTable: 'Show data as a table',
  tableRegion: (label) => `Data: ${label}`,
  columns: {
    year: 'Year',
    month: 'Month',
    rank: 'Rank',
    channel: 'Channel',
    status: 'Status',
    slots: 'Slots measured',
    hour: 'Hour',
  },
}

export const MESSAGES: Record<Lang, Messages> = { fr, en }
