"""What one operation did: which service was tried, how, and what came of it."""

import json
import logging
import time

from sqlalchemy.orm import Session

from app.db.models import Operation

logger = logging.getLogger("proofmesh.ops")


class Trace:
    def __init__(self, kind: str, actor: str, request: dict):
        self.kind = kind
        self.actor = actor
        self.request = request
        self.steps: list[dict] = []
        self.started = time.monotonic()

    def step(
        self,
        step: str,
        provider: str,
        via: str,  # produck, direct or local
        outcome: str,
        *,
        service: str = "",
        started: float | None = None,
        attempt: int = 1,
        detail: str = "",
        **extra,
    ) -> None:
        entry = {
            "step": step,
            "provider": provider,
            "via": via,
            "service": service,
            "outcome": outcome,
            "attempt": attempt,
            "detail": detail,
            "ms": round((time.monotonic() - started) * 1000) if started else 0,
            **extra,
        }
        self.steps.append(entry)
        logger.info(json.dumps({"operation": self.kind, "actor": self.actor, **entry}))

    def save(self, session: Session, outcome: str, summary: dict) -> int:
        row = Operation(
            kind=self.kind,
            actor=self.actor,
            request=self.request,
            steps=self.steps,
            outcome=outcome,
            summary=summary,
            duration_ms=round((time.monotonic() - self.started) * 1000),
        )
        session.add(row)
        session.commit()
        return row.id
