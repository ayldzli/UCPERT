"""UCPERT FastAPI application entry point.

Run locally:  uvicorn app.main:app --reload   (from the backend/ folder)
API docs:     http://localhost:8000/docs
"""

import logging
from urllib.parse import parse_qsl

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DataError

from app import models  # noqa: F401  (registers tables)
from app.config import CORS_ORIGINS
from app.database import Base, engine
from app.params import NUL
from app.routers import admin, auth, courses, curriculum, plans, recommendations, sharing
from app.services.errors import ServiceError

log = logging.getLogger("ucpert")


def create_app(create_tables: bool = True) -> FastAPI:
    app = FastAPI(title="UCPERT API", version="0.4.0", description="University Course Planner – first-release backend")
    app.add_middleware(
        CORSMiddleware, allow_origins=CORS_ORIGINS, allow_credentials=True, allow_methods=["*"], allow_headers=["*"]
    )

    @app.middleware("http")
    async def reject_nul_in_url(request: Request, call_next):
        # BUG-13: path and query values (e.g. /shared/%00, ?q=%00) reach the database as text.
        query_values = [x for pair in parse_qsl(request.url.query, keep_blank_values=True) for x in pair]
        if NUL in request.url.path or any(NUL in v for v in query_values):
            return JSONResponse(
                status_code=400,
                content={
                    "error": "The request contains invalid characters.",
                    "details": [{"field": "url", "message": "NUL characters are not allowed."}],
                },
            )
        return await call_next(request)

    @app.exception_handler(DataError)
    async def database_data_error(request: Request, exc: DataError):
        # Safety net: a value the database cannot store (out of range, invalid characters…) is the
        # client's input problem – answer 400 instead of crashing with 500, and log it for us.
        log.warning("Database rejected request data on %s %s: %s", request.method, request.url.path, exc.orig)
        return JSONResponse(
            status_code=400, content={"error": "The request contains a value that cannot be stored or searched."}
        )

    @app.exception_handler(ServiceError)
    async def service_error(_: Request, exc: ServiceError):
        body = {"error": exc.message}
        if exc.details is not None:
            body["details"] = exc.details
        headers = dict(exc.headers or {})
        if exc.status_code == 401:
            headers["WWW-Authenticate"] = "Bearer"
        return JSONResponse(status_code=exc.status_code, content=body, headers=headers)

    @app.exception_handler(RequestValidationError)
    async def request_error(_: Request, exc: RequestValidationError):
        details = [{"field": ".".join(str(p) for p in e["loc"][1:]), "message": e["msg"]} for e in exc.errors()]
        # BUG-24: also used for wrong types and out-of-range values, so the message must not say "missing".
        return JSONResponse(
            status_code=400, content={"error": "Some fields are missing or invalid.", "details": details}
        )

    @app.get("/health", tags=["meta"])
    def health():
        return {"status": "ok"}

    for r in (
        auth.router,
        curriculum.router,
        courses.router,
        plans.router,
        recommendations.router,
        sharing.router,
        admin.router,
    ):
        app.include_router(r)

    if create_tables:
        Base.metadata.create_all(bind=engine)
    return app


app = create_app()
