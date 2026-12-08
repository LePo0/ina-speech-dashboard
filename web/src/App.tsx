import { HourlyChart } from './charts/HourlyChart'
import { RankingChart } from './charts/RankingChart'
import { TimeseriesChart } from './charts/TimeseriesChart'
import { FiltersPanel } from './components/FiltersPanel'
import { addChannel } from './filters/urlState'
import { useFilters } from './filters/useFilters'
import { LANGS, MESSAGES } from './i18n/messages'
import { useI18n } from './i18n/useI18n'
import { useTheme } from './theme/useTheme'

export default function App() {
  const [filters, setFilters] = useFilters()
  const [theme, toggleTheme] = useTheme()
  const { lang, m, setLang } = useI18n()

  // Drill-down : une barre du classement ajoute sa chaîne aux courbes comparées.
  const selectChannel = (channelId: string) =>
    setFilters({ channels: addChannel(filters.channels, channelId) })

  return (
    <div className="layout">
      <a className="skip-link" href="#graphiques">
        {m.skipLink}
      </a>

      <header className="header">
        <div className="header-tools">
          <div role="group" aria-label={m.languageLabel} className="lang-switch">
            {LANGS.map((code) => (
              <button
                key={code}
                type="button"
                lang={code}
                aria-pressed={lang === code}
                // Le nom accessible contient le texte visible (WCAG 2.5.3, commande vocale).
                aria-label={`${code.toUpperCase()} – ${MESSAGES[code].languageName}`}
                onClick={() => setLang(code)}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="theme-toggle"
            aria-pressed={theme === 'dark'}
            onClick={toggleTheme}
          >
            {m.darkTheme}
          </button>
        </div>
        <h1>{m.title(filters.media)}</h1>
        <p className="subtitle">{m.subtitle}</p>
      </header>

      {/* Colonne de la zone « filters » : borne le panneau collant, qui ne peut plus
          descendre sous les graphiques ni passer sur le footer. */}
      <div className="filters-column">
        <FiltersPanel filters={filters} onChange={setFilters} />
      </div>

      <main className="charts" id="graphiques" tabIndex={-1}>
        <section className="card">
          <h2>{m.timeseriesTitle(filters.granularity, filters.yearFrom, filters.yearTo)}</h2>
          <TimeseriesChart
            channels={filters.channels}
            yearFrom={filters.yearFrom}
            yearTo={filters.yearTo}
            granularity={filters.granularity}
          />
        </section>

        <section className="card">
          <h2>{m.rankingTitle(filters.year)}</h2>
          <p className="card-hint">{m.rankingHint}</p>
          <RankingChart media={filters.media} year={filters.year} onSelectChannel={selectChannel} />
        </section>

        <section className="card">
          <h2>{m.hourlyTitle(filters.yearFrom, filters.yearTo)}</h2>
          <HourlyChart
            media={filters.media}
            yearFrom={filters.yearFrom}
            yearTo={filters.yearTo}
          />
        </section>
      </main>

      <footer className="footer">{m.footer}</footer>
    </div>
  )
}
