# ina-speech-dashboard

Tableau de bord du temps de parole des femmes et des hommes à la télévision et à la radio
(données INA, 1995-2019) : une application web React + FastAPI qui remplace un rapport type Power BI.

**Démo : https://ina-speech-dashboard.vincent-angoulvant.fr** (API sur l'offre gratuite de Render :
le premier chargement après une période d'inactivité prend 30 à 60 secondes.)

## Données

Source : « Temps de parole des hommes et des femmes à la télévision et à la radio »
(INA, data.gouv.fr, Licence Ouverte). Fichier brut : `data/raw/speech.csv` (ignoré par git).

### Structure

- **Grain** : une ligne = une chaîne × un jour × une tranche d'une heure.
- **Volume** : 1 078 801 lignes, 12 colonnes.
- **Période** : jusqu'au 2019-02-28 pour toutes les chaînes encore actives, mais le début varie :
  - radio : 1995 pour France Culture, France Info, France Inter et France Musique ; 2000-2012 pour
    les autres ; les radios privées ont des trous de 3 à 11 mois en 2001-2002 ;
  - TV : 2010 au plus tôt (2011-2012 pour certaines chaînes).
- **Périmètre** : 34 chaînes TV (36 codes) et 21 radios. Deux chaînes TV ont changé de code
  en cours de période : D8 → C+8 (« D8/C8 », 2016-09-05) et ITL → C+N (« I-Télé/CNews »,
  2017-02-25).
- **Heures couvertes** : TV de 10 h à minuit (`hour` 10 → 23), radio de 5 h à minuit (`hour` 5 → 23).
- **Échantillonnage** : toutes les heures ne sont pas mesurées. En moyenne, il y a 4 à 5 tranches
  par chaîne et par jour (contre 14 possibles en TV et 19 en radio). Il faut agréger des sommes de
  durées, jamais des moyennes de parts ni des totaux d'heures.
- **Qualité** : pas de doublon code × date × heure (un seul par nom de chaîne :
  D8/C8 le 2016-09-05 à 17 h), pas de durée négative ni supérieure à 3 600 s.
  305 tranches n'ont aucune parole (homme + femme = 0).
- **Valeurs manquantes** : seule `school_holiday_zones` en contient (58,96 %, jours hors vacances
  scolaires). Toutes les autres colonnes sont complètes.

### Colonnes

| Colonne                | Type DuckDB | Sens |
|------------------------|-------------|------|
| `media_type`           | VARCHAR     | Type de média : `tv` ou `radio`. |
| `channel_code`         | VARCHAR     | Code court de la chaîne (ex. `CHE`). Change quand la chaîne est renommée (D8 → C+8, ITL → C+N) : ce n'est donc pas l'identifiant retenu, voir `channel_id` dans « Décisions prises ». |
| `channel_name`         | VARCHAR     | Nom lisible de la chaîne (ex. `Chérie FM`). |
| `is_public_channel`    | BOOLEAN     | `true` si la chaîne relève du service public. |
| `date`                 | DATE        | Jour de diffusion. |
| `week_day`             | VARCHAR     | Jour de la semaine, en anglais (`Monday` … `Sunday`). |
| `school_holiday_zones` | VARCHAR     | Zones scolaires (A, B, C) en vacances ce jour-là, concaténées : `A`, `AB`, `ABC`, `AC`, `B`, `BC`, `C`. `NULL` hors vacances. |
| `civil_holyday`        | BOOLEAN     | `true` si le jour est férié (orthographe d'origine conservée). |
| `hour`                 | BIGINT      | Début de la tranche horaire (5 = 5 h–6 h, … 23 = 23 h–minuit). |
| `male_duration`        | DOUBLE      | Temps de parole des hommes dans la tranche, en secondes. |
| `female_duration`      | DOUBLE      | Temps de parole des femmes dans la tranche, en secondes. |
| `music_duration`       | DOUBLE      | Temps de musique dans la tranche, en secondes. |

Les trois durées sont en secondes ; leur somme ne dépasse pas 3 600 s par tranche (le reste
correspond à ce qui n'est ni parole détectée ni musique). L'indicateur principal du tableau de bord
est la part de parole féminine : `female_duration / (male_duration + female_duration)`.

### Décisions prises

| Sujet | Décision | Où |
|-------|----------|----|
| Tranches sans parole | Gardées. Part calculée avec `NULLIF(dénominateur, 0)` → `null` si le dénominateur vaut 0 | Requêtes de l'API |
| Chaînes renommées | Une seule chaîne : D8 et C+8 → code `C8`, nom « D8/C8 » ; ITL et C+N → code `ITL`, nom « I-Télé/CNews ». Code d'origine gardé dans `source_codes`, date du changement dans `renamed_on` pour annoter la courbe | `clean`, `build_channels` |
| Tranche en double (2016-09-05, 17 h) | On garde le code le plus récent | `clean` |
| Identifiant | `channel_id` = slug de `channel_name` (`d8-c8`, `cherie-fm`) ; le front affiche `channel_name` | `clean` |
| Grain | Chaîne × mois × heure ; l'année se déduit du mois | `aggregate` |
| Mesures | Sommes de durées + nombre de tranches, jamais de parts stockées | `aggregate` |
| `media_type`, `is_public_channel` | Seulement dans `channels` ; l'API fait une jointure sur `channel_id` | `build_channels` |
| `music_duration` | Écartée : aucun graphique ne l'utilise | README |
| `week_day`, `civil_holyday`, `school_holiday_zones` | Écartées | README, « Prochaines étapes » |
| Trous de couverture | Pas de ligne = pas d'échantillon ; courbe coupée côté front | Front |

## API

| Endpoint | Paramètres | Réponse | Usage |
|----------|------------|---------|-------|
| `GET /api/v1/channels` | `media` | `list[Channel]` | Référentiel : nom, média, public/privé, période couverte |
| `GET /api/v1/timeseries` | `channels` (≤ 5), `year_from`, `year_to`, `granularity` (`year` ou `month`) | `list[ChannelSeries]` | Graphique 1 : part de femmes par année ou par mois |
| `GET /api/v1/ranking` | `media`, `year` | `list[RankingItem]` | Graphique 2 : classement des chaînes |
| `GET /api/v1/hourly` | `media`, `year_from`, `year_to` | `list[HourPoint]` | Graphique 3 : part de femmes par heure |

Schémas dans `api/app/models.py`. `GET /api/health` est hors version ; les anciennes routes
`/api/<endpoint>` restent servies, marquées dépréciées (en-têtes `Deprecation` et `Link`).

## Front

Une page, trois graphiques, filtres à gauche. Lancer l'API (`uv run fastapi dev app/main.py`
depuis `api/`) puis le front (`npm run dev` depuis `web/`) : Vite relaie `/api` vers le port 8000.

```
web/src/api/          types (miroir de models.py), client fetch, hooks TanStack Query
web/src/filters/      filtres <-> query string (urlState.ts), hook useFilters
web/src/components/   FiltersPanel, ChartState (chargement / erreur / aucune donnée)
web/src/charts/       un composant par graphique ; options ECharts dans options.ts
```

Exemple de lien partageable :
`/?media=tv&year=2018&year_from=2010&year_to=2019&granularity=year&channels=tf1&channels=france-2`

Pour voir une courbe coupée : radio, par mois, 2001-2002, RFM ou RTL 2 (11 mois sans mesure).

## Serveur MCP

Serveur [MCP](https://modelcontextprotocol.io) en lecture seule : interroger les données depuis
Claude (ou tout client MCP) en langage naturel.

Le serveur est déclaré dans [`.mcp.json`](.mcp.json) à la racine : Claude Code (CLI ou extension
VS Code) le propose à l'ouverture du projet, il suffit d'approuver. Sans ce fichier, avec la CLI
`claude` installée, depuis la racine du repo :

```bash
claude mcp add ina-speech -- uv run --project api python mcp_server/server.py
```

| Outil | Rôle |
|-------|------|
| `describe_schema` | Tables, colonnes, types, sens, et règles de calcul (sommes, `NULLIF`, couverture) |
| `list_channels` | Référentiel des chaînes (réutilise `queries.list_channels`), par média ou tous |
| `query` | Une requête `SELECT` libre, 200 lignes au plus, avec indication de troncature |

Exemples de questions : « Quelle radio a la plus forte part de parole des femmes en 2018 ? »,
« Compare TF1 et France 2 le soir (20 h-22 h) depuis 2010 ».

## Docker

```bash
docker compose up --build
```

- Front : http://localhost:8080 (nginx sert le build Vite et relaie `/api` vers l'API)
- API : http://localhost:8000/docs

L'image de l'API se construit depuis la racine du repo (elle embarque `data/*.parquet`) :
`docker build -f api/Dockerfile -t ina-speech-api .`. Le port d'écoute vient de `PORT`
(8000 par défaut), comme l'attendent les hébergeurs de conteneurs.

## Déploiement

Deux hébergeurs gratuits, sans carte bancaire : l'API sur Render (conteneur Docker), le front sur
Cloudflare Pages (fichiers statiques). Les deux redéploient à chaque push sur `main`.

1. **API sur Render** : New → Blueprint → ce repo. Render lit [`render.yaml`](render.yaml) et
   demande `FRONT_ORIGIN` (l'URL Pages de l'étape 2, par exemple
   `https://ina-speech-dashboard.pages.dev`, sans `/` final). L'API répond sur
   `https://<service>.onrender.com/api/health`.
2. **Front sur Cloudflare Pages** : Workers & Pages → Create → Pages → Connect to Git → ce repo.
   - Framework preset : Vite ; Root directory : `web` ; Build command : `npm run build` ;
     Build output : `dist`
   - Variables : `VITE_API_URL` = URL Render (sans `/` final), `NODE_VERSION` = `22`
3. Si l'URL Pages diffère de celle saisie à l'étape 1, corriger `FRONT_ORIGIN` sur Render.

L'offre gratuite de Render met le service en veille après 15 minutes sans requête : le premier
appel suivant prend 30 à 60 secondes, le temps de redémarrer le conteneur.

## Choix techniques

- **DuckDB en lecture seule sur des Parquet** : `read_only=True` n'existe que pour une base sur
  fichier. Au démarrage, `db.py` copie les Parquet dans un `.duckdb` temporaire, puis le rouvre en
  lecture seule et sans accès externe (`enable_external_access=false`). Aucune écriture ni lecture de
  fichier arbitraire n'est possible, y compris par l'outil `query` du serveur MCP.
- **Paramètres de l'API** : liste de chaînes en paramètre répété (`?channels=tf1&channels=france-2`,
  format natif de FastAPI et de `URLSearchParams`), 5 au plus ; années bornées à 1995-2019 et
  incluses ; `year_from > year_to` → 422. Une chaîne inconnue ou sans mesure est absente de la
  réponse plutôt qu'en erreur.
- **Filtres dans l'URL sans routeur** : une seule page, donc pas de React Router. `useFilters` lit
  `location.search` avec `useSyncExternalStore` et écrit avec `history.pushState` (le bouton
  « précédent » annule un changement de filtre). Mêmes noms de paramètres que l'API ; toute valeur
  invalide d'un lien est remplacée par le défaut.
- **TanStack Query** : `staleTime: Infinity` (données figées en 2019) et `keepPreviousData` : au
  changement de filtre, l'ancien graphique reste affiché, atténué, jusqu'à l'arrivée des nouvelles
  données.
- **ECharts à la carte** : `echarts/core` + les seuls modules utilisés (line, bar, grid, legend,
  tooltip, title, markLine). Bundle de 840 Ko (276 Ko gzip) au lieu de 1,4 Mo avec l'import complet.
- **API en dev par proxy Vite** : même origine, donc pas de CORS en local ; en production,
  `VITE_API_URL` pointe vers l'API et `FRONT_ORIGIN` côté API autorise le front.

- **Évolution mensuelle sur demande** : sélecteur « Par année / Par mois » plutôt qu'un basculement
  automatique selon la période, pour que le graphique garde le même sens. Au grain annuel, aucune
  chaîne n'a d'année entièrement manquante ; le grain mensuel montre les trous (radios privées en
  2001-2002) et les démarrages. Un mois repose parfois sur peu de tranches : sous 5 tranches, le
  point est affiché en pâle et signalé « estimation fragile » dans le tooltip.

- **MCP en deux couches de sécurité** : `query` n'accepte qu'une instruction, de type `SELECT`
  (`extract_statements` de DuckDB, qui repère aussi `SELECT 1; DROP …`) ; et la connexion partagée
  avec l'API est en lecture seule et sans accès externe, ce qui bloque aussi les `SELECT` piégés
  (`read_csv('/etc/passwd')`, URL). Les refus sont levés en `ToolError`, seule exception dont le SDK
  transmet le message au modèle. SDK `mcp` 2.x : `FastMCP` y est devenu `MCPServer`.

- **Docker** : image de l'API construite depuis la racine (elle a besoin de `api/` et `data/`),
  dépendances installées par `uv sync --locked --no-dev`, utilisateur non-root, conteneur en
  `read_only` avec un `tmpfs` sur `/tmp` (où `db.py` crée la base temporaire). nginx sert le front
  et relaie `/api` : même origine, pas de CORS, `VITE_API_URL` vide. La CI construit les deux
  images, démarre la stack et interroge l'API à travers nginx.

- **Déploiement** : Render pour l'API (image Docker telle quelle, `PORT` fourni par Render,
  blueprint versionné dans `render.yaml`) et Cloudflare Pages pour le front (CDN, build Vite à
  chaque push). Deux origines en production, d'où `VITE_API_URL` et `FRONT_ORIGIN` ; le compose
  local garde la même origine grâce à nginx.

- **Drill-down et exports sans nouvel endpoint** : un clic sur une barre du classement ajoute la
  chaîne aux courbes (la plus ancienne sort au-delà de 5, pour que le clic ait toujours un effet).
  Chaque graphique exporte ses données déjà chargées en CSV (RFC 4180, BOM UTF-8 pour Excel,
  parts entre 0 et 1 non arrondies) et son rendu en PNG (`getDataURL` d'ECharts, résolution
  doublée).

- **Cache HTTP, versioning, temps de réponse** : les données sont figées, donc chaque réponse
  `/api/v1` porte un `ETag` (empreinte des Parquet + commit déployé) ; un navigateur qui le renvoie
  reçoit un 304 sans requête SQL. `Cache-Control` vaut `no-cache` en dev (revalidation à chaque
  appel) et un jour en production (`CACHE_MAX_AGE`). Compression gzip au-delà de 1 Ko (5 chaînes × 108 mois : 37 Ko → 7,5 Ko). Le
  middleware de cache est en ASGI pur : avec `@app.middleware("http")`, la réponse passe en flux
  et gzip compresse même les petites réponses. Préfixe `/api/v1` avec les anciennes routes gardées
  en dépréciées, car front et API se déploient séparément. En-tête `Server-Timing` et une ligne de
  log par requête avec sa durée.

- **E2E Playwright contre la stack Docker** : le job CI qui démarre déjà le compose lance aussi
  les tests de bout en bout, donc nginx, l'API et les vraies données sont dans la boucle. Chromium
  seul (une application interne n'a pas besoin de la matrice des navigateurs). Les graphiques
  sont des canvas : le drill-down se teste par un clic aux coordonnées de la première barre,
  réessayé tant que l'animation d'entrée n'est pas finie. L'état d'erreur se teste en simulant
  une API en panne (`page.route`).

- **Accessibilité (WCAG 2.1 AA / RGAA) et thèmes** : sous chaque graphique, un tableau des mêmes
  données (alternative textuelle détaillée d'un canvas) ; public / privé distingués aussi par des
  hachures ; contrastes calculés pour les deux thèmes (texte ≥ 4,5:1, barres, courbes et bordures
  de contrôles ≥ 3:1) ; lien d'évitement, focus visible, animations coupées si le système demande
  moins de mouvement. Thème sombre selon le système, bouton pour forcer, choix mémorisé dans le
  navigateur et pas dans l'URL (préférence, pas vue). Une palette TypeScript unique alimente les
  variables CSS et deux thèmes ECharts enregistrés. Un audit axe-core tourne en E2E dans les deux
  thèmes ; il a trouvé un `<select>` sans nom accessible, corrigé. Un audit automatique ne couvre
  qu'une partie des critères : pas de test manuel au lecteur d'écran à ce stade.

- **i18n FR / EN sans bibliothèque** : un objet par langue derrière une interface `Messages`
  (TypeScript refuse une clé manquante, pluriels et formats sont des fonctions), passé aux
  composants par `useI18n` et aux fonctions pures (options ECharts, tableaux) en paramètre. La
  langue est dans l'URL (`?lang=en`, français par défaut) : un lien partagé garde sa langue et un
  changement de filtre ne la perd pas. `<html lang>` et le titre de l'onglet suivent. Restent en
  français : noms de chaînes, messages d'erreur de l'API, nom de la source. Une troisième langue
  (allemand) = un objet de plus dans `messages.ts`.

## Vers la cible

Ce projet est une maquette à l'échelle d'un week-end : un seul jeu de données public, sans
utilisateurs ni secrets. Voici comment chaque brique se transposerait dans une plateforme de
production (Azure, Databricks, SSO), et ce qui changerait dans le code.

| Ici | En production | Ce qui change |
|-----|---------------|---------------|
| CSV → `build_data.py` → Parquet versionné | Vues SQL Databricks gouvernées par Unity Catalog, maintenues par l'équipe data engineering | Plus de script local : le contrat devient le schéma des vues (colonnes, grain, fraîcheur), revu avec l'équipe data |
| DuckDB en mémoire, lu au démarrage | DuckDB en **cache analytique embarqué** : un job planifié exporte les agrégats des vues en Parquet (stockage Azure), l'API les recharge à chaque nouvelle version | `db.open_db()` lit depuis le stockage au lieu de `data/` ; l'empreinte des Parquet, déjà dans l'`ETag`, invalide les caches navigateur à chaque rafraîchissement |
| — | Requête directe au SQL warehouse pour ce qui ne tient pas en cache (détail fin, données du jour) | Une seconde implémentation de `queries.py` avec `databricks-sql-connector`, paramètres nommés (`:media`) ; même règle qu'ici : jamais de SQL concaténé |
| Render (conteneur Docker) | Azure App Service pour conteneurs, image dans Azure Container Registry | Même image ; `WEBSITES_PORT` à la place de `PORT`, sonde sur `/api/health`, slots de déploiement pour basculer sans coupure |
| Cloudflare Pages | Azure Static Web Apps, ou le CDN déjà en place dans le groupe | Rien dans le code : `VITE_API_URL` au build |
| Variables d'environnement Render | Key Vault, lu par identité managée | Les réglages d'App Service référencent Key Vault ; l'accès à Databricks passe par un principal de service (OAuth), pas par un jeton personnel |
| API publique en lecture | SSO Entra ID | Front : MSAL (`@azure/msal-react`), code d'autorisation + PKCE. API : une dépendance FastAPI qui valide le JWT (émetteur, audience, signature via les clés publiques d'Entra) et les rôles d'application par route |
| `Cache-Control: public, max-age=86400` | Réponses authentifiées | Passer en `private` : une réponse liée à un utilisateur ne doit pas être gardée par un cache partagé. L'`ETag` et le 304 restent valables |
| Log par requête + `Server-Timing` | Application Insights (Azure Monitor) | Distribution OpenTelemetry d'Azure côté API (requêtes, durées SQL, erreurs), suivi des erreurs côté front, alertes sur la latence et le taux d'erreur |
| GitHub Actions : lint, tests, E2E sur le compose | Même pipeline, plus le déploiement | Connexion à Azure par fédération OIDC (aucun secret stocké), environnements GitHub avec validation, Playwright rejoué sur le slot de préproduction avant bascule |
| Routes `/api/v1` | Plusieurs fronts et versions en parallèle | Déjà en place : une `v2` cohabite avec la `v1` dépréciée (`Deprecation`, `Link`) le temps de la migration |
| Pas de base relationnelle | PostgreSQL pour l'état applicatif | Vues enregistrées, favoris, annotations des équipes métier ; les données d'audience, elles, restent dans Databricks |

**Ce qui ne change pas** : le découpage `queries.py` / endpoints / modèles Pydantic, les agrégats
faits en SQL et pas dans le navigateur, les filtres dans l'URL, les trois états de chaque
graphique, l'accessibilité et les tests. Le serveur MCP suit le même chemin : il réutilise
`queries.py`, donc il interrogerait les vues gouvernées avec les droits du principal de service,
toujours en lecture seule.

**Limites assumées de la maquette** : 130 000 lignes agrégées tiennent en mémoire, ce qui ne
dit rien du comportement sur des milliards de lignes d'audience. La question du grain d'agrégat
exporté vers le cache (et donc de ce qui part en requête directe) se tranche avec les usages
réels. Pas d'authentification, pas de gestion des droits par équipe, pas de test de charge.

## Prochaines étapes

- Drill-down au clavier : un bouton « Comparer » par ligne du tableau du classement (le clic sur
  le canvas n'est accessible qu'à la souris ; les cases à cocher des filtres font la même chose).
- Allemand (`de`) dans `messages.ts`, relu par un germanophone ; messages d'erreur de l'API
  traduits (codes d'erreur côté API, textes côté front).
- Retirer les routes `/api/<endpoint>` dépréciées une fois le front en `/api/v1` déployé.
- Exploiter `week_day`, `civil_holyday` et `school_holiday_zones` (écartées du Parquet) : part de
  parole féminine selon le jour de la semaine, les jours fériés et les vacances scolaires.
