"""API FastAPI du tableau de bord INA.

Routes de données sous /api/v1 ; les anciennes routes /api/* restent servies, dépréciées.
/api/health est hors version (sondes de Render et de Docker).
Les endpoints sont en `def` (pas `async def`) : DuckDB est synchrone, FastAPI les exécute
dans son threadpool avec un cursor chacun.
"""

import logging
import os
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Annotated, Literal

import duckdb
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from starlette.datastructures import Headers, MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from . import queries
from .db import close_db, data_version, get_cursor, open_db
from .models import (
    Channel,
    ChannelSeries,
    Granularity,
    HourPoint,
    MediaType,
    RankingItem,
)

YEAR_MIN, YEAR_MAX = 1995, 2019
MAX_CHANNELS = 5

FRONT_ORIGIN = os.environ.get("FRONT_ORIGIN", "http://localhost:5173")
# Durée de cache navigateur des réponses /api/v1, en secondes. 0 (défaut, pratique en dev) :
# « no-cache », le navigateur revalide à chaque fois avec l'ETag. 86400 en production.
CACHE_MAX_AGE = int(os.environ.get("CACHE_MAX_AGE", "0"))
# Commit déployé (fourni par Render) : un changement de code invalide aussi les ETag.
RELEASE = os.environ.get("RENDER_GIT_COMMIT", "dev")[:7]

V1_PREFIX = "/api/v1"
Handler = Callable[[Request], Awaitable[Response]]

# Logger de uvicorn : déjà configuré par `fastapi run` / `fastapi dev`, sans réglage en plus.
logger = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    open_db()
    yield
    close_db()


app = FastAPI(title="INA Speech Dashboard API", version="1", lifespan=lifespan)


# Middlewares : le dernier ajouté est le plus externe. Ordre d'une requête :
# temps de réponse -> CORS -> gzip -> cache HTTP -> route.


def _etag() -> str:
    return f'W/"{data_version()}-{RELEASE}"'


def _matches(if_none_match: str, etag: str) -> bool:
    candidates = {tag.strip() for tag in if_none_match.split(",")}
    return (
        "*" in candidates or etag in candidates or etag.removeprefix("W/") in candidates
    )


class HttpCacheMiddleware:
    """Données figées : ETag = version des données + commit. Réponse 304 sans requête SQL.

    Middleware ASGI pur, pas `@app.middleware("http")` : celui-ci renvoie la réponse en
    flux, et GZipMiddleware compresserait alors même les réponses de moins de 1 Ko.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if (
            scope["type"] != "http"
            or scope["method"] != "GET"
            or not scope["path"].startswith(f"{V1_PREFIX}/")
        ):
            await self.app(scope, receive, send)
            return

        etag = _etag()
        cache_control = (
            f"public, max-age={CACHE_MAX_AGE}" if CACHE_MAX_AGE > 0 else "no-cache"
        )
        if _matches(Headers(scope=scope).get("if-none-match", ""), etag):
            headers = {"ETag": etag, "Cache-Control": cache_control}
            await Response(status_code=304, headers=headers)(scope, receive, send)
            return

        async def send_with_cache_headers(message: Message) -> None:
            if message["type"] == "http.response.start" and message["status"] == 200:
                headers = MutableHeaders(scope=message)
                headers["ETag"] = etag
                headers["Cache-Control"] = cache_control
            await send(message)

        await self.app(scope, receive, send_with_cache_headers)


app.add_middleware(HttpCacheMiddleware)

# Réponses de plus de 1 Ko (séries mensuelles, classement TV) : JSON compressé 5 à 10 fois.
app.add_middleware(GZipMiddleware, minimum_size=1000)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONT_ORIGIN],
    allow_methods=["GET"],
    allow_headers=[],
)


@app.middleware("http")
async def response_time(request: Request, call_next: Handler) -> Response:
    """Durée de traitement : en-tête Server-Timing (onglet Réseau du navigateur) et log."""
    start = time.perf_counter()
    response = await call_next(request)
    duration_ms = (time.perf_counter() - start) * 1000
    response.headers["Server-Timing"] = f"app;dur={duration_ms:.1f}"
    # Sans cet en-tête, le front (autre origine) ne peut pas lire Server-Timing.
    response.headers["Timing-Allow-Origin"] = FRONT_ORIGIN
    # /api/health est sondé toutes les quelques secondes : pas de log, trop bavard.
    if request.url.path != "/api/health":
        query = f"?{request.url.query}" if request.url.query else ""
        logger.info(
            "%s %s%s %d %.1f ms",
            request.method,
            request.url.path,
            query,
            response.status_code,
            duration_ms,
        )
    return response


def mark_deprecated(response: Response) -> None:
    """Routes /api/* sans version : en-têtes de dépréciation (RFC 9745)."""
    response.headers["Deprecation"] = "true"
    response.headers["Link"] = f'<{V1_PREFIX}>; rel="successor-version"'


router = APIRouter()

Cursor = Annotated[duckdb.DuckDBPyConnection, Depends(get_cursor)]
Media = Annotated[MediaType, Query(description="tv ou radio")]
Year = Annotated[int, Query(ge=YEAR_MIN, le=YEAR_MAX)]
YearFrom = Annotated[int, Query(ge=YEAR_MIN, le=YEAR_MAX, description="Incluse")]
YearTo = Annotated[int, Query(ge=YEAR_MIN, le=YEAR_MAX, description="Incluse")]


def check_period(year_from: int, year_to: int) -> None:
    if year_from > year_to:
        raise HTTPException(
            status_code=422,
            detail=f"year_from ({year_from}) doit être inférieur ou égal à year_to ({year_to})",
        )


@app.get("/api/health")
def health() -> dict[Literal["status"], str]:
    return {"status": "ok"}


@router.get("/channels", response_model=list[Channel])
def channels(cur: Cursor, media: Media) -> list[dict]:
    """Chaînes d'un média, avec la période couverte et la date de changement de code."""
    return queries.list_channels(cur, media)


@router.get("/timeseries", response_model=list[ChannelSeries])
def timeseries(
    cur: Cursor,
    channels: Annotated[
        list[str],
        Query(
            min_length=1,
            max_length=MAX_CHANNELS,
            description="channel_id, paramètre répété : ?channels=tf1&channels=france-2",
        ),
    ],
    year_from: YearFrom = YEAR_MIN,
    year_to: YearTo = YEAR_MAX,
    granularity: Annotated[
        Granularity, Query(description="year (par défaut) ou month")
    ] = "year",
) -> list[dict]:
    """Part de parole féminine par année ou par mois, une série par chaîne (5 au plus).

    Les chaînes inconnues ou sans mesure sur la période sont absentes de la réponse.
    """
    check_period(year_from, year_to)
    unique_ids = list(dict.fromkeys(channels))  # dédoublonne en gardant l'ordre
    return queries.timeseries(cur, unique_ids, year_from, year_to, granularity)


@router.get("/ranking", response_model=list[RankingItem])
def ranking(cur: Cursor, media: Media, year: Year) -> list[dict]:
    """Classement des chaînes d'un média par part de parole féminine sur une année."""
    return queries.ranking(cur, media, year)


@router.get("/hourly", response_model=list[HourPoint])
def hourly(
    cur: Cursor,
    media: Media,
    year_from: YearFrom = YEAR_MIN,
    year_to: YearTo = YEAR_MAX,
) -> list[dict]:
    """Part de parole féminine par heure de la journée, sur une période."""
    check_period(year_from, year_to)
    return queries.hourly(cur, media, year_from, year_to)


app.include_router(router, prefix=V1_PREFIX)
# Anciennes routes, le temps que front et API (déployés séparément) passent tous deux en v1.
app.include_router(
    router, prefix="/api", deprecated=True, dependencies=[Depends(mark_deprecated)]
)
