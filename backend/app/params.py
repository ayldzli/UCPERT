"""Shared request-parameter types.

Ids are PostgreSQL INTEGER columns (max 2,147,483,647). Out-of-range values must be rejected with a
400 before they reach the database – otherwise the driver raises and the user sees a 500 (BUG-12).
Declaring the range here also puts it in the OpenAPI schema, so clients and fuzzers know the limits.
"""

from typing import Annotated

from fastapi import Path, Query
from pydantic import BaseModel, Field, field_validator

MAX_DB_INT = 2_147_483_647

PathId = Annotated[int, Path(ge=1, le=MAX_DB_INT)]
OptionalQueryId = Annotated[int | None, Query(ge=1, le=MAX_DB_INT)]
BodyId = Annotated[int, Field(ge=1, le=MAX_DB_INT)]
Offset = Annotated[int, Query(ge=0, le=MAX_DB_INT)]


NUL = "\x00"


def contains_nul(value) -> bool:
    return isinstance(value, str) and NUL in value


class InputModel(BaseModel):
    """Base for every JSON request body. PostgreSQL cannot store or compare text containing NUL (0x00)
    characters, so they are rejected here with a field-level 400 instead of crashing the database (BUG-13)."""

    @field_validator("*", mode="after")
    @classmethod
    def _no_nul_characters(cls, value):
        if contains_nul(value):
            raise ValueError("NUL characters are not allowed.")
        return value
