// Panneau de filtres. Chaque changement réécrit l'URL via setFilters.

import { useId } from 'react'
import { useChannels } from '../api/hooks'
import type { Granularity, MediaType } from '../api/types'
import {
  defaultFilters,
  FIRST_YEAR,
  type Filters,
  MAX_CHANNELS,
  YEAR_MAX,
} from '../filters/urlState'
import { useI18n } from '../i18n/useI18n'

interface FiltersPanelProps {
  filters: Filters
  onChange: (patch: Partial<Filters>) => void
}

function yearRange(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}

export function FiltersPanel({ filters, onChange }: FiltersPanelProps) {
  const id = useId()
  const channelsQuery = useChannels(filters.media)
  const { m } = useI18n()
  const years = yearRange(FIRST_YEAR[filters.media], YEAR_MAX)
  const selected = new Set(filters.channels)
  const isFull = selected.size >= MAX_CHANNELS

  function toggleChannel(channelId: string) {
    const next = selected.has(channelId)
      ? filters.channels.filter((c) => c !== channelId)
      : [...filters.channels, channelId]
    onChange({ channels: next })
  }

  return (
    <aside className="filters" aria-label={m.filters}>
      <fieldset>
        <legend>{m.media}</legend>
        {(['tv', 'radio'] as const satisfies readonly MediaType[]).map((media) => (
          <label key={media} className="radio">
            <input
              type="radio"
              name={`${id}-media`}
              checked={filters.media === media}
              // Changer de média remet les défauts : chaînes et période dépendent du média.
              onChange={() => onChange(defaultFilters(media))}
            />
            {m.mediaName[media]}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>{m.period}</legend>
        <div className="row">
          <label>
            {m.from}{' '}
            <select
              value={filters.yearFrom}
              onChange={(e) => onChange({ yearFrom: Number(e.target.value) })}
            >
              {years
                .filter((y) => y <= filters.yearTo)
                .map((y) => (
                  <option key={y}>{y}</option>
                ))}
            </select>
          </label>
          <label>
            {m.to}{' '}
            <select
              value={filters.yearTo}
              onChange={(e) => onChange({ yearTo: Number(e.target.value) })}
            >
              {years
                .filter((y) => y >= filters.yearFrom)
                .map((y) => (
                  <option key={y}>{y}</option>
                ))}
            </select>
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>{m.granularityLabel}</legend>
        {(['year', 'month'] as const satisfies readonly Granularity[]).map((granularity) => (
          <label key={granularity} className="radio">
            <input
              type="radio"
              name={`${id}-granularity`}
              checked={filters.granularity === granularity}
              onChange={() => onChange({ granularity })}
            />
            {m.granularityName[granularity]}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend id={`${id}-ranking-year`}>{m.rankingYear}</legend>
        {/* La légende d'un fieldset ne nomme pas le select : lien explicite (WCAG 4.1.2). */}
        <select
          aria-labelledby={`${id}-ranking-year`}
          value={filters.year}
          onChange={(e) => onChange({ year: Number(e.target.value) })}
        >
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </fieldset>

      <fieldset>
        <legend>
          {m.comparedChannels(selected.size, MAX_CHANNELS)}
        </legend>
        {channelsQuery.isPending && <p className="hint">{m.loadingChannels}</p>}
        {channelsQuery.isError && (
          <p className="hint chart-error" role="alert">
            {m.channelsUnavailable(channelsQuery.error.message)}
          </p>
        )}
        {channelsQuery.data && (
          <ul className="channel-list">
            {channelsQuery.data.map((channel) => {
              const checked = selected.has(channel.channel_id)
              return (
                <li key={channel.channel_id}>
                  <label title={`${channel.first_date.slice(0, 4)} → ${channel.last_date.slice(0, 4)}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && isFull}
                      onChange={() => toggleChannel(channel.channel_id)}
                    />
                    {channel.channel_name}
                    {channel.is_public_channel && <span className="badge">{m.publicBadge}</span>}
                  </label>
                </li>
              )
            })}
          </ul>
        )}
      </fieldset>
    </aside>
  )
}
