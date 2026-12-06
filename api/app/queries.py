import duckdb


def _row_as_dict(cur: duckdb.DuckDBPyConnection, row: tuple) -> dict:
    """Convertit une ligne de résultat en dictionnaire {nom_colonne: valeur}."""
    return {desc[0]: value for desc, value in zip(cur.description, row)}


def list_channels(cur: duckdb.DuckDBPyConnection, media: str) -> list[dict]:
    """Liste des chaînes d'un média, triées par channel_name."""
    return [
        _row_as_dict(cur, row)
        for row in cur.execute(
            """
            SELECT channel_id, channel_code, channel_name, media_type,
                   is_public_channel, first_date, last_date, renamed_on
            FROM channels
            WHERE media_type = ?
            ORDER BY channel_name
            """,
            (media,),
        ).fetchall()
    ]


def ranking(cur: duckdb.DuckDBPyConnection, media: str, year: int) -> list[dict]:
    """Classement des chaînes d'un média pour une année, par part de parole féminine."""
    return [
        _row_as_dict(cur, row)
        for row in cur.execute(
            """
            SELECT c.channel_id, c.is_public_channel, c.channel_name,
                   SUM(s.female_duration)
                       / NULLIF(SUM(s.male_duration + s.female_duration), 0)
                       AS female_share,
                   SUM(s.n_slots) AS n_slots
            FROM channels c
            JOIN speech_agg s ON c.channel_id = s.channel_id
            WHERE c.media_type = ? AND EXTRACT(year FROM s.month) = ?
            GROUP BY c.channel_id, c.channel_name, c.is_public_channel
            ORDER BY female_share DESC NULLS LAST
            """,
            (media, year),
        ).fetchall()
    ]


def hourly(
    cur: duckdb.DuckDBPyConnection, media: str, year_from: int, year_to: int
) -> list[dict]:
    """Part de parole féminine par tranche horaire pour un média et une période donnée."""
    result = cur.execute(
        """
        SELECT s.hour,
               SUM(s.female_duration)
                   / NULLIF(SUM(s.male_duration + s.female_duration), 0)
                   AS female_share,
               SUM(s.n_slots) AS n_slots
        FROM channels c
        JOIN speech_agg s ON c.channel_id = s.channel_id
        WHERE c.media_type = ? AND EXTRACT(year FROM s.month) BETWEEN ? AND ?
        GROUP BY s.hour
        ORDER BY s.hour
        """,
        (media, year_from, year_to),
    ).fetchall()
    return [_row_as_dict(cur, row) for row in result]


def timeseries(
    cur: duckdb.DuckDBPyConnection,
    channel_ids: list[str],
    year_from: int,
    year_to: int,
    granularity: str = "year",
) -> list[dict]:
    """Part de parole féminine par année ou par mois, pour une ou plusieurs chaînes.

    granularity = "year" (month vaut NULL) ou "month" (month de 1 à 12).
    Une série par chaîne ; les périodes sans mesure sont absentes (courbe coupée côté
    front), et une chaîne sans aucune mesure sur la période n'apparaît pas.
    """
    result = cur.execute(
        """
        SELECT c.channel_id, c.channel_name, c.renamed_on,
               EXTRACT(year FROM s.month) AS year,
               -- Par année, month reste NULL : le GROUP BY ne découpe pas l'année.
               CASE WHEN ? = 'month' THEN EXTRACT(month FROM s.month) END AS month,
               SUM(s.female_duration)
                   / NULLIF(SUM(s.male_duration + s.female_duration), 0)
                   AS female_share,
               SUM(s.n_slots) AS n_slots
        FROM channels c
        JOIN speech_agg s ON c.channel_id = s.channel_id
        WHERE c.channel_id = ANY(?) AND EXTRACT(year FROM s.month) BETWEEN ? AND ?
        -- Positions plutôt que noms : l'alias month masquerait la colonne s.month.
        GROUP BY 1, 2, 3, 4, 5
        ORDER BY 1, 4, 5
        """,
        (granularity, channel_ids, year_from, year_to),
    ).fetchall()

    dict_rows = {}
    for row in result:
        if row[0] not in dict_rows:
            dict_rows[row[0]] = {
                "channel_id": row[0],
                "channel_name": row[1],
                "renamed_on": row[2],
                "points": [],
            }
        dict_rows[row[0]]["points"].append(
            {
                "year": row[3],
                "month": row[4],
                "female_share": row[5],
                "n_slots": row[6],
            }
        )
    return list(dict_rows.values())
