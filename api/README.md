# API — ina-speech-dashboard

API FastAPI en lecture seule sur les Parquet produits par `scripts/build_data.py`.
Vue d'ensemble du projet, données et choix techniques : [README racine](../README.md).

## Prérequis

- [uv](https://docs.astral.sh/uv/) (installe Python 3.12 et les dépendances)
- `data/speech_agg.parquet` et `data/channels.parquet` : versionnés dans le repo, ou
  régénérés depuis la racine avec `uv run --project api python scripts/build_data.py`
  (nécessite le CSV brut dans `data/raw/`)

## Commandes (depuis `api/`)

```bash
uv sync                                  # dépendances
uv run fastapi dev app/main.py           # http://localhost:8000/docs (rechargement auto)
uv run pytest                            # tests
uv run ruff check . && uv run ruff format --check .
```

## Variables d'environnement

| Variable | Défaut | Rôle |
|----------|--------|------|
| `DATA_DIR` | `<repo>/data` | Dossier des deux Parquet |
| `FRONT_ORIGIN` | `http://localhost:5173` | Seule origine autorisée par le CORS |
| `CACHE_MAX_AGE` | `0` | Cache navigateur des réponses `/api/v1`, en secondes (`0` : `no-cache`, revalidation par ETag) |
| `RENDER_GIT_COMMIT` | `dev` | Fourni par Render : commit déployé, inclus dans l'ETag |
| `PORT` | `8000` | Port d'écoute dans l'image Docker |

## Endpoints

Routes de données sous `/api/v1`, `/api/health` hors version. Documentation interactive :
`/docs`. Les anciennes routes `/api/<endpoint>` répondent toujours, marquées `deprecated` dans
OpenAPI et avec les en-têtes `Deprecation: true` et `Link: </api/v1>; rel="successor-version"`.

| Route | Paramètres | Réponse |
|-------|------------|---------|
| `GET /api/health` | — | `{"status": "ok"}` |
| `GET /api/v1/channels` | `media` (`tv` \| `radio`) | chaînes, période couverte, date de changement de code |
| `GET /api/v1/timeseries` | `channels` (1 à 5, répété), `year_from`, `year_to`, `granularity` (`year` \| `month`) | une série par chaîne |
| `GET /api/v1/ranking` | `media`, `year` | chaînes triées par part décroissante |
| `GET /api/v1/hourly` | `media`, `year_from`, `year_to` | part par heure de la journée |

Années entre 1995 et 2019, bornes incluses ; `year_from > year_to` ou paramètre invalide → 422.

```bash
curl "http://localhost:8000/api/v1/timeseries?channels=tf1&channels=france-2&year_from=2015&year_to=2018"
```

`female_share` vaut `female / (male + female)` entre 0 et 1, ou `null` si aucune parole n'a été
mesurée. `n_slots` est le nombre de tranches d'une heure mesurées derrière chaque valeur.

## Cache et observabilité

- `ETag` faible = empreinte des Parquet + commit ; `If-None-Match` identique → 304 sans requête SQL.
- `Cache-Control` : `no-cache` par défaut, `public, max-age=86400` en production.
- gzip au-delà de 1 Ko.
- `Server-Timing: app;dur=…` sur chaque réponse (onglet Réseau du navigateur) et une ligne de log
  `GET /api/v1/ranking?media=tv&year=2018 200 3.1 ms` (sauf `/api/health`).

## Structure

```
app/main.py      lifespan, middlewares (cache HTTP, gzip, CORS, temps de réponse), routes v1
app/db.py        connexion DuckDB partagée : lecture seule, sans accès externe, un cursor par requête
app/queries.py   requêtes SQL paramétrées, partagées avec le serveur MCP
app/models.py    schémas Pydantic des réponses (miroir : web/src/api/types.ts)
tests/           pytest, sur une fixture Parquet générée à la volée
```

`db.py` copie les Parquet dans un fichier `.duckdb` temporaire au démarrage, puis le rouvre avec
`read_only=True` et `enable_external_access=false` : ni écriture, ni lecture de fichier, ni URL.

## Tests

| Fichier | Ce qu'il couvre |
|---------|-----------------|
| `tests/conftest.py` | Fixture Parquet (5 chaînes, 11 lignes) et tableau des résultats attendus |
| `tests/test_db.py` | Lecture seule, accès externe refusé, cursors indépendants |
| `tests/test_queries.py` | Calculs : sommes et non moyennes, `sum(n_slots)`, `null`, bornes, granularité |
| `tests/test_api.py` | Routes, sérialisation JSON, validation (422), CORS |
| `tests/test_mcp.py` | Outils du serveur MCP et refus de tout ce qui n'est pas un `SELECT` |

La fixture `client` (TestClient FastAPI) et la fixture `cur` (cursor DuckDB) sont définies dans
`conftest.py`. La racine du repo est dans le `pythonpath` de pytest pour importer `mcp_server`.
