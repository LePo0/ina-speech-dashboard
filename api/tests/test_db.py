"""Protections de la connexion DuckDB (db.py) et cohérence de la fixture."""

import duckdb
import pytest

from tests.conftest import CHANNELS, SPEECH_AGG


def test_tables_chargees(cur: duckdb.DuckDBPyConnection) -> None:
    assert cur.execute("SELECT count(*) FROM channels").fetchall() == [(len(CHANNELS),)]
    assert cur.execute("SELECT count(*) FROM speech_agg").fetchall() == [
        (len(SPEECH_AGG),)
    ]


@pytest.mark.parametrize(
    "sql",
    [
        "CREATE TABLE pirate (a INTEGER)",
        "INSERT INTO channels (channel_id) VALUES ('x')",
        "DELETE FROM speech_agg",
        "DROP TABLE channels",
    ],
)
def test_ecriture_refusee(cur: duckdb.DuckDBPyConnection, sql: str) -> None:
    with pytest.raises(duckdb.Error):
        cur.execute(sql)


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM read_csv('/etc/passwd')",
        "SELECT * FROM read_parquet('https://example.com/x.parquet')",
        "COPY channels TO 'fuite.csv'",
        "SET enable_external_access = true",
    ],
)
def test_acces_externe_refuse(cur: duckdb.DuckDBPyConnection, sql: str) -> None:
    with pytest.raises(duckdb.Error):
        cur.execute(sql)


def test_cursors_independants(database: duckdb.DuckDBPyConnection) -> None:
    """Deux cursors lisent en parallèle sans se gêner (un par requête HTTP)."""
    a, b = database.cursor(), database.cursor()
    try:
        a.execute("SELECT channel_id FROM channels ORDER BY channel_id")
        b.execute("SELECT count(*) FROM speech_agg")
        assert b.fetchall() == [(len(SPEECH_AGG),)]
        assert len(a.fetchall()) == len(CHANNELS)
    finally:
        a.close()
        b.close()
