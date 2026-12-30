import hashlib
from dataclasses import dataclass
from pathlib import Path

# Changes whenever the code that turns a page into slices changes.
RULES_VERSION = hashlib.sha256(
    b"".join(
        (Path(__file__).parent / name).read_bytes()
        for name in ("extract.py", "slicing.py", "sanitize.py")
    )
).hexdigest()[:8]


@dataclass(frozen=True)
class EngineConfig:
    """Which parts of the engine are on. All off is ordinary search."""

    name: str
    sanitize: bool = False
    slicing: bool = False
    freshness: bool = False

    @property
    def variant(self) -> str:
        """Identifies the stored slices: only these two switches change their text."""
        return f"s{int(self.sanitize)}c{int(self.slicing)}-{RULES_VERSION}"

    @property
    def config_hash(self) -> str:
        flags = f"{self.sanitize}{self.slicing}{self.freshness}:{RULES_VERSION}"
        return hashlib.sha256(f"{self.name}:{flags}".encode()).hexdigest()


BASELINE = EngineConfig("baseline")
SLICED = EngineConfig("sliced", slicing=True)

PROOFMESH = EngineConfig("proofmesh", sanitize=True, slicing=True)

# SLICED is ProofMesh with the sanitizer switched off: it shows which part does the work.
PRESETS = (BASELINE, SLICED, PROOFMESH)
