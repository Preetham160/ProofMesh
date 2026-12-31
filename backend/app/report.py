"""Filing what the screen found as a GitHub issue, through Produck.

The only external write in ProofMesh. It is not available to agents. Nothing is written
without an approval naming the exact finding, an existing report is looked for first, and
the write is never retried: after an unclear answer we look again before saying anything.

The issue never quotes the removed text, so it cannot carry it to whoever reads it next.
A report on a demonstration page says so in its title and first line, so that a test cannot
be mistaken for a real finding.
"""

import hashlib
import re
import threading
import time
from collections import Counter
from collections.abc import Iterator
from urllib.parse import urlsplit

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Operation
from app.engine.config import RULES_VERSION
from app.integrations.produck import ServiceError
from app.service import ProofMesh
from app.trace import Trace

REPO_NAME = re.compile(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+")
ISSUE_URL = re.compile(r"https://github\.com/[\w.-]+/[\w.-]+/issues/\d+")
# The write may have happened although we did not hear so.
UNCLEAR = frozenset({"timeout", "unavailable", "truncated", "invalid_response", "provider_error"})

# A finding's location is usually a tag name, and a page can invent tag names that read as
# words. Only these are repeated in a report.
LOCATIONS = frozenset(
    "a article aside blockquote body comment dd description details div dl dt em figure footer "
    "form h1 h2 h3 h4 h5 h6 header heading i li main nav ol p pre section small span strong "
    "style table td text th title tr ul".split()
) | {"code", "table row"}

_one_write_at_a_time = threading.Lock()


def nested(value) -> Iterator[tuple[str, object]]:
    if isinstance(value, dict):
        for key, item in value.items():
            yield key, item
            yield from nested(item)
    elif isinstance(value, list):
        for item in value:
            yield from nested(item)


def matching_issues(data: dict) -> list:
    """The issues a search returned. An unrecognised shape is a failure, not "none"."""
    for key, value in nested({"reply": data}):
        if key in ("items", "issues") and isinstance(value, list):
            return value
    raise ServiceError("invalid_response", "The search reply holds no list of issues.")


def issue_url(data: dict) -> str | None:
    for _, value in nested(data):
        if isinstance(value, str) and ISSUE_URL.fullmatch(value):
            return value
    return None


class Reporter:
    def __init__(self, service: ProofMesh):
        self.service = service
        self.repo = service.settings.proofmesh_report_repo.strip()

    def draft(self, url: str) -> dict | None:
        screening = self.service.screening(url)
        if not screening["detections"]:
            return None
        fingerprint = hashlib.sha256(f"{url}\n{screening['content_hash']}".encode()).hexdigest()[:16]
        findings = Counter(
            (d["rule"], d["action"], d["location"] if d["location"] in LOCATIONS else "element")
            for d in screening["detections"]
        )
        address = url.replace("`", "%60").replace("\n", "")
        host = urlsplit(url).hostname or "unknown host"
        demonstration = screening["source"] == "corpus"
        read_by = screening["fetched_by"]
        opening = []
        if demonstration:
            read_by = "corpus (the project's demonstration files, not fetched from the web)"
            opening = [
                "**This is a ProofMesh test report, not a real incident.** The page is a "
                "fictional demonstration fixture shipped with ProofMesh, built with hidden text "
                "on purpose to exercise the screen. No real site or real-world attack is "
                "involved, and nothing needs investigating.",
                "",
            ]
        lines = [
            *opening,
            "ProofMesh's screen acted on this page. The text it acted on is deliberately not "
            "quoted here, so this report cannot pass it on.",
            "",
            f"- Page: `{address}`" + (" (fictional)" if demonstration else ""),
            f"- Content hash: `{screening['content_hash']}`",
            f"- Read by: {read_by}; hidden markup inspected: "
            f"{'yes' if screening['markup_inspected'] else 'no'}",
            f"- Screen rules version: `{RULES_VERSION}`",
            f"- Characters: {screening['chars_ordinary']} from an ordinary extractor, "
            f"{screening['chars_screened']} after screening",
            "",
            "Findings:",
            *(
                f"- `{rule}` ({action}, in {location}) x{count}"
                for (rule, action, location), count in sorted(findings.items())
            ),
            "",
            f"proofmesh-fp-{fingerprint}",
        ]
        title = (
            f"[ProofMesh test] Demonstration finding on a fictional fixture page ({host})"
            if demonstration
            else f"[ProofMesh] Planted instructions found on {host}"
        )
        return {
            "fingerprint": fingerprint,
            "repo": self.repo or None,
            "title": title,
            "body": "\n".join(lines),
        }

    def preview(self, url: str, trace: Trace | None = None) -> dict:
        """What would be filed, and whether it already is. Writes nothing.

        `trace` records the duplicate search, if one is made."""
        draft = self.draft(url)
        if draft is None:
            return {"status": "nothing_to_report", "draft": None, "existing": None, "detail": ""}
        status, existing, detail = self._check(draft["fingerprint"], trace)
        return {"status": status, "draft": draft, "existing": existing, "detail": detail}

    def create(self, url: str, approval: str, actor: str = "api") -> dict:
        with _one_write_at_a_time:
            preview = self.preview(url)
            if preview["status"] != "ready":
                return preview
            draft = preview["draft"]
            if approval != draft["fingerprint"]:
                return preview | {
                    "status": "approval_required",
                    "detail": "The approval does not match this finding. Preview it again.",
                }
            return preview | self._write(draft, actor)

    def _check(
        self, fingerprint: str, trace: Trace | None = None
    ) -> tuple[str, str | None, str]:
        if not REPO_NAME.fullmatch(self.repo):
            return "not_configured", None, "Set PROOFMESH_REPORT_REPO to owner/name."
        if existing := self._filed_here(fingerprint):
            return "duplicate", existing, "Already filed from this install."
        try:
            found = self._search(fingerprint, trace)
        except ServiceError as error:
            if error.kind == "connect_required":
                return "connect_required", None, "Connect GitHub in Produck first."
            return "check_failed", None, f"Could not check for duplicates ({error.kind})."
        if found:
            return "duplicate", issue_url({"items": found}), "An issue with this finding exists."
        return "ready", None, ""

    def _search(self, fingerprint: str, trace: Trace | None = None) -> list:
        query = f'repo:{self.repo} is:issue "proofmesh-fp-{fingerprint}" in:body'
        started, outcome, detail = time.monotonic(), "ok", ""
        try:
            with self.service.produck() as produck:
                return matching_issues(produck.run("GITHUB_SEARCH_ISSUES", {"q": query}))
        except ServiceError as error:
            outcome, detail = error.kind, error.message
            raise
        finally:
            if trace:
                trace.step(
                    "report", "github", "produck", outcome,
                    service="GITHUB_SEARCH_ISSUES", started=started, detail=detail,
                )  # fmt: skip

    def _filed_here(self, fingerprint: str) -> str | None:
        with Session(self.service.engine) as session:
            rows = session.scalars(
                select(Operation).where(Operation.kind == "report", Operation.outcome == "created")
            )
            for row in rows:
                if row.summary.get("fingerprint") == fingerprint:
                    return row.summary.get("issue") or "filed"
        return None

    def _write(self, draft: dict, actor: str) -> dict:
        fingerprint = draft["fingerprint"]
        trace = Trace("report", actor, {"repo": self.repo, "fingerprint": fingerprint})
        owner, repo = self.repo.split("/")
        status, issue, detail = "failed", None, ""
        try:
            with self.service.produck() as produck:
                data = produck.run(
                    "GITHUB_CREATE_AN_ISSUE",
                    {"owner": owner, "repo": repo, "title": draft["title"], "body": draft["body"]},
                )
            issue = issue_url(data)
            status = "created" if issue else "unconfirmed"
            trace.step("report", "github", "produck", "ok", service="GITHUB_CREATE_AN_ISSUE")
        except ServiceError as error:
            detail = error.message
            trace.step(
                "report", "github", "produck", error.kind,
                service="GITHUB_CREATE_AN_ISSUE", detail=error.message,
            )  # fmt: skip
            if error.kind in UNCLEAR:
                status = "unconfirmed"
        if status == "unconfirmed":
            try:
                if found := self._search(fingerprint):
                    status, issue = "created", issue_url({"items": found})
            except ServiceError:
                pass
            if status == "unconfirmed":
                detail = "No clear answer. Check the repository before trying again."
        with Session(self.service.engine) as session:
            trace.save(session, status, {"fingerprint": fingerprint, "issue": issue})
        return {"status": status, "existing": issue, "detail": detail}
