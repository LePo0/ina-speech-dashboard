"""Tests HTTP des endpoints (app/main.py) sur la fixture de conftest.py.

Les calculs sont testés dans test_queries.py ; ici on vérifie le câblage :
routes sous /api/v1, validation des paramètres, sérialisation, CORS, cache HTTP,
anciennes routes dépréciées, temps de réponse.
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
    assert client.get("/api/v1/health").status_code == 404  # health hors version


# /api/channels


def test_channels(client: TestClient) -> None:
    response = client.get("/api/v1/channels", params={"media": "tv"})
    assert response.status_code == 200
    body = response.json()
    assert [c["channel_name"] for c in body] == ["D8/C8", "France 2", "TF1"]
    d8 = body[0]
    assert d8["renamed_on"] == "2016-09-05"  # dates sérialisées en ISO
    assert "source_codes" not in d8


# /api/ranking


def test_ranking(client: TestClient) -> None:
    response = client.get("/api/v1/ranking", params={"media": "tv", "year": 2018})
    assert response.status_code == 200
    body = response.json()
    assert [r["channel_id"] for r in body] == ["france-2", "tf1"]
    assert body[1]["female_share"] == pytest.approx(0.4375)


def test_ranking_annee_sans_donnees(client: TestClient) -> None:
    response = client.get("/api/v1/ranking", params={"media": "tv", "year": 2000})
    assert response.status_code == 200
    assert response.json() == []


# /api/hourly


def test_hourly_part_null_en_json(client: TestClient) -> None:
    params = {"media": "radio", "year_from": 2006, "year_to": 2006}
    response = client.get("/api/v1/hourly", params=params)
    assert response.status_code == 200
    hours = {h["hour"]: h for h in response.json()}
    assert hours[5]["female_share"] is None  # null en JSON
    assert hours[9]["female_share"] == pytest.approx(0.75)


def test_hourly_periode_par_defaut(client: TestClient) -> None:
    response = client.get("/api/v1/hourly", params={"media": "radio"})
    assert response.status_code == 200
    assert {h["hour"] for h in response.json()} == {5, 8, 9}


# /api/timeseries


def test_timeseries(client: TestClient) -> None:
    response = client.get(
        "/api/v1/timeseries",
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
    response = client.get("/api/v1/timeseries", params=params)
    assert response.status_code == 200
    points = response.json()[0]["points"]
    assert [(p["year"], p["month"]) for p in points] == [(2018, 1), (2018, 6)]


def test_timeseries_doublons_et_chaine_inconnue(client: TestClient) -> None:
    response = client.get(
        "/api/v1/timeseries", params={"channels": ["tf1", "tf1", "inconnue"]}
    )
    assert response.status_code == 200
    assert [s["channel_id"] for s in response.json()] == ["tf1"]


# Validation des paramètres -> 422


@pytest.mark.parametrize(
    ("path", "params"),
    [
        ("/api/v1/channels", {}),  # media obligatoire
        ("/api/v1/channels", {"media": "cinema"}),
        ("/api/v1/ranking", {"media": "tv"}),  # year obligatoire
        ("/api/v1/ranking", {"media": "tv", "year": 1994}),
        ("/api/v1/ranking", {"media": "tv", "year": 2020}),
        ("/api/v1/ranking", {"media": "tv", "year": "deux-mille"}),
        ("/api/v1/hourly", {"media": "tv", "year_from": 2018, "year_to": 2010}),
        ("/api/v1/timeseries", {}),  # au moins une chaîne
        ("/api/v1/timeseries", {"channels": ["a", "b", "c", "d", "e", "f"]}),
        ("/api/v1/timeseries", {"channels": "tf1", "year_from": 2019, "year_to": 2010}),
        ("/api/v1/timeseries", {"channels": "tf1", "granularity": "week"}),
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


def test_cors_sur_reponse_304(client: TestClient) -> None:
    etag = client.get(RANKING, params=RANKING_PARAMS).headers["etag"]
    response = client.get(
        RANKING, params=RANKING_PARAMS, headers={"Origin": FRONT, "If-None-Match": etag}
    )
    assert response.status_code == 304
    assert response.headers.get("access-control-allow-origin") == FRONT


# Cache HTTP (ETag, 304, Cache-Control)

RANKING = "/api/v1/ranking"
RANKING_PARAMS = {"media": "tv", "year": 2018}


def test_etag_et_cache_control(client: TestClient) -> None:
    response = client.get(RANKING, params=RANKING_PARAMS)
    assert response.headers["etag"].startswith('W/"')
    assert response.headers["cache-control"] == "no-cache"  # CACHE_MAX_AGE=0 par défaut


def test_meme_etag_pour_une_meme_version_des_donnees(client: TestClient) -> None:
    first = client.get(RANKING, params=RANKING_PARAMS).headers["etag"]
    assert client.get("/api/v1/hourly", params={"media": "tv"}).headers["etag"] == first


def test_304_si_etag_inchange(client: TestClient) -> None:
    etag = client.get(RANKING, params=RANKING_PARAMS).headers["etag"]
    response = client.get(
        RANKING, params=RANKING_PARAMS, headers={"If-None-Match": etag}
    )
    assert response.status_code == 304
    assert response.content == b""
    assert response.headers["etag"] == etag


@pytest.mark.parametrize("header", ['"autre", {etag}', "*", "{strong}"])
def test_304_formes_de_if_none_match(client: TestClient, header: str) -> None:
    etag = client.get(RANKING, params=RANKING_PARAMS).headers["etag"]
    value = header.format(etag=etag, strong=etag.removeprefix("W/"))
    response = client.get(
        RANKING, params=RANKING_PARAMS, headers={"If-None-Match": value}
    )
    assert response.status_code == 304


def test_200_si_etag_different(client: TestClient) -> None:
    response = client.get(
        RANKING, params=RANKING_PARAMS, headers={"If-None-Match": 'W/"x"'}
    )
    assert response.status_code == 200


def test_max_age_configurable(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app import main

    monkeypatch.setattr(main, "CACHE_MAX_AGE", 86400)
    response = client.get(RANKING, params=RANKING_PARAMS)
    assert response.headers["cache-control"] == "public, max-age=86400"


def test_pas_de_cache_sur_les_erreurs_ni_health(client: TestClient) -> None:
    error = client.get(RANKING, params={"media": "tv"})
    assert error.status_code == 422
    assert "etag" not in error.headers
    assert "etag" not in client.get("/api/health").headers


# Compression


def test_gzip_au_dessus_de_1_ko(client: TestClient) -> None:
    small = client.get(
        RANKING, params=RANKING_PARAMS, headers={"Accept-Encoding": "gzip"}
    )
    assert "content-encoding" not in small.headers  # fixture minuscule : < 1 Ko
    response = client.get("/openapi.json", headers={"Accept-Encoding": "gzip"})
    assert response.headers["content-encoding"] == "gzip"


# Anciennes routes /api/* (dépréciées)


def test_ancienne_route_toujours_servie(client: TestClient) -> None:
    old = client.get("/api/ranking", params=RANKING_PARAMS)
    assert old.status_code == 200
    assert old.json() == client.get(RANKING, params=RANKING_PARAMS).json()
    assert old.headers["deprecation"] == "true"
    assert 'rel="successor-version"' in old.headers["link"]
    assert "deprecation" not in client.get(RANKING, params=RANKING_PARAMS).headers


def test_anciennes_routes_marquees_deprecated_dans_openapi(client: TestClient) -> None:
    paths = client.get("/openapi.json").json()["paths"]
    assert paths["/api/ranking"]["get"]["deprecated"] is True
    assert "deprecated" not in paths["/api/v1/ranking"]["get"]


# Temps de réponse


def test_server_timing(client: TestClient) -> None:
    response = client.get(RANKING, params=RANKING_PARAMS)
    assert response.headers["server-timing"].startswith("app;dur=")
    assert response.headers["timing-allow-origin"] == FRONT
