"""Fixtures pytest : une base minuscule aux valeurs calculables de tête.

Les deux Parquet sont générés à chaque session dans un dossier temporaire, avec le même
schéma que ceux de scripts/build_data.py. Aucun fichier binaire dans le repo.

Résultats attendus (female_share = female / (male + female)) :

| Cas                                     | Calcul                       | Attendu |
|-----------------------------------------|------------------------------|---------|
| tf1, 2018, toutes heures                | 350 / (450 + 350)            | 0.4375  |
| tf1, 2018, 20 h                         | 200 / (400 + 200)            | 1/3     |
|   (moyenne des parts : piège à éviter)  | (0.25 + 0.5) / 2             | 0.375 ✗ |
| tf1, 2010                               | 100 / 1000                   | 0.1     |
| tf1, 2011 → 2017                        | aucune ligne                 | absent  |
| france-2, 2018                          | 200 / 400                    | 0.5     |
| ranking tv 2018                         | france-2 0.5 > tf1 0.4375    |         |
| d8-c8, 2015 / 2017                      | 0.5 / 0.25                   |         |
| france-musique, 2006, 5 h               | 0 / 0                        | None    |
| france-musique, 2006, toutes heures     | 300 / 400                    | 0.75    |
| france-inter, 1995                      | 200 / 1000                   | 0.2     |
"""

from collections.abc import Iterator
from datetime import date
from pathlib import Path

import duckdb
import pytest

from app import db

# channel_id, channel_code, channel_name, media_type, is_public_channel,
# first_date, last_date, source_codes, renamed_on
CHANNELS = [
    ("tf1", "TF1", "TF1", "tv", False,
     date(2010, 1, 1), date(2019, 2, 28), ["TF1"], None),
    ("france-2", "FR2", "France 2", "tv", True,
     date(2010, 1, 1), date(2019, 2, 28), ["FR2"], None),
    ("d8-c8", "C8", "D8/C8", "tv", False,
     date(2012, 10, 7), date(2019, 2, 28), ["D8", "C+8"], date(2016, 9, 5)),
    ("france-inter", "FIT", "France Inter", "radio", True,
     date(1995, 1, 1), date(2019, 2, 28), ["FIT"], None),
    ("france-musique", "FMU", "France Musique", "radio", True,
     date(1995, 1, 1), date(2019, 2, 28), ["FMU"], None),
]  # fmt: skip

# channel_id, month, hour, male_duration, female_duration, n_slots
SPEECH_AGG = [
    ("tf1", date(2010, 3, 1), 20, 900.0, 100.0, 3),
    ("tf1", date(2018, 1, 1), 20, 300.0, 100.0, 2),
    ("tf1", date(2018, 6, 1), 20, 100.0, 100.0, 2),
    ("tf1", date(2018, 6, 1), 10, 50.0, 150.0, 1),
    ("france-2", date(2018, 1, 1), 20, 200.0, 200.0, 2),
    ("d8-c8", date(2015, 5, 1), 12, 300.0, 300.0, 2),
    ("d8-c8", date(2017, 5, 1), 12, 600.0, 200.0, 2),
    ("france-inter", date(1995, 1, 1), 8, 800.0, 200.0, 4),
    ("france-inter", date(2018, 1, 1), 8, 500.0, 500.0, 2),
    ("france-musique", date(2006, 4, 1), 5, 0.0, 0.0, 5),
    ("france-musique", date(2006, 4, 1), 9, 100.0, 300.0, 1),
]


def _write_fixture(directory: Path) -> None:
    """Écrit channels.parquet et speech_agg.parquet avec les types de build_data.py."""
    with duckdb.connect() as con:
        con.execute("""
            CREATE TABLE channels (
                channel_id VARCHAR, channel_code VARCHAR, channel_name VARCHAR,
                media_type VARCHAR, is_public_channel BOOLEAN,
                first_date DATE, last_date DATE,
                source_codes VARCHAR[], renamed_on DATE
            )
        """)
        con.executemany(
            "INSERT INTO channels VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", CHANNELS
        )
        con.execute("""
            CREATE TABLE speech_agg (
                channel_id VARCHAR, month DATE, hour TINYINT,
                male_duration DOUBLE, female_duration DOUBLE, n_slots INTEGER
            )
        """)
        con.executemany("INSERT INTO speech_agg VALUES (?, ?, ?, ?, ?, ?)", SPEECH_AGG)

        for table, filename in db.TABLES.items():
            con.table(table).write_parquet(str(directory / filename))


@pytest.fixture(scope="session")
def data_dir(tmp_path_factory: pytest.TempPathFactory) -> Iterator[Path]:
    """Dossier contenant la fixture Parquet ; DATA_DIR pointe dessus pour l'API."""
    directory = tmp_path_factory.mktemp("data")
    _write_fixture(directory)
    with pytest.MonkeyPatch.context() as mp:
        mp.setenv("DATA_DIR", str(directory))
        yield directory


@pytest.fixture(scope="session")
def database(data_dir: Path) -> Iterator[duckdb.DuckDBPyConnection]:
    """Connexion partagée (lecture seule) ouverte sur la fixture, fermée en fin de session."""
    db.close_db()  # au cas où une connexion sur les vraies données serait déjà ouverte
    con = db.open_db(data_dir)
    yield con
    db.close_db()


@pytest.fixture
def cur(database: duckdb.DuckDBPyConnection) -> Iterator[duckdb.DuckDBPyConnection]:
    """Un cursor par test, comme un cursor par requête dans l'API.

    Usage : `def test_ranking(cur): rows = queries.ranking(cur, "tv", 2018)`
    """
    cursor = database.cursor()
    yield cursor
    cursor.close()


@pytest.fixture(scope="session")
def client(database: duckdb.DuckDBPyConnection):
    """Client HTTP sur l'application FastAPI. Tests ignorés tant que app.main n'existe pas.

    Le lifespan de l'app appelle open_db(), qui réutilise la connexion déjà ouverte
    sur la fixture.
    """
    main = pytest.importorskip("app.main")
    from fastapi.testclient import TestClient

    with TestClient(main.app) as test_client:
        yield test_client
