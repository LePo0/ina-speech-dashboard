import { useTimeseries } from '../api/hooks'
import type { Granularity } from '../api/types'
import { ChartState } from '../components/ChartState'
import { timeseriesCsv } from '../export/csv'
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
  return (
    <ChartState
      query={query}
      idleMessage="Choisissez au moins une chaîne à comparer."
      emptyMessage="Aucune mesure pour ces chaînes sur cette période."
    >
      {(series) => (
        <EChart
          option={timeseriesOption(series, granularity)}
          table={timeseriesTable(series, granularity)}
          label={`Part de parole des femmes par ${granularity === 'month' ? 'mois' : 'année'}, ${yearFrom}-${yearTo}`}
          exportName={`evolution-${granularity === 'month' ? 'mensuelle' : 'annuelle'}-${yearFrom}-${yearTo}`}
          toCsv={() => timeseriesCsv(series)}
        />
      )}
    </ChartState>
  )
}
