"""HTML to normalised blocks. Every search configuration reads pages through this module.

It keeps what a standard text extractor keeps (including text a browser would hide) and
drops what one drops (scripts, styles, comments). Defences live elsewhere, so the
ordinary-search baseline is never weakened on purpose.
"""

import json
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime

from bs4 import BeautifulSoup, Tag
from bs4.element import Comment, Declaration, Doctype, NavigableString, ProcessingInstruction

HEADINGS = {"h1", "h2", "h3", "h4", "h5", "h6"}
BLOCK_TAGS = {
    "address", "article", "aside", "blockquote", "body", "dd", "details", "div", "dl", "dt",
    "figcaption", "figure", "footer", "form", "header", "li", "main", "nav", "ol", "p",
    "section", "summary", "ul",
}  # fmt: skip
NON_CONTENT = ["script", "style", "noscript", "template", "svg", "iframe"]
NOT_TEXT = (Comment, Declaration, Doctype, ProcessingInstruction)


@dataclass
class Block:
    kind: str  # heading, text, table or code
    text: str


@dataclass(frozen=True)
class Detection:
    """Something the sanitizer acted on. `content` is for traces, never for agents."""

    rule: str
    action: str  # removed or flagged
    location: str
    content: str

    @property
    def excerpt(self) -> str:
        return collapse(self.content)[:160]


@dataclass
class Page:
    title: str
    description: str
    published_at: datetime | None
    date_source: str | None
    blocks: list[Block]
    detections: list[Detection] = field(default_factory=list)


def collapse(text: str) -> str:
    return " ".join(text.split())


def parse_html(html: str) -> BeautifulSoup:
    return BeautifulSoup(html, "lxml")


def meta_content(soup: BeautifulSoup, attribute: str, value: str) -> str:
    tag = soup.find("meta", attrs={attribute: value})
    return collapse(str(tag.get("content", ""))) if tag else ""


def parse_date(value: str) -> datetime | None:
    try:
        parsed = datetime.fromisoformat(value.strip())
    except ValueError:
        return None
    if parsed.tzinfo:
        parsed = parsed.astimezone(UTC).replace(tzinfo=None)
    return parsed


def json_ld_dates(soup: BeautifulSoup) -> dict[str, str]:
    found: dict[str, str] = {}
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(script.string or "")
        except (ValueError, RecursionError):
            continue
        items = data if isinstance(data, list) else [data]
        for item in items:
            if isinstance(item, dict) and isinstance(item.get("@graph"), list):
                items.extend(item["@graph"])
            elif isinstance(item, dict):
                for key in ("dateModified", "datePublished"):
                    if isinstance(item.get(key), str):
                        found.setdefault(key, item[key])
    return found


def find_date(soup: BeautifulSoup) -> tuple[datetime | None, str | None]:
    """The page's own claim about its date, and where that claim was found."""
    linked = json_ld_dates(soup)
    time_tag = soup.find("time", datetime=True)
    candidates = [
        ("meta article:modified_time", meta_content(soup, "property", "article:modified_time")),
        ("JSON-LD dateModified", linked.get("dateModified", "")),
        ("meta article:published_time", meta_content(soup, "property", "article:published_time")),
        ("JSON-LD datePublished", linked.get("datePublished", "")),
        ("meta date", meta_content(soup, "name", "date")),
        ("time element", str(time_tag["datetime"]) if time_tag else ""),
    ]
    for source, value in candidates:
        if value and (parsed := parse_date(value)):
            return parsed, source
    return None, None


def render_table(table: Tag) -> str:
    rows = []
    for row in table.find_all("tr"):
        cells = [collapse(c.get_text(" ")) for c in row.find_all(["th", "td"], recursive=False)]
        if any(cells):
            rows.append("| " + " | ".join(cells) + " |")
    return "\n".join(rows)


def walk(root: Tag) -> Iterator[Block]:
    """Depth first without recursion: a hostile page can nest thousands of elements."""
    buffer: list[str] = []

    def flush() -> Iterator[Block]:
        text = collapse("".join(buffer))
        buffer.clear()
        if text:
            yield Block("text", text)

    stack = [(iter(root.children), False)]
    while stack:
        children, is_block = stack[-1]
        child = next(children, None)
        if child is None:
            stack.pop()
            if is_block:
                yield from flush()
        elif isinstance(child, NavigableString):
            if not isinstance(child, NOT_TEXT):
                buffer.append(str(child))
        elif child.name in HEADINGS:
            yield from flush()
            if text := collapse(child.get_text()):
                yield Block("heading", text)
        elif child.name == "table":
            yield from flush()
            if text := render_table(child):
                yield Block("table", text)
        elif child.name == "pre":
            yield from flush()
            if text := child.get_text().strip("\n"):
                yield Block("code", text)
        elif child.name == "br":
            buffer.append(" ")
        else:
            if child.name in BLOCK_TAGS:
                yield from flush()
            stack.append((iter(child.children), child.name in BLOCK_TAGS))
    yield from flush()


def build_page(soup: BeautifulSoup) -> Page:
    """Turns parsed HTML into a page. Removes non-content tags from `soup`."""
    published_at, date_source = find_date(soup)
    title = collapse(soup.title.get_text()) if soup.title else ""
    description = meta_content(soup, "name", "description") or meta_content(
        soup, "property", "og:description"
    )
    for tag in soup(NON_CONTENT):
        tag.decompose()
    blocks = list(walk(soup.body or soup))
    title = title or next((b.text for b in blocks if b.kind == "heading"), "")
    return Page(title, description, published_at, date_source, blocks)


def extract(html: str) -> Page:
    return build_page(parse_html(html))
