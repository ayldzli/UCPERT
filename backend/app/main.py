"""UCPERT FastAPI application entry point.

Run locally:  uvicorn app.main:app --reload   (from the backend/ folder)
API docs:     http://localhost:8000/docs
"""

import logging
import re
import time
import uuid
from urllib.parse import parse_qsl

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DataError
from sqlalchemy.exc import TimeoutError as PoolTimeout

from app import models  # noqa: F401  (registers tables)
from app.config import CORS_ORIGINS, LOG_BACKUP_DAYS, LOG_FILE, LOG_LEVEL
from app.database import Base, engine
from app.logging_config import request_id_var, setup_logging
from app.params import NUL
from app.routers import admin, auth, calendar_feeds, courses, curriculum, plans, recommendations, sharing
from app.services.errors import ServiceError

log = logging.getLogger("ucpert")
request_log = logging.getLogger("ucpert.request")
SAFE_REQUEST_ID = re.compile(r"^[A-Za-z0-9-]{1,64}$")


def create_app(create_tables: bool = True) -> FastAPI:
    setup_logging(LOG_LEVEL, LOG_FILE or None, LOG_BACKUP_DAYS)
    app = FastAPI(title="UCPERT API", version="0.4.0", description="University Course Planner – first-release backend")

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

    @app.middleware("http")
    async def request_logging(request: Request, call_next):
        """Outermost layer: gives every request an id, logs one line per request and turns unexpected errors
        into a JSON 500 (with the id, so a user's report can be matched to the log)."""
        incoming = request.headers.get("x-request-id", "")
        rid = incoming if SAFE_REQUEST_ID.match(incoming) else uuid.uuid4().hex[:16]
        token = request_id_var.set(rid)
        start = time.perf_counter()
        try:
            try:
                response = await call_next(request)
            except Exception:
                log.exception("Unhandled error on %s %s", request.method, request.url.path)
                response = JSONResponse(
                    status_code=500,
                    content={"error": "Something went wrong on our side. Please try again.", "request_id": rid},
                )
            ms = (time.perf_counter() - start) * 1000
            user = getattr(request.state, "user_id", "-")
            level = logging.ERROR if response.status_code >= 500 else logging.INFO
            # Path only – the query string can contain search text, so it is not logged.
            request_log.log(
                level, "%s %s -> %s %.0f ms user=%s", request.method, request.url.path, response.status_code, ms, user
            )
            response.headers["X-Request-ID"] = rid
            return response
        finally:
            request_id_var.reset(token)

    # Added last = outermost layer: every response, including the 400/500 answers the middlewares above
    # build themselves, gets the CORS headers – otherwise the browser hides them and the app can only say
    # "Cannot reach the server".
    app.add_middleware(
        CORSMiddleware, allow_origins=CORS_ORIGINS, allow_credentials=True, allow_methods=["*"], allow_headers=["*"]
    )

    @app.exception_handler(PoolTimeout)
    async def database_busy(request: Request, exc: PoolTimeout):
        # BUG-27: every database connection is in use for longer than DB_POOL_TIMEOUT – say so quickly.
        log.warning("Database pool exhausted on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=503,
            content={"error": "The server is busy right now. Please try again in a moment."},
            headers={"Retry-After": "2"},
        )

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
        if exc.status_code >= 500:
            log.warning("Service unavailable: %s (%s)", exc.message, repr(exc.__cause__) if exc.__cause__ else "-")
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
        """Liveness: the process answers (no database call)."""
        return {"status": "ok"}

    @app.get("/health/ready", tags=["meta"])
    def ready():
        """Readiness (beyond the SRS): the API can reach its database. For Docker, hosting and monitoring."""
        from sqlalchemy import text

        from app.database import engine as db_engine

        try:
            with db_engine.connect() as conn:
                conn.execute(text("SELECT 1"))
        except Exception as exc:  # any failure means "not ready" – details only in the log
            log.warning("Readiness check failed: %r", exc)
            return JSONResponse(status_code=503, content={"status": "not ready", "database": "unreachable"})
        return {"status": "ready", "database": "ok"}

    for r in (
        auth.router,
        curriculum.router,
        courses.router,
        plans.router,
        recommendations.router,
        sharing.router,
        admin.router,
        calendar_feeds.router,
    ):
        app.include_router(r)

    if create_tables:
        Base.metadata.create_all(bind=engine)
    return app


app = create_app()
