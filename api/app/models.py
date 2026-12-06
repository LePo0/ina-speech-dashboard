"""Schémas Pydantic des réponses de l'API.

Les types TypeScript de web/src/api/ doivent rester alignés sur ces modèles.

`female_share` vaut female / (male + female), entre 0 et 1. Il vaut `None` quand le
dénominateur est nul (aucune parole mesurée), via NULLIF côté SQL.
"""

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

MediaType = Literal["tv", "radio"]

FemaleShare = Field(
    ge=0,
    le=1,
    description="Part du temps de parole des femmes (0 à 1), null si aucune parole",
)
NSlots = Field(ge=0, description="Nombre de tranches d'une heure mesurées")


class ApiModel(BaseModel):
    # frozen : les réponses ne sont jamais modifiées après construction.
    model_config = ConfigDict(frozen=True)


# GET /api/channels


class Channel(ApiModel):
    channel_id: str = Field(description="Slug du nom, ex. d8-c8")
    channel_code: str = Field(description="Code court INA retenu, ex. C8")
    channel_name: str
    media_type: MediaType
    is_public_channel: bool
    first_date: date = Field(description="Première tranche mesurée")
    last_date: date = Field(description="Dernière tranche mesurée")
    renamed_on: date | None = Field(
        default=None,
        description="Date du changement de code (D8 -> C+8...), null sinon",
    )


# GET /api/timeseries : graphique 1, courbes par année ou par mois

Granularity = Literal["year", "month"]


class TimePoint(ApiModel):
    year: int = Field(ge=1995, le=2019)
    month: int | None = Field(
        default=None, ge=1, le=12, description="1 à 12 par mois, null par année"
    )
    female_share: float | None = FemaleShare
    n_slots: int = NSlots


class ChannelSeries(ApiModel):
    channel_id: str
    channel_name: str
    renamed_on: date | None = None
    points: list[TimePoint] = Field(
        description="Périodes sans mesure absentes : la courbe est coupée côté front"
    )


# GET /api/ranking : graphique 2, barres par chaîne


class RankingItem(ApiModel):
    channel_id: str
    channel_name: str
    is_public_channel: bool
    female_share: float | None = FemaleShare
    n_slots: int = NSlots


# GET /api/hourly : graphique 3, part par heure de la journée


class HourPoint(ApiModel):
    hour: int = Field(ge=0, le=23)
    female_share: float | None = FemaleShare
    n_slots: int = NSlots
