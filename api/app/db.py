"""Connexion DuckDB partagée par l'API (et le serveur MCP).

`read_only=True` n'existe que pour une base sur fichier. Au démarrage, on copie donc les
Parquet dans un fichier .duckdb temporaire, puis on le rouvre :
- en lecture seule : aucune écriture possible, même par l'outil `query` du MCP ;
- sans accès externe : `read_csv('/etc/passwd')` ou `read_parquet('http://...')` sont refusés.

Une connexion unique est ouverte au démarrage ; chaque requête utilise son propre
`cursor()`, ce qui permet à FastAPI d'exécuter les endpoints `def` en parallèle dans
son threadpool.
"""

import hashlib
import os
import tempfile
from collections.abc import Iterator
from pathlib import Path

import duckdb

DEFAULT_DATA_DIR = Path(__file__).resolve().parents[2] / "data"

# Nom de la table DuckDB -> fichier Parquet produit par scripts/build_data.py
TABLES = {
    "speech_agg": "speech_agg.parquet",
    "channels": "channels.parquet",
}

_con: duckdb.DuckDBPyConnection | None = None
_tmp_dir: tempfile.TemporaryDirectory | None = None
_data_version: str | None = None


def data_dir() -> Path:
    """Dossier des Parquet : variable d'environnement DATA_DIR, sinon <repo>/data."""
    return Path(os.environ.get("DATA_DIR", DEFAULT_DATA_DIR))


def _build_database(db_path: Path, source_dir: Path) -> None:
    """Copie chaque Parquet dans une table du fichier db_path."""
    with duckdb.connect(str(db_path)) as con:
        for table, filename in TABLES.items():
            parquet = source_dir / filename
            if not parquet.exists():
                raise FileNotFoundError(
                    f"{parquet} introuvable : lancer scripts/build_data.py"
                )
            # API relationnelle : le chemin n'est jamais interpolé dans du SQL.
            con.read_parquet(str(parquet)).create(table)


def _hash_files(source_dir: Path) -> str:
    """Empreinte courte du contenu des Parquet : change dès que les données changent."""
    digest = hashlib.sha256()
    for filename in sorted(TABLES.values()):
        digest.update((source_dir / filename).read_bytes())
    return digest.hexdigest()[:16]


def open_db(source_dir: Path | None = None) -> duckdb.DuckDBPyConnection:
    """Ouvre la connexion partagée. À appeler une fois, dans le lifespan de FastAPI."""
    global _con, _tmp_dir, _data_version
    if _con is not None:
        return _con

    source_dir = source_dir or data_dir()
    _tmp_dir = tempfile.TemporaryDirectory(prefix="ina-speech-")
    db_path = Path(_tmp_dir.name) / "speech.duckdb"
    _build_database(db_path, source_dir)
    _data_version = _hash_files(source_dir)

    _con = duckdb.connect(
        str(db_path),
        read_only=True,
        config={"enable_external_access": False},
    )
    return _con


def close_db() -> None:
    """Ferme la connexion et supprime le fichier temporaire. À appeler à l'arrêt."""
    global _con, _tmp_dir, _data_version
    _data_version = None
    if _con is not None:
        _con.close()
        _con = None
    if _tmp_dir is not None:
        _tmp_dir.cleanup()
        _tmp_dir = None


def data_version() -> str:
    """Version des données chargées (empreinte des Parquet), base des ETag de l'API."""
    if _data_version is None:
        raise RuntimeError("Base non ouverte : open_db() doit être appelé au démarrage")
    return _data_version


def get_cursor() -> Iterator[duckdb.DuckDBPyConnection]:
    """Dépendance FastAPI : un cursor par requête, fermé après la réponse.

    Usage : `cur: Annotated[duckdb.DuckDBPyConnection, Depends(get_cursor)]`
    """
    if _con is None:
        raise RuntimeError("Base non ouverte : open_db() doit être appelé au démarrage")
    cur = _con.cursor()
    try:
        yield cur
    finally:
        cur.close()
