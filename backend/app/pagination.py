"""Splits what an agent is handed into parts it can take in.

This runs after screening, on text the engine has already produced. It only ever slices that
text, so the parts joined in order are exactly the screened text and nothing else.
"""

SECTION_PART_CHARS = 8_000
OUTLINE_PAGE_SIZE = 40
LABEL_CHARS = 200


class OffsetOutOfRange(Exception):
    pass


def check_offset(offset: int, length: int) -> None:
    if offset < 0 or offset >= max(length, 1):
        raise OffsetOutOfRange(
            f"offset {offset} is outside the {length} available. Use 0 or the next_offset given."
        )


def part_end(text: str, start: int, size: int) -> int:
    """Where the part beginning at `start` ends: between paragraphs, lines or words if it can."""
    if len(text) - start <= size:
        return len(text)
    for separator in ("\n\n", "\n", " "):
        found = text.rfind(separator, start + size // 2, start + size)
        if found != -1:
            return found + len(separator)
    return start + size


def text_part(text: str, offset: int, size: int) -> tuple[str, int | None]:
    """(the part at `offset`, where the next one starts or None)."""
    check_offset(offset, len(text))
    end = part_end(text, offset, size)
    return text[offset:end], end if end < len(text) else None


def outline_page(outline: list[dict], offset: int, size: int) -> tuple[list[dict], int | None]:
    """The best-scoring sections first across pages; each page is listed in page order."""
    check_offset(offset, len(outline))
    ranked = sorted(range(len(outline)), key=lambda i: (-outline[i]["score"], i))
    chosen = sorted(ranked[offset : offset + size])
    end = offset + size
    return [outline[i] for i in chosen], end if end < len(outline) else None


def label(text: str) -> str:
    """A title or heading, kept short. The full heading is in its section's text."""
    return text if len(text) <= LABEL_CHARS else text[: LABEL_CHARS - 1] + "…"
