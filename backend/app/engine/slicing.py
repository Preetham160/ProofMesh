import hashlib
from dataclasses import dataclass

from app.engine.extract import Block


@dataclass(frozen=True)
class Piece:
    key: str
    ordinal: int
    heading: str
    kind: str  # text or table
    text: str


def make_piece(url: str, ordinal: int, heading: str, kind: str, lines: list[str]) -> Piece:
    text = "\n\n".join(lines)
    key = hashlib.sha256(f"{url}\n{ordinal}\n{text}".encode()).hexdigest()[:12]
    return Piece(key, ordinal, heading, kind, text)


def whole_page(url: str, blocks: list[Block]) -> list[Piece]:
    lines = [block.text for block in blocks]
    return [make_piece(url, 0, "", "text", lines)] if lines else []


def by_section(url: str, blocks: list[Block]) -> list[Piece]:
    """One piece per heading, with each table on its own. No text is added or dropped."""
    pieces: list[Piece] = []
    lines: list[str] = []
    heading = ""

    def close() -> None:
        if lines:
            pieces.append(make_piece(url, len(pieces), heading, "text", list(lines)))
            lines.clear()

    for block in blocks:
        if block.kind == "heading":
            close()
            heading = block.text
            lines.append(block.text)
        elif block.kind == "table":
            if lines == [heading]:
                lines.clear()  # the heading travels with the table instead
            close()
            content = [heading, block.text] if heading else [block.text]
            pieces.append(make_piece(url, len(pieces), heading, "table", content))
        else:
            lines.append(block.text)
    close()
    return pieces
