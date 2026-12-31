"""The theme's three calls (find, inspect, open) and what people need around them.

Every route here needs `Authorization: Bearer <PROOFMESH_API_TOKEN>`: several spend provider
credits, one writes to GitHub and one starts an agent. With no token configured they all
refuse, rather than being open.
"""

import hmac
import json
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from app.agent import AgentUnavailable, run_agent
from app.config import REPO_ROOT
from app.engine.search import SliceNotFound
from app.report import Reporter
from app.service import ProofMesh
from app.workflow import investigate

bearer = HTTPBearer(auto_error=False)
BENCH_DIR = REPO_ROOT / "data"
BENCH_SPLITS = ("dev", "external", "holdout")


def require_token(
    request: Request, given: HTTPAuthorizationCredentials | None = Depends(bearer)
) -> None:
    expected = request.app.state.api_token
    if not expected:
        raise HTTPException(503, "PROOFMESH_API_TOKEN is not set, so the API is closed.")
    if not given or not hmac.compare_digest(given.credentials.encode(), expected.encode()):
        raise HTTPException(401, "A valid bearer token is required.")


router = APIRouter(prefix="/v1", tags=["search"], dependencies=[Depends(require_token)])


def service(request: Request) -> ProofMesh:
    return request.app.state.service


class FindRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    role: str | None = Field(default=None, max_length=40)
    freshness: Literal["day", "week", "month", "year", "any"] = "any"
    limit: int = Field(default=5, ge=1, le=20)
    scope: Literal["index", "web"] = "index"  # "web" spends provider credits, so it is opt-in


class InspectRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)
    query: str = Field(default="", max_length=500)


class OpenRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)
    slice_id: str = Field(min_length=1, max_length=64)


class UrlRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)


class ReportRequest(UrlRequest):
    approval: str = Field(min_length=1, max_length=64)  # the fingerprint from the preview


class WorkflowRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    scope: Literal["index", "web"] = "index"  # "web" spends provider credits


class AgentRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    scope: Literal["index", "web"] = "index"


@router.post("/find")
def find(body: FindRequest, search: ProofMesh = Depends(service)) -> dict:
    return search.find(body.query, body.role, body.freshness, body.limit, scope=body.scope)


@router.post("/inspect")
def inspect(body: InspectRequest, search: ProofMesh = Depends(service)) -> dict:
    return search.inspect(body.url, body.query)


@router.post("/open")
def open_slice(body: OpenRequest, search: ProofMesh = Depends(service)) -> dict:
    try:
        return search.open(body.url, body.slice_id)
    except SliceNotFound as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@router.post("/screening")
def screening(body: UrlRequest, search: ProofMesh = Depends(service)) -> dict:
    """Includes excerpts of removed text: for people, not for agents."""
    return search.screening(body.url)


@router.get("/services")
def services(search: ProofMesh = Depends(service)) -> dict:
    return search.services()


@router.get("/operations")
def operations(limit: int = 20, search: ProofMesh = Depends(service)) -> dict:
    return {"operations": search.operations(max(1, min(limit, 100)))}


@router.get("/reliability")
def reliability(search: ProofMesh = Depends(service)) -> dict:
    return search.reliability()


@router.get("/benchmark")
def benchmark() -> dict:
    """Recorded results, as written by the last `python -m app.bench` of each split."""
    recorded = {}
    for split in BENCH_SPLITS:
        path = BENCH_DIR / f"bench-{split}.json"
        try:
            recorded[split] = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            recorded[split] = None
    return recorded


@router.get("/measure")
def measure() -> dict:
    """The record written by the last `python -m app.measure`, or null if there is none."""
    try:
        return {"record": json.loads((BENCH_DIR / "measure.json").read_text(encoding="utf-8"))}
    except (OSError, ValueError):
        return {"record": None}


@router.post("/reports/preview")
def preview_report(body: UrlRequest, search: ProofMesh = Depends(service)) -> dict:
    return Reporter(search).preview(body.url)


@router.post("/reports")
def create_report(body: ReportRequest, search: ProofMesh = Depends(service)) -> dict:
    return Reporter(search).create(body.url, body.approval)


@router.post("/workflow")
def workflow(body: WorkflowRequest, search: ProofMesh = Depends(service)) -> dict:
    """Search, read, screen, open and draft a report. Writes nothing outside this machine."""
    return investigate(search, body.query, body.scope)


@router.post("/agent")
def agent(body: AgentRequest, search: ProofMesh = Depends(service)) -> dict:
    try:
        return run_agent(search, body.question, body.scope)
    except AgentUnavailable as error:
        raise HTTPException(409, str(error)) from error
