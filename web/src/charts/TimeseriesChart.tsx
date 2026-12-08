import { useTimeseries } from '../api/hooks'
import type { Granularity } from '../api/types'
import { ChartState } from '../components/ChartState'
import { timeseriesCsv } from '../export/csv'
import { useI18n } from '../i18n/useI18n'
import { timeseriesTable } from './dataTables'
import { EChart } from './EChart'
import { timeseriesOption } from './options'

interface TimeseriesChartProps {
  channels: readonly string[]
  yearFrom: number
  yearTo: number
  granularity: Granularity
}

export function TimeseriesChart({ channels, yearFrom, yearTo, granularity }: TimeseriesChartProps) {
  const query = useTimeseries(channels, yearFrom, yearTo, granularity)
  const { m } = useI18n()
  return (
    <ChartState
      query={query}
      idleMessage={m.timeseriesIdle}
      emptyMessage={m.timeseriesEmpty}
    >
      {(series) => (
        <EChart
          option={timeseriesOption(series, granularity, m)}
          table={timeseriesTable(series, granularity, m)}
          label={m.timeseriesLabel(granularity, yearFrom, yearTo)}
          exportName={`evolution-${granularity === 'month' ? 'mensuelle' : 'annuelle'}-${yearFrom}-${yearTo}`}
          toCsv={() => timeseriesCsv(series)}
        />
      )}
    </ChartState>
  )
}
