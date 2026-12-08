import { useRanking } from '../api/hooks'
import type { MediaType } from '../api/types'
import { ChartState } from '../components/ChartState'
import { rankingCsv } from '../export/csv'
import { useI18n } from '../i18n/useI18n'
import { PALETTES } from '../theme/palette'
import { useTheme } from '../theme/useTheme'
import { rankingTable } from './dataTables'
import { EChart } from './EChart'
import { rankingOption } from './options'

interface RankingChartProps {
  media: MediaType
  year: number
  /** Drill-down : clic sur la barre d'une chaîne */
  onSelectChannel?: (channelId: string) => void
}

export function RankingChart({ media, year, onSelectChannel }: RankingChartProps) {
  const query = useRanking(media, year)
  const [theme] = useTheme()
  const { m } = useI18n()
  return (
    <ChartState query={query} emptyMessage={m.rankingEmpty(year)}>
      {(items) => (
        <EChart
          option={rankingOption(items, PALETTES[theme], m)}
          table={rankingTable(items, m)}
          // Une barre par chaîne : jusqu'à 34 en TV, la hauteur suit.
          height={Math.max(360, items.length * 22)}
          label={m.rankingLabel(year)}
          exportName={`classement-${media}-${year}`}
          toCsv={() => rankingCsv(items)}
          onItemClick={
            onSelectChannel
              ? (index) => {
                  const item = items[index]
                  if (item) onSelectChannel(item.channel_id)
                }
              : undefined
          }
        />
      )}
    </ChartState>
  )
}
