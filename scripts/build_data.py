"""CSV brut INA -> deux Parquet agrégés.

- data/speech_agg.parquet : chaîne x mois x heure, sommes de durées + nombre de tranches
- data/channels.parquet   : une ligne par chaîne (média, public/privé, couverture, renommage)

Lancer depuis la racine du repo :
    uv run --project api python scripts/build_data.py
"""

from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
RAW_CSV = ROOT / "data" / "raw" / "speech.csv"
AGG_PARQUET = ROOT / "data" / "speech_agg.parquet"
CHANNELS_PARQUET = ROOT / "data" / "channels.parquet"

# Plage horaire attendue par média : (première tranche, dernière tranche)
HOUR_RANGES = {"tv": (10, 23), "radio": (5, 23)}

# Chaînes qui ont changé de code : code d'origine -> (code retenu, nom retenu)
RENAMES = {
    "D8": ("C8", "D8/C8"),
    "C+8": ("C8", "D8/C8"),
    "ITL": ("ITL", "I-Télé/CNews"),
    "C+N": ("ITL", "I-Télé/CNews"),
}


def check(condition: bool, message: str) -> None:
    """Assertion qui reste active même avec `python -O`."""
    if not condition:
        raise ValueError(message)


def load_raw(con: duckdb.DuckDBPyConnection, path: Path) -> None:
    """Charge le CSV dans la table raw_data (lu une fois, réutilisé par toutes les étapes)."""
    check(path.exists(), f"CSV introuvable : {path}")
    # API relationnelle : le chemin n'est jamais interpolé dans du SQL.
    con.read_csv(str(path)).create("raw_data")


def validate_raw(con: duckdb.DuckDBPyConnection) -> None:
    """Vérifications du brut transformées en assertions :
    pas de doublon code x date x heure, durées entre 0 et 3 600 s,
    heures dans la plage du média (tv : 10-23, radio : 5-23)."""
    total, distinct_keys, bad_media, bad_durations = con.execute("""
        SELECT
            count(*),
            count(DISTINCT (channel_code, date, hour)),
            count(*) FILTER (WHERE media_type NOT IN ('tv', 'radio')),
            count(*) FILTER (
                WHERE least(male_duration, female_duration, music_duration) < 0
                   OR male_duration + female_duration + music_duration > 3600
            )
        FROM raw_data
    """).fetchall()[0]
    check(total > 0, "CSV vide")
    check(
        total == distinct_keys, f"{total - distinct_keys} doublons code x date x heure"
    )
    check(bad_media == 0, f"{bad_media} lignes avec un media_type inconnu")
    check(bad_durations == 0, f"{bad_durations} lignes avec une durée hors [0, 3600]")

    for media, (h_min, h_max) in HOUR_RANGES.items():
        (bad_hours,) = con.execute(
            "SELECT count(*) FROM raw_data WHERE media_type = ? AND hour NOT BETWEEN ? AND ?",
            [media, h_min, h_max],
        ).fetchall()[0]
        check(bad_hours == 0, f"{bad_hours} tranches {media} hors {h_min}-{h_max}")

    (multi_names,) = con.execute("""
        SELECT count(*) FROM (
            SELECT channel_code FROM raw_data
            GROUP BY channel_code
            HAVING count(DISTINCT channel_name) > 1 OR count(DISTINCT is_public_channel) > 1
        )
    """).fetchall()[0]
    check(multi_names == 0, f"{multi_names} codes avec plusieurs noms ou statuts")


def clean(con: duckdb.DuckDBPyConnection) -> None:
    """Table clean_data : colonnes utiles, channel_id = slug de channel_name.

    - Les chaînes renommées (voir RENAMES) reçoivent un code et un nom uniques :
      D8 / C+8 -> C8 « D8/C8 », ITL / C+N -> ITL « I-Télé/CNews ».
      Le code d'origine reste dans source_code.
    - Doublon (même channel_id x date x heure) : on garde le code d'origine le plus récent.
    - Les tranches sans parole sont gardées ; la part est calculée avec NULLIF côté API.
    """
    con.execute("""
        CREATE OR REPLACE TABLE renames (
            source_code VARCHAR PRIMARY KEY,
            channel_code VARCHAR NOT NULL,
            channel_name VARCHAR NOT NULL
        )
    """)
    con.executemany(
        "INSERT INTO renames VALUES (?, ?, ?)",
        [[source, code, name] for source, (code, name) in RENAMES.items()],
    )
    (missing,) = con.execute(
        "SELECT count(*) FROM renames ANTI JOIN raw_data ON raw_data.channel_code = renames.source_code"
    ).fetchall()[0]
    check(missing == 0, f"{missing} codes de RENAMES absents du CSV")

    con.execute("""
        CREATE OR REPLACE TABLE clean_data AS
        WITH renamed AS (
            SELECT
                coalesce(r.channel_code, d.channel_code) AS channel_code,
                coalesce(r.channel_name, d.channel_name) AS channel_name,
                d.channel_code AS source_code,
                d.media_type,
                d.is_public_channel,
                d.date,
                d.hour,
                d.male_duration,
                d.female_duration
            FROM raw_data d
            LEFT JOIN renames r ON r.source_code = d.channel_code
        ),
        with_id AS (
            SELECT
                trim(
                    regexp_replace(
                        replace(lower(strip_accents(channel_name)), '+', ' plus'),
                        '[^a-z0-9]+', '-', 'g'
                    ),
                    '-'
                ) AS channel_id,
                *,
                min(date) OVER (PARTITION BY source_code) AS code_start
            FROM renamed
        )
        SELECT * EXCLUDE (code_start)
        FROM with_id
        QUALIFY row_number() OVER (
            PARTITION BY channel_id, date, hour ORDER BY code_start DESC
        ) = 1
    """)


def validate_clean(con: duckdb.DuckDBPyConnection) -> None:
    """Après fusion des codes : une seule ligne par chaîne x date x heure, et les seules
    lignes écartées sont des tranches mesurées sous les deux codes d'une chaîne renommée."""
    total, distinct_keys = con.execute(
        "SELECT count(*), count(DISTINCT (channel_id, date, hour)) FROM clean_data"
    ).fetchall()[0]
    check(
        total == distinct_keys,
        f"{total - distinct_keys} doublons chaîne x date x heure",
    )

    # Lignes du brut absentes du clean = doublons écartés par le QUALIFY de clean().
    dropped = con.execute("""
        SELECT d.channel_code, d.date, d.hour, r.source_code IS NOT NULL AS is_renamed
        FROM raw_data d
        LEFT JOIN renames r ON r.source_code = d.channel_code
        ANTI JOIN clean_data c
            ON c.source_code = d.channel_code AND c.date = d.date AND c.hour = d.hour
        ORDER BY d.date, d.hour
    """).fetchall()
    unexpected = [row for row in dropped if not row[3]]
    check(not unexpected, f"lignes écartées hors chaînes renommées : {unexpected}")
    for code, date, hour, _ in dropped:
        print(f"doublon écarté : {code} {date} {hour} h (code plus récent gardé)")


def build_channels(con: duckdb.DuckDBPyConnection) -> None:
    """Table channels : une ligne par channel_id.

    renamed_on = date de début du code le plus récent si la chaîne a changé de code
    (sert à annoter la courbe), NULL sinon.
    """
    con.execute("""
        CREATE OR REPLACE TABLE channels AS
        WITH codes AS (
            SELECT channel_id, source_code, min(date) AS code_start
            FROM clean_data
            GROUP BY ALL
        )
        SELECT
            c.channel_id,
            any_value(c.channel_code) AS channel_code,
            any_value(c.channel_name) AS channel_name,
            any_value(c.media_type) AS media_type,
            any_value(c.is_public_channel) AS is_public_channel,
            min(c.date) AS first_date,
            max(c.date) AS last_date,
            (SELECT list(source_code ORDER BY code_start)
               FROM codes k WHERE k.channel_id = c.channel_id) AS source_codes,
            (SELECT CASE WHEN count(*) > 1 THEN max(code_start) END
               FROM codes k WHERE k.channel_id = c.channel_id) AS renamed_on
        FROM clean_data c
        GROUP BY c.channel_id
        ORDER BY media_type, channel_name
    """)

    # Un slug ne doit désigner qu'une seule chaîne d'un seul média.
    (ambiguous,) = con.execute("""
        SELECT count(*) FROM (
            SELECT channel_id FROM clean_data
            GROUP BY channel_id
            HAVING count(DISTINCT channel_name) > 1
                OR count(DISTINCT channel_code) > 1
                OR count(DISTINCT media_type) > 1
                OR count(DISTINCT is_public_channel) > 1
        )
    """).fetchall()[0]
    check(ambiguous == 0, f"{ambiguous} channel_id ambigus (collision de slug)")


def aggregate(con: duckdb.DuckDBPyConnection) -> None:
    """Table speech_agg au grain chaîne x mois x heure.

    Uniquement des sommes de durées et un nombre de tranches : jamais de part stockée,
    pour pouvoir ré-agréger (par année, toutes heures confondues...) sans biais.
    """
    con.execute("""
        CREATE OR REPLACE TABLE speech_agg AS
        SELECT
            channel_id,
            CAST(date_trunc('month', date) AS DATE) AS month,
            CAST(hour AS TINYINT) AS hour,
            sum(male_duration) AS male_duration,
            sum(female_duration) AS female_duration,
            CAST(count(*) AS INTEGER) AS n_slots
        FROM clean_data
        GROUP BY ALL
        ORDER BY channel_id, month, hour
    """)


def validate_agg(con: duckdb.DuckDBPyConnection) -> None:
    """L'agrégat conserve les totaux du clean, sans doublon ni chaîne orpheline."""
    clean_rows, clean_male, clean_female = con.execute(
        "SELECT count(*), sum(male_duration), sum(female_duration) FROM clean_data"
    ).fetchall()[0]
    agg_rows, agg_keys, agg_slots, agg_male, agg_female, nulls = con.execute("""
        SELECT
            count(*),
            count(DISTINCT (channel_id, month, hour)),
            sum(n_slots),
            sum(male_duration),
            sum(female_duration),
            count(*) FILTER (WHERE channel_id IS NULL OR month IS NULL OR hour IS NULL)
        FROM speech_agg
    """).fetchall()[0]
    check(agg_rows == agg_keys, "doublons chaîne x mois x heure dans l'agrégat")
    check(nulls == 0, f"{nulls} lignes avec une clé NULL")
    check(
        agg_slots == clean_rows, f"n_slots total {agg_slots} != {clean_rows} tranches"
    )
    check(
        abs(agg_male - clean_male) < 1, "somme male_duration modifiée par l'agrégation"
    )
    check(
        abs(agg_female - clean_female) < 1,
        "somme female_duration modifiée par l'agrégation",
    )

    (orphans,) = con.execute("""
        SELECT count(DISTINCT a.channel_id)
        FROM speech_agg a ANTI JOIN channels c USING (channel_id)
    """).fetchall()[0]
    check(orphans == 0, f"{orphans} channel_id absents de channels")


def export(con: duckdb.DuckDBPyConnection) -> None:
    """Écrit les deux Parquet (zstd). Chemins passés à l'API, pas dans le SQL."""
    AGG_PARQUET.parent.mkdir(parents=True, exist_ok=True)
    con.table("speech_agg").write_parquet(str(AGG_PARQUET), compression="zstd")
    con.table("channels").write_parquet(str(CHANNELS_PARQUET), compression="zstd")


def main() -> None:
    """Orchestration : brut -> validation -> clean -> chaînes -> agrégat -> validation -> Parquet."""
    con = duckdb.connect()  # sans argument : base en mémoire

    load_raw(con, RAW_CSV)
    validate_raw(con)
    clean(con)
    validate_clean(con)
    build_channels(con)
    aggregate(con)
    validate_agg(con)
    export(con)

    (n_agg,) = con.execute("SELECT count(*) FROM speech_agg").fetchall()[0]
    (n_channels,) = con.execute("SELECT count(*) FROM channels").fetchall()[0]
    print(f"{AGG_PARQUET.name} : {n_agg} lignes")
    print(f"{CHANNELS_PARQUET.name} : {n_channels} chaînes")


if __name__ == "__main__":
    main()
