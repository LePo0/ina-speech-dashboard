import { useHourly } from '../api/hooks'
import type { MediaType } from '../api/types'
import { ChartState } from '../components/ChartState'
import { hourlyCsv } from '../export/csv'
import { useI18n } from '../i18n/useI18n'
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
  const { m } = useI18n()
  return (
    <ChartState query={query}>
      {(points) => (
        <EChart
          option={hourlyOption(points, PALETTES[theme], m)}
          table={hourlyTable(points, m)}
          label={m.hourlyLabel(yearFrom, yearTo)}
          exportName={`profil-horaire-${media}-${yearFrom}-${yearTo}`}
          toCsv={() => hourlyCsv(points)}
        />
      )}
    </ChartState>
  )
}
