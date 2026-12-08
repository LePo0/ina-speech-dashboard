import { useHourly } from '../api/hooks'
import type { MediaType } from '../api/types'
import { ChartState } from '../components/ChartState'
import { hourlyCsv } from '../export/csv'
import { PALETTES } from '../theme/palette'
import { useTheme } from '../theme/useTheme'
import { hourlyTable } from './dataTables'
import { EChart } from './EChart'
import { hourlyOption } from './options'

interface HourlyChartProps {
  media: MediaType
  yearFrom: number
  yearTo: number
}

export function HourlyChart({ media, yearFrom, yearTo }: HourlyChartProps) {
  const query = useHourly(media, yearFrom, yearTo)
  const [theme] = useTheme()
  return (
    <ChartState query={query}>
      {(points) => (
        <EChart
          option={hourlyOption(points, PALETTES[theme])}
          table={hourlyTable(points)}
          label={`Part de parole des femmes selon l'heure, ${yearFrom}-${yearTo}`}
          exportName={`profil-horaire-${media}-${yearFrom}-${yearTo}`}
          toCsv={() => hourlyCsv(points)}
        />
      )}
    </ChartState>
  )
}
