"""Tests de app/queries.py sur la fixture de conftest.py.

Les valeurs attendues viennent du tableau en tête de conftest.py. Chaque fonction doit :
- renvoyer une liste de dicts dont les clés sont exactement les champs du modèle Pydantic ;
- calculer la part comme somme(femmes) / somme(hommes + femmes), jamais une moyenne de parts ;
- renvoyer sum(n_slots), pas un nombre de lignes ;
- renvoyer une liste vide (pas None) quand rien ne correspond.
"""

import duckdb
import pytest
from pydantic import BaseModel

from app import queries
from app.models import Channel, ChannelSeries, HourPoint, RankingItem, TimePoint


def assert_matches_model(row: dict, model: type[BaseModel]) -> None:
    """Le dict a exactement les champs du modèle, et ses valeurs passent la validation."""
    assert isinstance(row, dict), f"attendu un dict, reçu {type(row).__name__}"
    assert set(row) == set(model.model_fields), (
        f"en trop : {set(row) - set(model.model_fields)}, "
        f"manquants : {set(model.model_fields) - set(row)}"
    )
    model.model_validate(row)


def by_key(rows: list[dict], key: str) -> dict:
    """Indexe une liste de dicts par l'une de leurs clés."""
    return {row[key]: row for row in rows}


# list_channels


def test_list_channels_tv_triees_par_nom(cur: duckdb.DuckDBPyConnection) -> None:
    rows = queries.list_channels(cur, "tv")
    assert isinstance(rows, list)
    assert [r["channel_name"] for r in rows] == ["D8/C8", "France 2", "TF1"]


def test_list_channels_filtre_le_media(cur: duckdb.DuckDBPyConnection) -> None:
    rows = queries.list_channels(cur, "radio")
    assert {r["channel_id"] for r in rows} == {"france-inter", "france-musique"}
    assert all(r["media_type"] == "radio" for r in rows)


def test_list_channels_champs_du_modele(cur: duckdb.DuckDBPyConnection) -> None:
    for row in queries.list_channels(cur, "tv"):
        assert_matches_model(row, Channel)


def test_list_channels_renommage(cur: duckdb.DuckDBPyConnection) -> None:
    channels = by_key(queries.list_channels(cur, "tv"), "channel_id")
    assert str(channels["d8-c8"]["renamed_on"]) == "2016-09-05"
    assert channels["tf1"]["renamed_on"] is None


# ranking


def test_ranking_ordre_et_parts(cur: duckdb.DuckDBPyConnection) -> None:
    rows = queries.ranking(cur, "tv", 2018)
    assert [r["channel_id"] for r in rows] == ["france-2", "tf1"]
    assert rows[0]["female_share"] == pytest.approx(0.5)
    # 350 / 800 ; une moyenne des parts mois x heure donnerait (0.25 + 0.5 + 0.75) / 3 = 0.5
    assert rows[1]["female_share"] == pytest.approx(0.4375)


def test_ranking_n_slots_est_une_somme(cur: duckdb.DuckDBPyConnection) -> None:
    rows = by_key(queries.ranking(cur, "tv", 2018), "channel_id")
    # tf1 a 3 lignes en 2018 (2 + 2 + 1 tranches) : count(*) donnerait 3
    assert rows["tf1"]["n_slots"] == 5
    assert rows["france-2"]["n_slots"] == 2


def test_ranking_champs_du_modele(cur: duckdb.DuckDBPyConnection) -> None:
    rows = queries.ranking(cur, "tv", 2018)
    assert rows, "le classement tv 2018 ne doit pas être vide"
    for row in rows:
        assert_matches_model(row, RankingItem)


def test_ranking_tranche_sans_parole_diluee(cur: duckdb.DuckDBPyConnection) -> None:
    """France Musique 2006 : la tranche de 5 h (0 s de parole) n'annule pas la part
    de l'année, qui se calcule sur toutes les heures : 300 / 400."""
    rows = queries.ranking(cur, "radio", 2006)
    assert [r["channel_id"] for r in rows] == ["france-musique"]
    assert rows[0]["female_share"] == pytest.approx(0.75)


def test_ranking_annee_sans_donnees(cur: duckdb.DuckDBPyConnection) -> None:
    assert queries.ranking(cur, "tv", 2000) == []


# hourly


def test_hourly_tv_2018(cur: duckdb.DuckDBPyConnection) -> None:
    rows = queries.hourly(cur, "tv", 2018, 2018)
    assert [r["hour"] for r in rows] == [10, 20]
    hours = by_key(rows, "hour")
    assert hours[10]["female_share"] == pytest.approx(0.75)
    # 20 h : tf1 (400 h / 200 f) + france-2 (200 h / 200 f) -> 400 / 1000
    assert hours[20]["female_share"] == pytest.approx(0.4)
    assert hours[20]["n_slots"] == 6


def test_hourly_tranche_sans_parole_vaut_none(cur: duckdb.DuckDBPyConnection) -> None:
    hours = by_key(queries.hourly(cur, "radio", 2006, 2006), "hour")
    assert set(hours) == {5, 9}
    assert hours[5]["female_share"] is None
    assert hours[5]["n_slots"] == 5
    assert hours[9]["female_share"] == pytest.approx(0.75)


def test_hourly_bornes_incluses(cur: duckdb.DuckDBPyConnection) -> None:
    # france-inter 1995 (8 h, 0.2) : 1995 est la borne haute ici
    hours = by_key(queries.hourly(cur, "radio", 1990, 1995), "hour")
    assert set(hours) == {8}
    assert hours[8]["female_share"] == pytest.approx(0.2)
    assert hours[8]["n_slots"] == 4


def test_hourly_champs_du_modele(cur: duckdb.DuckDBPyConnection) -> None:
    rows = queries.hourly(cur, "radio", 1995, 2019)
    assert rows
    for row in rows:
        assert_matches_model(row, HourPoint)


def test_hourly_periode_sans_donnees(cur: duckdb.DuckDBPyConnection) -> None:
    assert queries.hourly(cur, "tv", 2000, 2005) == []


# timeseries


def test_timeseries_renvoie_une_liste(cur: duckdb.DuckDBPyConnection) -> None:
    series = queries.timeseries(cur, ["tf1", "d8-c8"], 2010, 2018)
    assert isinstance(series, list), f"attendu une liste, reçu {type(series).__name__}"
    assert {s["channel_id"] for s in series} == {"tf1", "d8-c8"}


def test_timeseries_tous_les_points(cur: duckdb.DuckDBPyConnection) -> None:
    series = by_key(queries.timeseries(cur, ["tf1", "d8-c8"], 2010, 2018), "channel_id")
    tf1 = series["tf1"]["points"]
    assert [p["year"] for p in tf1] == [2010, 2018]  # 2011-2017 absentes
    assert tf1[0]["female_share"] == pytest.approx(0.1)
    assert tf1[1]["female_share"] == pytest.approx(0.4375)
    assert [p["n_slots"] for p in tf1] == [3, 5]

    d8 = series["d8-c8"]["points"]
    assert [p["year"] for p in d8] == [2015, 2017]
    assert [p["female_share"] for p in d8] == pytest.approx([0.5, 0.25])


def test_timeseries_infos_de_chaine(cur: duckdb.DuckDBPyConnection) -> None:
    series = by_key(queries.timeseries(cur, ["tf1", "d8-c8"], 2010, 2018), "channel_id")
    assert series["d8-c8"]["channel_name"] == "D8/C8"
    assert str(series["d8-c8"]["renamed_on"]) == "2016-09-05"
    assert series["tf1"]["renamed_on"] is None


def test_timeseries_champs_du_modele(cur: duckdb.DuckDBPyConnection) -> None:
    series = queries.timeseries(cur, ["tf1", "d8-c8"], 2010, 2018)
    assert series
    for s in series:
        assert set(s) == set(ChannelSeries.model_fields)
        for point in s["points"]:
            assert_matches_model(point, TimePoint)
        ChannelSeries.model_validate(s)


def test_timeseries_bornes_incluses(cur: duckdb.DuckDBPyConnection) -> None:
    series = queries.timeseries(cur, ["tf1"], 2010, 2010)
    assert [p["year"] for p in series[0]["points"]] == [2010]


def test_timeseries_chaine_sans_donnees_absente(cur: duckdb.DuckDBPyConnection) -> None:
    assert queries.timeseries(cur, ["tf1"], 2011, 2017) == []
    assert queries.timeseries(cur, ["chaine-inconnue"], 1995, 2019) == []


def test_timeseries_par_annee_month_vaut_none(cur: duckdb.DuckDBPyConnection) -> None:
    series = queries.timeseries(cur, ["tf1"], 2010, 2018)
    assert all(p["month"] is None for p in series[0]["points"])


def test_timeseries_par_mois(cur: duckdb.DuckDBPyConnection) -> None:
    series = queries.timeseries(cur, ["tf1"], 2018, 2018, "month")
    points = series[0]["points"]
    # janvier : 100 / (300 + 100) ; juin, toutes heures : 250 / (150 + 250)
    assert [(p["year"], p["month"]) for p in points] == [(2018, 1), (2018, 6)]
    assert [p["female_share"] for p in points] == pytest.approx([0.25, 0.625])
    assert [p["n_slots"] for p in points] == [2, 3]
    for point in points:
        assert_matches_model(point, TimePoint)


def test_timeseries_par_mois_tranche_sans_parole(
    cur: duckdb.DuckDBPyConnection,
) -> None:
    """France Musique, avril 2006 : 5 h sans parole + 9 h (0,75) -> 300 / 400 sur le mois."""
    points = queries.timeseries(cur, ["france-musique"], 2006, 2006, "month")[0][
        "points"
    ]
    assert [(p["month"], p["n_slots"]) for p in points] == [(4, 6)]
    assert points[0]["female_share"] == pytest.approx(0.75)
