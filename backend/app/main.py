"""UCPERT FastAPI application entry point.

Run locally:  uvicorn app.main:app --reload   (from the backend/ folder)
API docs:     http://localhost:8000/docs
"""
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import models  # noqa: F401  (registers tables)
from app.config import CORS_ORIGINS
from app.database import Base, engine
from app.routers import auth, courses, curriculum, plans, recommendations, sharing
from app.services.errors import ServiceError


def create_app(create_tables: bool = True) -> FastAPI:
    app = FastAPI(title="UCPERT API", version="0.4.0",
                  description="University Course Planner – first-release backend")
    app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_credentials=True,
                       allow_methods=["*"], allow_headers=["*"])

    @app.exception_handler(ServiceError)
    async def service_error(_: Request, exc: ServiceError):
        body = {"error": exc.message}
        if exc.details is not None:
            body["details"] = exc.details
        headers = {"WWW-Authenticate": "Bearer"} if exc.status_code == 401 else None
        return JSONResponse(status_code=exc.status_code, content=body, headers=headers)

    @app.exception_handler(RequestValidationError)
    async def request_error(_: Request, exc: RequestValidationError):
        details = [{"field": ".".join(str(p) for p in e["loc"][1:]), "message": e["msg"]} for e in exc.errors()]
        return JSONResponse(status_code=400, content={"error": "Request is missing required fields.",
                                                      "details": details})

    @app.get("/health", tags=["meta"])
    def health():
        return {"status": "ok"}

    for r in (auth.router, curriculum.router, courses.router, plans.router,
              recommendations.router, sharing.router):
        app.include_router(r)

    if create_tables:
        Base.metadata.create_all(bind=engine)
    return app


app = create_app()
