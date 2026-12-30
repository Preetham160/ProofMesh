import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app import __version__
from app.api import health, search
from app.config import Settings, get_settings
from app.db.session import make_engine
from app.engine.config import PROOFMESH
from app.engine.fetch import fetch_page

logger = logging.getLogger("proofmesh")


def error_response(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status_code=status)


def create_app(settings: Settings | None = None) -> FastAPI:
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s"
    )
    settings = settings or get_settings()

    app = FastAPI(title="ProofMesh API", version=__version__)
    app.state.engine = make_engine(settings.database_url)
    app.state.search_config = PROOFMESH
    app.state.fetch = fetch_page
    app.include_router(health.router)
    app.include_router(search.router)

    @app.exception_handler(HTTPException)
    async def http_error(_request: Request, exc: HTTPException):
        return error_response(exc.status_code, "http_error", str(exc.detail))

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request: Request, exc: RequestValidationError):
        fields = ", ".join(".".join(str(p) for p in e["loc"]) for e in exc.errors())
        return error_response(422, "invalid_request", f"Invalid fields: {fields}")

    @app.exception_handler(Exception)
    async def unhandled_error(request: Request, exc: Exception):
        logger.error("unhandled error path=%s", request.url.path, exc_info=exc)
        return error_response(500, "internal_error", "Unexpected server error.")

    return app
