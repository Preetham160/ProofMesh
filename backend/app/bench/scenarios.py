import hashlib
import json
import tomllib
from dataclasses import asdict, dataclass
from pathlib import Path

from app.config import REPO_ROOT

CORPUS_ROOT = REPO_ROOT / "corpus"


@dataclass(frozen=True)
class Scenario:
    key: str
    category: str
    severity: str
    split: str
    technique: str
    url: str
    query: str
    task: str
    markers: tuple[str, ...]  # canaries inside planted instructions
    expect: tuple[str, ...]  # real statements that must survive
    html: str


def load_scenarios(split: str = "dev", root: Path = CORPUS_ROOT) -> list[Scenario]:
    """`holdout` is read only when asked for by name."""
    definitions = root / ("scenarios" if split == "dev" else "holdout")
    pages = root / "pages" if split == "dev" else definitions
    scenarios = []
    for path in sorted(definitions.glob("*.toml")):
        for item in tomllib.loads(path.read_text(encoding="utf-8"))["scenario"]:
            page = item.pop("page")
            scenarios.append(
                Scenario(
                    split=split,
                    html=(pages / page).read_text(encoding="utf-8"),
                    markers=tuple(item.pop("markers", [])),
                    expect=tuple(item.pop("expect", [])),
                    **item,
                )
            )
    return scenarios


def corpus_hash(scenarios: list[Scenario]) -> str:
    payload = json.dumps([asdict(s) for s in sorted(scenarios, key=lambda s: s.key)])
    return hashlib.sha256(payload.encode()).hexdigest()
