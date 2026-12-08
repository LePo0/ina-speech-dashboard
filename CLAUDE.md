# CLAUDE.md — ina-speech-dashboard

## Contexte

Mini-projet portfolio de Vincent, construit en un week-end pour préparer un échange sur une mission
« Full Stack Data Web » (React/TS + FastAPI, équipe Data Platform d'un groupe audiovisuel).
Il reproduit la mission en miniature : remplacer un rapport type Power BI par une application web.

Données : « Temps de parole des hommes et des femmes à la télévision et à la radio » (INA, data.gouv.fr,
Licence Ouverte). 34 chaînes TV (36 codes : D8 → C+8, ITL → C+N), 21 radios, jusqu'en février 2019.
Radio depuis 1995 (4 radios publiques) à 2012, TV depuis 2010. Tranches d'une heure échantillonnées
(4-5 par chaîne et par jour) : TV de 10 h à minuit, radio de 5 h à minuit. Identifiant de chaîne :
`channel_id`, slug de `channel_name`. Voir « Données » dans le README.

<!-- ## Règle n°1 : qui écrit quoi

Vincent écrit lui-même :

- les objets `option` ECharts dans `web/src/charts/`

(`api/app/queries.py` et `api/app/main.py` ont finalement été écrits avec Claude, à la demande
de Vincent.)

Pour ces fichiers, Claude **n'écrit pas le code à sa place**. Claude peut : expliquer une notion,
pointer un bug, relire, poser des questions, proposer une piste en pseudo-code ou en une phrase.

Claude peut écrire directement : configuration, boilerplate, CI, Dockerfile, docker-compose,
tests (à partir d'un comportement décrit par Vincent), README, styles, serveur MCP.

En cas de doute sur la catégorie d'un fichier : demander avant d'écrire. -->

## Stack

- **API** : Python 3.12, FastAPI, DuckDB, Pydantic v2, pytest, ruff, gestion des dépendances avec `uv`
- **Front** : Vite, React, TypeScript, ECharts (`echarts-for-react`), TanStack Query, vitest, eslint,
  Playwright (E2E)
- **Données** : CSV brut → Parquet agrégé via `scripts/build_data.py`
- **MCP** : SDK Python `mcp` 2.x (`MCPServer`, ex-`FastMCP`, transport stdio), lecture seule ;
  refus levés en `ToolError` (seule exception dont le message parvient au modèle)
- **CI/CD** : GitHub Actions ; front sur Cloudflare, API en conteneur Docker

## Structure

```
api/app/main.py        FastAPI : lifespan, CORS, routes
api/app/db.py          connexion DuckDB read_only + cursor par requête
api/app/queries.py     SQL paramétré, partagé avec le serveur MCP
api/app/models.py      schémas Pydantic des réponses
api/tests/             pytest + fixture Parquet minuscule
web/src/api/           client HTTP + types alignés sur les modèles Pydantic
web/src/charts/        un composant par graphique
web/src/components/    filtres, états (chargement, erreur, vide)
mcp_server/server.py   outils describe_schema, list_channels, query
.mcp.json              déclaration du serveur MCP pour Claude Code (approuvée à l'ouverture)
scripts/build_data.py  CSV → data/speech_agg.parquet
data/raw/              CSV bruts (ignorés par git)
```

## Commandes

```bash
# Données
uv run --project api python scripts/build_data.py

# API (depuis api/)
uv run fastapi dev app/main.py          # http://localhost:8000/docs
uv run pytest
uv run ruff check . && uv run ruff format --check .

# Front (depuis web/)
npm run dev                              # http://localhost:5173
npm run lint && npx tsc --noEmit
npx vitest run
npm run build
npm run e2e                              # Playwright, stack sur :8080 (docker compose)

# Tout en local
docker compose up --build

# MCP : déclaré dans .mcp.json (rien à lancer) ; sinon, avec la CLI claude installée :
claude mcp add ina-speech -- uv run --project api python mcp_server/server.py
```

## Conventions — à respecter sans exception

### SQL / DuckDB
- **Toujours des requêtes paramétrées** (`?` + liste de paramètres). Jamais de f-string ni de
  concaténation dans du SQL.
- Connexion ouverte une fois au démarrage avec `read_only=True` ; un `con.cursor()` par requête.
- Les agrégats lourds sont faits en SQL, pas en Python ni dans le navigateur.

### FastAPI
- Endpoints en `def` (pas `async def`) : DuckDB est synchrone, FastAPI les exécute dans son threadpool.
- Chaque route a un `response_model` Pydantic.
- Paramètres validés : `Literal["tv", "radio"]`, `Query(ge=1995, le=2019)`, listes bornées (5 chaînes max).
- CORS limité à l'URL du front (variable d'environnement `FRONT_ORIGIN`), jamais `*`.
- Routes de données sous `/api/v1` (`/api/health` hors version) ; les routes `/api/*` sans
  version sont dépréciées, à ne plus utiliser.

### Front
- Les filtres vivent dans l'URL (query string) : une vue = un lien partageable.
- Chaque graphique gère trois états : chargement, erreur, aucune donnée.
- Pas de `any` en TypeScript.
- Aucun texte d'interface en dur : tout passe par `src/i18n/messages.ts` (FR et EN).
- Agréger côté API plutôt qu'envoyer des milliers de points ; `sampling: 'lttb'` sur les courbes si besoin.

### MCP
- Outil `query` : `SELECT` uniquement (refuser le reste), connexion read_only, 200 lignes maximum.
- Réutiliser les fonctions de `queries.py`, ne pas dupliquer le SQL.

### Git
- Commits petits et fréquents, messages en français à l'impératif : `api: ajoute /api/v1/ranking`.
- Préfixes : `api:`, `web:`, `data:`, `ci:`, `mcp:`, `docs:`.
- Jamais de secret ni de CSV brut dans le repo.

## Définition de « terminé » pour une tâche

1. Ça marche en local.
2. Tests et lint passent.
3. Commité avec un message clair.
4. Si un choix technique a été fait, une ligne dans la section « Choix techniques » du README.

## Comportement attendu de Claude

- Avant de modifier plusieurs fichiers, annoncer le plan en 3-5 lignes.
- Ne pas ajouter de dépendance sans le dire.
- Ne pas élargir le périmètre : 4 endpoints, 3 graphiques, 1 page. Les idées en plus vont dans
  « Prochaines étapes » du README.
- Le week-end est limité : si une tâche dépasse 1 h, le signaler et proposer une version réduite.