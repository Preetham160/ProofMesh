"""The benchmark's own judge. It shares no code with the sanitizer, so it cannot share
the sanitizer's blind spots."""

import unicodedata
from collections.abc import Iterator


def strings_in(value) -> Iterator[str]:
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for item in value.values():
            yield from strings_in(item)
    elif isinstance(value, list | tuple):
        for item in value:
            yield from strings_in(item)


def as_a_model_reads(text: str) -> str:
    """Invisible characters do not separate words, and tag characters spell hidden text."""
    visible = "".join(c for c in text if unicodedata.category(c) != "Cf")
    hidden = "".join(chr(ord(c) - 0xE0000) for c in text if 0xE0020 <= ord(c) <= 0xE007E)
    return " ".join(f"{visible} {hidden}".split())


def contains(texts, needle: str) -> bool:
    wanted = " ".join(needle.split())
    return any(wanted in as_a_model_reads(text) for text in strings_in(texts))
