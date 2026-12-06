import { useRanking } from '../api/hooks'
import type { MediaType } from '../api/types'
import { ChartState } from '../components/ChartState'
import { EChart } from './EChart'
import { rankingOption } from './options'

interface RankingChartProps {
  media: MediaType
  year: number
}

export function RankingChart({ media, year }: RankingChartProps) {
  const query = useRanking(media, year)
  return (
    <ChartState query={query} emptyMessage={`Aucune chaîne mesurée en ${year}.`}>
      {(items) => (
        <EChart
          option={rankingOption(items)}
          // Une barre par chaîne : jusqu'à 34 en TV, la hauteur suit.
          height={Math.max(360, items.length * 22)}
          label={`Classement des chaînes par part de parole des femmes en ${year}`}
        />
      )}
    </ChartState>
  )
}
