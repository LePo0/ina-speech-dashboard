// Miroir de api/app/models.py : à garder aligné avec les modèles Pydantic.
// Dates au format ISO (YYYY-MM-DD), telles que FastAPI les sérialise.

export type MediaType = 'tv' | 'radio'
export type Granularity = 'year' | 'month'

export interface Channel {
  channel_id: string
  channel_code: string
  channel_name: string
  media_type: MediaType
  is_public_channel: boolean
  first_date: string
  last_date: string
  /** Date du changement de code (D8 -> C+8...), null sinon */
  renamed_on: string | null
}

export interface TimePoint {
  year: number
  /** 1 à 12 par mois, null par année */
  month: number | null
  /** Part de parole des femmes entre 0 et 1, null si aucune parole mesurée */
  female_share: number | null
  /** Nombre de tranches d'une heure mesurées */
  n_slots: number
}

export interface ChannelSeries {
  channel_id: string
  channel_name: string
  renamed_on: string | null
  /** Périodes sans mesure absentes : la courbe doit être coupée */
  points: TimePoint[]
}

export interface RankingItem {
  channel_id: string
  channel_name: string
  is_public_channel: boolean
  female_share: number | null
  n_slots: number
}

export interface HourPoint {
  hour: number
  female_share: number | null
  n_slots: number
}
