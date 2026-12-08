# Front — ina-speech-dashboard

Une page React + TypeScript (Vite) : trois graphiques ECharts et un panneau de filtres.
Vue d'ensemble du projet, données et choix techniques : [README racine](../README.md).

## Commandes (depuis `web/`)

```bash
npm install
npm run dev        # http://localhost:5173 ; /api est relayé vers http://localhost:8000
npm test           # vitest
npm run lint       # eslint
npm run build      # tsc -b (types) + vite build -> dist/
```

L'API doit tourner en parallèle pour `npm run dev` (voir [api/README.md](../api/README.md)).

## Variables d'environnement

| Variable | Défaut | Rôle |
|----------|--------|------|
| `VITE_API_URL` | vide | URL de l'API en production. Vide en dev : le proxy Vite relaie `/api`. |

Modèle : [`.env.example`](.env.example). La valeur est lue au **build** (`import.meta.env`).

## Structure

```
src/api/          types (miroir de api/app/models.py), client fetch, un hook TanStack Query par endpoint
src/filters/      filtres <-> query string (urlState.ts) et hook useFilters
src/components/   FiltersPanel, ChartState (chargement / erreur / aucune donnée)
src/charts/       un composant par graphique, options ECharts (options.ts), modules ECharts (echarts.ts)
```

## Filtres dans l'URL

Une vue = un lien partageable. Mêmes noms que les paramètres de l'API :

```
/?media=tv&year=2018&year_from=2010&year_to=2019&granularity=year&channels=tf1&channels=france-2
```

Toute valeur invalide est remplacée par le défaut ; le bouton « précédent » du navigateur annule
le dernier changement de filtre (`history.pushState`).

## Graphiques

| Composant | Endpoint | Option |
|-----------|----------|--------|
| `TimeseriesChart` | `/api/v1/timeseries` | `timeseriesOption` : une courbe par chaîne, par année ou par mois |
| `RankingChart` | `/api/v1/ranking` | `rankingOption` : barres horizontales, public / privé |
| `HourlyChart` | `/api/v1/hourly` | `hourlyOption` : une barre par heure |

Les fonctions d'`options.ts` sont pures et testées, y compris par un rendu SVG réel d'ECharts.
ECharts est importé à la carte (`echarts.ts`) : un module non enregistré (`dataZoom`,
`visualMap`…) est ignoré **sans erreur**, il faut l'ajouter à `echarts.use([...])`.

## Tests

| Fichier | Ce qu'il couvre |
|---------|-----------------|
| `src/filters/urlState.test.ts` | Lecture / écriture de l'URL, valeurs invalides, aller-retour |
| `src/api/client.test.ts` | Construction des URL, messages d'erreur FastAPI |
| `src/components/ChartState.test.tsx` | Les trois états et l'attente sans chaîne choisie |
| `src/charts/options.test.ts` | Années / mois manquants à `null`, points fragiles, rendu SVG |
