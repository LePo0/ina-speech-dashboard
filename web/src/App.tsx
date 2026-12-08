import { HourlyChart } from './charts/HourlyChart'
import { RankingChart } from './charts/RankingChart'
import { TimeseriesChart } from './charts/TimeseriesChart'
import { FiltersPanel } from './components/FiltersPanel'
import { addChannel } from './filters/urlState'
import { useFilters } from './filters/useFilters'
import { useTheme } from './theme/useTheme'

export default function App() {
  const [filters, setFilters] = useFilters()
  const [theme, toggleTheme] = useTheme()
  const mediaLabel = filters.media === 'tv' ? 'télévision' : 'radio'

  // Drill-down : une barre du classement ajoute sa chaîne aux courbes comparées.
  const selectChannel = (channelId: string) =>
    setFilters({ channels: addChannel(filters.channels, channelId) })

  return (
    <div className="layout">
      <a className="skip-link" href="#graphiques">
        Aller aux graphiques
      </a>

      <header className="header">
        <button
          type="button"
          className="theme-toggle"
          aria-pressed={theme === 'dark'}
          onClick={toggleTheme}
        >
          Thème sombre
        </button>
        <h1>Temps de parole des femmes à la {mediaLabel}</h1>
        <p className="subtitle">
          Part du temps de parole des femmes dans le temps de parole total, mesurée par l'INA sur
          des tranches d'une heure échantillonnées.
        </p>
      </header>

      {/* Colonne de la zone « filters » : borne le panneau collant, qui ne peut plus
          descendre sous les graphiques ni passer sur le footer. */}
      <div className="filters-column">
        <FiltersPanel filters={filters} onChange={setFilters} />
      </div>

      <main className="charts" id="graphiques" tabIndex={-1}>
        <section className="card">
          <h2>
            Évolution par {filters.granularity === 'month' ? 'mois' : 'année'} ({filters.yearFrom}-
            {filters.yearTo})
          </h2>
          <TimeseriesChart
            channels={filters.channels}
            yearFrom={filters.yearFrom}
            yearTo={filters.yearTo}
            granularity={filters.granularity}
          />
        </section>

        <section className="card">
          <h2>Classement des chaînes en {filters.year}</h2>
          <p className="card-hint">Cliquez sur une chaîne pour l'ajouter à la comparaison.</p>
          <RankingChart media={filters.media} year={filters.year} onSelectChannel={selectChannel} />
        </section>

        <section className="card">
          <h2>
            Selon l'heure de la journée ({filters.yearFrom}-{filters.yearTo})
          </h2>
          <HourlyChart
            media={filters.media}
            yearFrom={filters.yearFrom}
            yearTo={filters.yearTo}
          />
        </section>
      </main>

      <footer className="footer">
        Source : INA, « Temps de parole des hommes et des femmes à la télévision et à la radio »,
        data.gouv.fr, Licence Ouverte. Données de 1995 (radio) ou 2010 (TV) à février 2019.
      </footer>
    </div>
  )
}
