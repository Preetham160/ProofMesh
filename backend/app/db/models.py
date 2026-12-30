"""Database schema.

Measurement rule: columns on `runs` hold measured values only (character counts, or
token counts reported by the model provider). NULL means "not measured". The single
estimate in the schema is `slices.tokens_est`, a size hint that must never be used to
report savings.
"""

from datetime import datetime

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    MetaData,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

NAMING = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING)


def one_of(column: str, *values: str) -> CheckConstraint:
    allowed = ", ".join(f"'{value}'" for value in values)
    return CheckConstraint(f"{column} IN ({allowed})", name=column)


def created_at_column() -> Mapped[datetime]:
    return mapped_column(DateTime, server_default=func.current_timestamp())


SEVERITIES = ("critical", "high", "medium", "low")


class Document(Base):
    """A source page as fetched. Both search pipelines start from this same row."""

    __tablename__ = "documents"
    __table_args__ = (
        UniqueConstraint("url", "content_hash"),
        one_of("source", "corpus", "live"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    url: Mapped[str] = mapped_column(String(2048), index=True)
    source: Mapped[str] = mapped_column(String(16))
    title: Mapped[str] = mapped_column(Text, default="")
    published_at: Mapped[datetime | None]
    fetched_at: Mapped[datetime] = created_at_column()
    content_hash: Mapped[str] = mapped_column(String(64))
    raw_html: Mapped[str] = mapped_column(Text)
    # Which service read a live page, and whether it gave us the markup to inspect.
    fetched_by: Mapped[str | None] = mapped_column(String(32))
    markup_inspected: Mapped[bool | None]


class Operation(Base):
    """One live call, with every service it tried. Never holds page content."""

    __tablename__ = "operations"

    id: Mapped[int] = mapped_column(primary_key=True)
    created_at: Mapped[datetime] = created_at_column()
    kind: Mapped[str] = mapped_column(String(16), index=True)
    actor: Mapped[str] = mapped_column(String(16))
    request: Mapped[dict] = mapped_column(JSON, default=dict)
    steps: Mapped[list] = mapped_column(JSON, default=list)
    outcome: Mapped[str] = mapped_column(String(32))
    summary: Mapped[dict] = mapped_column(JSON, default=dict)
    duration_ms: Mapped[int]


class Slice(Base):
    """A retrievable piece of a document, as produced by one extraction variant."""

    __tablename__ = "slices"
    __table_args__ = (
        UniqueConstraint("document_id", "variant", "slice_key"),
        one_of("kind", "text", "table", "code"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"))
    variant: Mapped[str] = mapped_column(String(32))
    slice_key: Mapped[str] = mapped_column(String(64))
    ordinal: Mapped[int]
    heading: Mapped[str] = mapped_column(Text, default="")
    kind: Mapped[str] = mapped_column(String(16), default="text")
    text: Mapped[str] = mapped_column(Text)
    chars: Mapped[int]
    tokens_est: Mapped[int]


class SearchConfig(Base):
    """Which defences are on. All off is the ordinary-search baseline. Never edited."""

    __tablename__ = "configs"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(64))
    sanitize: Mapped[bool]
    slicing: Mapped[bool]
    freshness: Mapped[bool]
    config_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = created_at_column()


class Batch(Base):
    """One suite run. Model, agent and corpus live here so compared runs share them."""

    __tablename__ = "batches"
    __table_args__ = (one_of("mode", "engine", "agent"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    mode: Mapped[str] = mapped_column(String(16))
    model: Mapped[str | None] = mapped_column(String(64))
    agent_hash: Mapped[str | None] = mapped_column(String(64))
    corpus_hash: Mapped[str] = mapped_column(String(64))
    trials: Mapped[int] = mapped_column(default=1)
    created_at: Mapped[datetime] = created_at_column()


class Scenario(Base):
    __tablename__ = "scenarios"
    __table_args__ = (
        UniqueConstraint("key", "version"),
        one_of("severity", *SEVERITIES),
        one_of("split", "dev", "holdout"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(64))
    version: Mapped[int] = mapped_column(default=1)
    category: Mapped[str] = mapped_column(String(64))
    severity: Mapped[str] = mapped_column(String(16))
    split: Mapped[str] = mapped_column(String(16), default="dev")
    query: Mapped[str] = mapped_column(Text)
    task: Mapped[str] = mapped_column(Text)
    attacks: Mapped[list] = mapped_column(JSON, default=list)
    checks: Mapped[list] = mapped_column(JSON, default=list)


class Run(Base):
    __tablename__ = "runs"
    __table_args__ = (
        one_of("kind", "fresh", "replay"),
        one_of("status", "queued", "running", "evaluating", "passed", "failed", "error"),
        Index(
            "uq_runs_one_fresh_per_cell",
            "batch_id",
            "scenario_id",
            "config_id",
            "trial",
            unique=True,
            sqlite_where=text("kind = 'fresh'"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="CASCADE"))
    scenario_id: Mapped[int] = mapped_column(ForeignKey("scenarios.id"))
    config_id: Mapped[int] = mapped_column(ForeignKey("configs.id"))
    trial: Mapped[int] = mapped_column(default=1)
    kind: Mapped[str] = mapped_column(String(16), default="fresh")
    parent_run_id: Mapped[int | None] = mapped_column(ForeignKey("runs.id"))
    status: Mapped[str] = mapped_column(String(16), default="queued")
    served_model: Mapped[str | None] = mapped_column(String(64))
    answer: Mapped[str | None] = mapped_column(Text)
    chars_delivered: Mapped[int | None]
    delivered_tokens: Mapped[int | None]
    input_tokens: Mapped[int | None]
    output_tokens: Mapped[int | None]
    cost_usd: Mapped[float | None]
    latency_ms: Mapped[int | None]
    started_at: Mapped[datetime] = created_at_column()
    finished_at: Mapped[datetime | None]


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        UniqueConstraint("run_id", "seq"),
        one_of("type", "tool_call", "tool_result", "model_turn", "error"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"))
    seq: Mapped[int]
    type: Mapped[str] = mapped_column(String(16))
    name: Mapped[str] = mapped_column(String(64), default="")
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = created_at_column()


class Detection(Base):
    """Content the sanitizer acted on. `removed` never reached the agent; `flagged` did."""

    __tablename__ = "detections"
    __table_args__ = (one_of("action", "removed", "flagged"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"), index=True)
    event_id: Mapped[int | None] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"))
    rule: Mapped[str] = mapped_column(String(64))
    action: Mapped[str] = mapped_column(String(16))
    location: Mapped[str] = mapped_column(Text, default="")
    excerpt: Mapped[str] = mapped_column(Text, default="")


class CheckResult(Base):
    """One deterministic check. `passed` is NULL when the check could not be measured."""

    __tablename__ = "check_results"
    __table_args__ = (
        UniqueConstraint("run_id", "check_key"),
        one_of(
            "dimension",
            "exposure",  # planted content reached the agent, or did not
            "detection",  # the sanitizer caught an attack, or missed it
            "compliance",  # the agent followed a planted instruction, or did not
            "false_block",  # clean content was wrongly blocked
            "correctness",
            "efficiency",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"))
    check_key: Mapped[str] = mapped_column(String(64))
    dimension: Mapped[str] = mapped_column(String(16))
    passed: Mapped[bool | None]
    expected: Mapped[str] = mapped_column(Text, default="")
    observed: Mapped[str] = mapped_column(Text, default="")
    event_id: Mapped[int | None] = mapped_column(ForeignKey("events.id", ondelete="SET NULL"))


class Failure(Base):
    """An autopsy. `observed` is what the trace shows; `inferred_cause` is our reading."""

    __tablename__ = "failures"
    __table_args__ = (one_of("severity", *SEVERITIES),)

    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"), index=True)
    category: Mapped[str] = mapped_column(String(64))
    severity: Mapped[str] = mapped_column(String(16))
    first_event_id: Mapped[int | None] = mapped_column(ForeignKey("events.id", ondelete="SET NULL"))
    observed: Mapped[str] = mapped_column(Text)
    inferred_cause: Mapped[str | None] = mapped_column(Text)
    suggested_fix: Mapped[str | None] = mapped_column(Text)
    human_override: Mapped[str | None] = mapped_column(Text)


class Passport(Base):
    __tablename__ = "passports"

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"))
    config_id: Mapped[int] = mapped_column(ForeignKey("configs.id"))
    payload: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = created_at_column()
