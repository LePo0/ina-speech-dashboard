"""Tests du serveur MCP (mcp_server/server.py) sur la fixture de conftest.py.

Les outils sont appelés directement (le décorateur renvoie la fonction), puis via le
serveur pour vérifier leur enregistrement.
"""

import asyncio

import duckdb
import pytest
from mcp.server.mcpserver.exceptions import ToolError
from mcp_server import server

from tests.conftest import CHANNELS


@pytest.fixture(autouse=True)
def _base(database: duckdb.DuckDBPyConnection) -> None:
    """La connexion partagée est ouverte sur la fixture : le serveur la réutilise."""


def test_outils_enregistres() -> None:
    tools = asyncio.run(server.mcp.list_tools())
    assert {t.name for t in tools} == {"describe_schema", "list_channels", "query"}
    assert all(t.annotations and t.annotations.read_only_hint for t in tools)


# describe_schema


def test_describe_schema() -> None:
    schema = server.describe_schema()
    tables = {t["name"]: t for t in schema["tables"]}
    assert set(tables) == {"speech_agg", "channels"}
    columns = {c["name"]: c for c in tables["speech_agg"]["columns"]}
    assert columns["female_duration"]["type"] == "DOUBLE"
    assert "femmes" in columns["female_duration"]["description"]
    assert any("NULLIF" in rule for rule in schema["rules"])


def test_describe_schema_toutes_colonnes_documentees() -> None:
    for table in server.describe_schema()["tables"]:
        for column in table["columns"]:
            assert column["description"], (
                f"{table['name']}.{column['name']} sans description"
            )


# list_channels


def test_list_channels_tous_medias() -> None:
    assert len(server.list_channels()) == len(CHANNELS)


def test_list_channels_filtre_et_dates_json() -> None:
    channels = {c["channel_id"]: c for c in server.list_channels("tv")}
    assert set(channels) == {"tf1", "france-2", "d8-c8"}
    assert (
        channels["d8-c8"]["renamed_on"] == "2016-09-05"
    )  # chaîne ISO, pas un objet date


# query : requêtes acceptées


def test_query_select() -> None:
    result = server.query(
        """
        SELECT channel_id,
               sum(female_duration) / NULLIF(sum(male_duration + female_duration), 0) AS share
        FROM speech_agg WHERE year(month) = 2018 AND channel_id = 'tf1'
        GROUP BY channel_id
        """
    )
    assert result["columns"] == ["channel_id", "share"]
    assert result["rows"][0][1] == pytest.approx(0.4375)
    assert result["truncated"] is False


def test_query_with_et_dates() -> None:
    result = server.query(
        "WITH c AS (SELECT * FROM channels) SELECT renamed_on FROM c WHERE channel_id = 'd8-c8'"
    )
    assert result["rows"] == [["2016-09-05"]]


def test_query_limite_a_200_lignes() -> None:
    result = server.query("SELECT * FROM range(500)")
    assert result["row_count"] == server.MAX_ROWS
    assert result["truncated"] is True


def test_query_cursor_reutilisable_apres_troncature() -> None:
    server.query("SELECT * FROM range(500)")
    assert server.query("SELECT 1 AS x")["rows"] == [[1]]


# query : requêtes refusées


@pytest.mark.parametrize(
    "sql",
    [
        "INSERT INTO channels (channel_id) VALUES ('x')",
        "DELETE FROM speech_agg",
        "DROP TABLE channels",
        "CREATE TABLE pirate AS SELECT 1",
        "COPY channels TO 'fuite.csv'",
        "PRAGMA database_list",
        "ATTACH 'autre.duckdb'",
        "SET enable_external_access = true",
        "SELECT 1; DROP TABLE channels",
        "",
        "SELEC * FROM channels",
    ],
)
def test_query_refuse_tout_sauf_un_select(sql: str) -> None:
    with pytest.raises(ToolError):
        server.query(sql)


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM read_csv('/etc/passwd')",
        "SELECT * FROM read_parquet('https://example.com/x.parquet')",
        "SELECT * FROM glob('*')",
    ],
)
def test_query_select_sans_acces_externe(sql: str) -> None:
    """Ces requêtes sont bien des SELECT : c'est la connexion qui les bloque."""
    with pytest.raises(ToolError, match="Erreur DuckDB"):
        server.query(sql)
