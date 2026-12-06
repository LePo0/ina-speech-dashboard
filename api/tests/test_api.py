"""Tests HTTP des endpoints (app/main.py) sur la fixture de conftest.py.

Les calculs sont testés dans test_queries.py ; ici on vérifie le câblage :
routes sous /api, validation des paramètres, sérialisation, CORS.
"""

import pytest
from fastapi.testclient import TestClient

FRONT = "http://localhost:5173"


def test_health(client: TestClient) -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_routes_hors_prefixe_api(client: TestClient) -> None:
    assert client.get("/health").status_code == 404
    assert client.get("/channels?media=tv").status_code == 404


# /api/channels


def test_channels(client: TestClient) -> None:
    response = client.get("/api/channels", params={"media": "tv"})
    assert response.status_code == 200
    body = response.json()
    assert [c["channel_name"] for c in body] == ["D8/C8", "France 2", "TF1"]
    d8 = body[0]
    assert d8["renamed_on"] == "2016-09-05"  # dates sérialisées en ISO
    assert "source_codes" not in d8


# /api/ranking


def test_ranking(client: TestClient) -> None:
    response = client.get("/api/ranking", params={"media": "tv", "year": 2018})
    assert response.status_code == 200
    body = response.json()
    assert [r["channel_id"] for r in body] == ["france-2", "tf1"]
    assert body[1]["female_share"] == pytest.approx(0.4375)


def test_ranking_annee_sans_donnees(client: TestClient) -> None:
    response = client.get("/api/ranking", params={"media": "tv", "year": 2000})
    assert response.status_code == 200
    assert response.json() == []


# /api/hourly


def test_hourly_part_null_en_json(client: TestClient) -> None:
    params = {"media": "radio", "year_from": 2006, "year_to": 2006}
    response = client.get("/api/hourly", params=params)
    assert response.status_code == 200
    hours = {h["hour"]: h for h in response.json()}
    assert hours[5]["female_share"] is None  # null en JSON
    assert hours[9]["female_share"] == pytest.approx(0.75)


def test_hourly_periode_par_defaut(client: TestClient) -> None:
    response = client.get("/api/hourly", params={"media": "radio"})
    assert response.status_code == 200
    assert {h["hour"] for h in response.json()} == {5, 8, 9}


# /api/timeseries


def test_timeseries(client: TestClient) -> None:
    response = client.get(
        "/api/timeseries",
        params={"channels": ["tf1", "d8-c8"], "year_from": 2010, "year_to": 2018},
    )
    assert response.status_code == 200
    series = {s["channel_id"]: s for s in response.json()}
    assert [p["year"] for p in series["tf1"]["points"]] == [2010, 2018]
    assert series["d8-c8"]["renamed_on"] == "2016-09-05"


def test_timeseries_par_mois(client: TestClient) -> None:
    params = {
        "channels": "tf1",
        "year_from": 2018,
        "year_to": 2018,
        "granularity": "month",
    }
    response = client.get("/api/timeseries", params=params)
    assert response.status_code == 200
    points = response.json()[0]["points"]
    assert [(p["year"], p["month"]) for p in points] == [(2018, 1), (2018, 6)]


def test_timeseries_doublons_et_chaine_inconnue(client: TestClient) -> None:
    response = client.get(
        "/api/timeseries", params={"channels": ["tf1", "tf1", "inconnue"]}
    )
    assert response.status_code == 200
    assert [s["channel_id"] for s in response.json()] == ["tf1"]


# Validation des paramètres -> 422


@pytest.mark.parametrize(
    ("path", "params"),
    [
        ("/api/channels", {}),  # media obligatoire
        ("/api/channels", {"media": "cinema"}),
        ("/api/ranking", {"media": "tv"}),  # year obligatoire
        ("/api/ranking", {"media": "tv", "year": 1994}),
        ("/api/ranking", {"media": "tv", "year": 2020}),
        ("/api/ranking", {"media": "tv", "year": "deux-mille"}),
        ("/api/hourly", {"media": "tv", "year_from": 2018, "year_to": 2010}),
        ("/api/timeseries", {}),  # au moins une chaîne
        ("/api/timeseries", {"channels": ["a", "b", "c", "d", "e", "f"]}),
        ("/api/timeseries", {"channels": "tf1", "year_from": 2019, "year_to": 2010}),
        ("/api/timeseries", {"channels": "tf1", "granularity": "week"}),
    ],
)
def test_parametres_invalides(client: TestClient, path: str, params: dict) -> None:
    assert client.get(path, params=params).status_code == 422


# CORS


def test_cors_front_autorise(client: TestClient) -> None:
    response = client.get("/api/health", headers={"Origin": FRONT})
    assert response.headers.get("access-control-allow-origin") == FRONT


def test_cors_autre_origine_refusee(client: TestClient) -> None:
    response = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in response.headers
