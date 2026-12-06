"""API FastAPI du tableau de bord INA.

Toutes les routes sont sous /api. Les endpoints sont en `def` (pas `async def`) :
DuckDB est synchrone, FastAPI les exécute dans son threadpool avec un cursor chacun.
"""

import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, Literal

import duckdb
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from . import queries
from .db import close_db, get_cursor, open_db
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


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    open_db()
    yield
    close_db()


app = FastAPI(title="INA Speech Dashboard API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONT_ORIGIN],
    allow_methods=["GET"],
    allow_headers=[],
)

router = APIRouter(prefix="/api")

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


@router.get("/health")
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


app.include_router(router)
