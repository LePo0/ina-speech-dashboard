import { useHourly } from '../api/hooks'
import type { MediaType } from '../api/types'
import { ChartState } from '../components/ChartState'
import { hourlyCsv } from '../export/csv'
import { EChart } from './EChart'
import { hourlyOption } from './options'

interface HourlyChartProps {
  media: MediaType
  yearFrom: number
  yearTo: number
}

export function HourlyChart({ media, yearFrom, yearTo }: HourlyChartProps) {
  const query = useHourly(media, yearFrom, yearTo)
  return (
    <ChartState query={query}>
      {(points) => (
        <EChart
          option={hourlyOption(points)}
          label={`Part de parole des femmes selon l'heure, ${yearFrom}-${yearTo}`}
          exportName={`profil-horaire-${media}-${yearFrom}-${yearTo}`}
          toCsv={() => hourlyCsv(points)}
        />
      )}
    </ChartState>
  )
}
