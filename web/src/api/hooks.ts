// Un hook TanStack Query par endpoint. Les données sont figées (fin en 2019) : jamais périmées.

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getJson } from './client'
import type {
  Channel,
  ChannelSeries,
  Granularity,
  HourPoint,
  MediaType,
  RankingItem,
} from './types'

export function useChannels(media: MediaType) {
  return useQuery({
    queryKey: ['channels', media],
    queryFn: ({ signal }) => getJson<Channel[]>('/api/channels', { media }, signal),
  })
}

export function useTimeseries(
  channels: readonly string[],
  yearFrom: number,
  yearTo: number,
  granularity: Granularity,
) {
  return useQuery({
    queryKey: ['timeseries', channels, yearFrom, yearTo, granularity],
    queryFn: ({ signal }) =>
      getJson<ChannelSeries[]>(
        '/api/timeseries',
        { channels, year_from: yearFrom, year_to: yearTo, granularity },
        signal,
      ),
    enabled: channels.length > 0,
    placeholderData: keepPreviousData,
  })
}

export function useRanking(media: MediaType, year: number) {
  return useQuery({
    queryKey: ['ranking', media, year],
    queryFn: ({ signal }) => getJson<RankingItem[]>('/api/ranking', { media, year }, signal),
    placeholderData: keepPreviousData,
  })
}

export function useHourly(media: MediaType, yearFrom: number, yearTo: number) {
  return useQuery({
    queryKey: ['hourly', media, yearFrom, yearTo],
    queryFn: ({ signal }) =>
      getJson<HourPoint[]>(
        '/api/hourly',
        { media, year_from: yearFrom, year_to: yearTo },
        signal,
      ),
    placeholderData: keepPreviousData,
  })
}
