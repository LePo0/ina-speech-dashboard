"""Serveur MCP (stdio, lecture seule) sur les données INA du tableau de bord.

Outils :
- describe_schema : tables, colonnes, types et sens, avec les règles de calcul ;
- list_channels   : référentiel des chaînes (réutilise app.queries) ;
- query           : une requête SELECT libre, 200 lignes au plus.

Sécurité, en deux couches :
1. `query` n'accepte qu'une seule instruction, de type SELECT (parseur de DuckDB) ;
2. la connexion de app.db est en lecture seule et sans accès externe : même un SELECT
   ne peut ni écrire, ni lire un fichier (`read_csv('/etc/passwd')`), ni appeler une URL.

Lancement (depuis la racine du repo) :
    claude mcp add ina-speech -- uv run --project api python mcp_server/server.py

En stdio, stdout transporte le protocole : ne jamais y écrire (pas de print).
"""

import sys
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Literal

import duckdb
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

# Le serveur est lancé comme script : on rend le paquet `app` de l'API importable.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "api"))

from app import db, queries

MAX_ROWS = 200

TABLE_DESCRIPTIONS = {
    "speech_agg": "Temps de parole agrégé, une ligne par chaîne x mois x heure.",
    "channels": "Référentiel des chaînes, une ligne par chaîne.",
}

COLUMN_DESCRIPTIONS = {
    ("speech_agg", "channel_id"): "Identifiant de la chaîne (slug), clé vers channels.",
    (
        "speech_agg",
        "month",
    ): "Premier jour du mois (DATE). L'année se déduit avec year(month).",
    ("speech_agg", "hour"): "Début de la tranche horaire (TV 10-23, radio 5-23).",
    ("speech_agg", "male_duration"): "Somme des secondes de parole des hommes.",
    ("speech_agg", "female_duration"): "Somme des secondes de parole des femmes.",
    ("speech_agg", "n_slots"): "Nombre de tranches d'une heure mesurées (échantillon).",
    ("channels", "channel_id"): "Identifiant (slug du nom), ex. tf1, d8-c8.",
    ("channels", "channel_code"): "Code court INA retenu, ex. TF1, C8.",
    ("channels", "channel_name"): "Nom affiché, ex. « D8/C8 ».",
    ("channels", "media_type"): "'tv' ou 'radio'.",
    ("channels", "is_public_channel"): "true pour le service public.",
    ("channels", "first_date"): "Première tranche mesurée.",
    ("channels", "last_date"): "Dernière tranche mesurée.",
    (
        "channels",
        "source_codes",
    ): "Codes INA d'origine, ex. [D8, C+8] pour une chaîne renommée.",
    ("channels", "renamed_on"): "Date du changement de code, NULL si jamais renommée.",
}

RULES = [
    (
        "Part des femmes = sum(female_duration) / NULLIF(sum(male_duration) "
        "+ sum(female_duration), 0). Toujours des sommes, jamais avg() d'une part."
    ),
    "n_slots se somme : sum(n_slots) = nombre de tranches mesurées, pas count(*).",
    (
        "Les données sont échantillonnées (4-5 tranches par chaîne et par jour) : "
        "comparer des parts, pas des volumes d'heures."
    ),
    (
        "Couverture : radio dès 1995 (4 radios publiques) à 2012 selon la chaîne, "
        "TV dès 2010, fin en février 2019. Vérifier first_date avant de comparer."
    ),
    "media_type et is_public_channel ne sont que dans channels : joindre sur channel_id.",
]

mcp = MCPServer(
    name="ina-speech",
    instructions=(
        "Données INA du temps de parole des femmes et des hommes à la télévision et à la "
        "radio (1995-2019). Appeler describe_schema avant d'écrire une requête. "
        + " ".join(RULES)
    ),
)

READ_ONLY = ToolAnnotations(readOnlyHint=True, openWorldHint=False)


@contextmanager
def _cursor() -> Iterator[duckdb.DuckDBPyConnection]:
    """Un cursor par appel d'outil, comme un cursor par requête dans l'API."""
    cur = db.open_db().cursor()  # open_db est idempotent : connexion ouverte une fois
    try:
        yield cur
    finally:
        cur.close()


def _jsonable(value: object) -> object:
    """Convertit les types DuckDB non JSON (dates, décimaux) en valeurs sérialisables."""
    if isinstance(value, date | datetime):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, list):
        return [_jsonable(v) for v in value]
    return value


def check_select(cur: duckdb.DuckDBPyConnection, sql: str) -> None:
    """Lève ToolError sauf pour exactement une instruction de type SELECT.

    ToolError est la seule exception dont le SDK transmet le message au modèle : avec une
    autre, il ne verrait que « Error executing tool query » et ne saurait pas quoi corriger.
    """
    try:
        statements = cur.extract_statements(sql)
    except duckdb.Error as error:
        raise ToolError(f"Requête invalide : {error}") from error
    if len(statements) != 1:
        raise ToolError(f"Une seule instruction attendue, {len(statements)} reçues.")
    if statements[0].type != duckdb.StatementType.SELECT:
        raise ToolError(
            f"Seules les requêtes SELECT sont acceptées (reçu : {statements[0].type.name})."
        )


@mcp.tool(annotations=READ_ONLY)
def describe_schema() -> dict:
    """Décrit les tables (speech_agg, channels) : colonnes, types, sens et règles de calcul.

    À appeler avant d'écrire une requête avec l'outil `query`.
    """
    with _cursor() as cur:
        rows = cur.execute(
            """
            SELECT table_name, column_name, data_type
            FROM information_schema.columns
            WHERE table_schema = 'main'
            ORDER BY table_name, ordinal_position
            """
        ).fetchall()

    tables: dict[str, dict] = {}
    for table, column, data_type in rows:
        entry = tables.setdefault(
            table,
            {
                "name": table,
                "description": TABLE_DESCRIPTIONS.get(table, ""),
                "columns": [],
            },
        )
        entry["columns"].append(
            {
                "name": column,
                "type": data_type,
                "description": COLUMN_DESCRIPTIONS.get((table, column), ""),
            }
        )
    return {"tables": list(tables.values()), "rules": RULES}


@mcp.tool(annotations=READ_ONLY)
def list_channels(media: Literal["tv", "radio"] | None = None) -> list[dict]:
    """Liste les chaînes (identifiant, nom, média, public/privé, période couverte).

    media : "tv" ou "radio" ; sans valeur, renvoie les deux médias.
    """
    medias = [media] if media else ["tv", "radio"]
    with _cursor() as cur:
        channels = [row for m in medias for row in queries.list_channels(cur, m)]
    return [{key: _jsonable(value) for key, value in row.items()} for row in channels]


@mcp.tool(annotations=READ_ONLY)
def query(sql: str) -> dict:
    """Exécute une requête SQL DuckDB en lecture seule et renvoie au plus 200 lignes.

    Une seule instruction, de type SELECT (WITH ... SELECT, FROM ..., DESCRIBE acceptés).
    Tables : speech_agg et channels (voir describe_schema). Pour un classement ou une
    tendance, agréger en SQL plutôt que de rapatrier des lignes brutes.
    """
    with _cursor() as cur:
        check_select(cur, sql)
        try:
            cur.execute(sql)
            columns = [d[0] for d in cur.description] if cur.description else []
            rows = cur.fetchmany(MAX_ROWS + 1)
        except duckdb.Error as error:
            raise ToolError(f"Erreur DuckDB : {error}") from error

    truncated = len(rows) > MAX_ROWS
    rows = rows[:MAX_ROWS]
    return {
        "columns": columns,
        "rows": [[_jsonable(v) for v in row] for row in rows],
        "row_count": len(rows),
        "truncated": truncated,
    }


if __name__ == "__main__":
    mcp.run("stdio")
