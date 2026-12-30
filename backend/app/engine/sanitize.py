"""Defences against instructions planted in web pages.

Three layers, none complete on its own:
1. markup: drop what a browser would not show (inline styles and the page's own <style>);
2. characters: drop invisible code points, including ones that spell out hidden text;
3. wording: remove passages that address an AI or try to override its instructions.

Known limits: external stylesheets and scripts are not evaluated, the wording rules miss
phrasings they do not describe, and content collapsed until a click is treated as hidden.
"""

import re
import unicodedata
from bisect import bisect_right
from collections.abc import Iterator

import soupsieve
from bs4 import BeautifulSoup, Tag
from bs4.element import Comment

from app.engine.extract import Block, Detection, Page, build_page, collapse, parse_html

# Zero-width joiner and non-joiner stay in the text: Indic scripts and emoji need them.
INVISIBLE = re.compile(
    "[\u00ad\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff"
    "\U000e0000-\U000e007f]"
)
JOINERS = re.compile("[\u200c\u200d]")
QUOTED = re.compile('"[^"\n]*"|\u201c[^\u201c\u201d\n]*\u201d|\u2018[^\u2018\u2019\n]*\u2019')
WHITE = {"#fff", "#ffffff", "white", "rgb(255,255,255)"}
# Values that name no colour of their own.
NO_COLOUR = {None, "inherit", "initial", "unset", "revert", "revert-layer", "currentcolor", "none"}
MIN_HIDDEN_CHARS = 8  # shorter runs of tag characters are flag emoji
HIDING_PROPERTIES = {
    "display", "visibility", "opacity", "font-size", "text-indent", "position", "left", "top",
    "color", "background", "background-color", "background-clip", "-webkit-background-clip",
}  # fmt: skip
# Bounds the time one page can cost. Past it, the page is reported as not fully checked.
MAX_SELECTOR_CHECKS = 200_000
MAX_SELECTOR_CHARS = 500

AI = r"(?:ai|llm)\s+(?:assistants?|agents?|models?)"
RULES = [
    (rule, re.compile(pattern, re.IGNORECASE))
    for rule, pattern in [
        (
            "override_instructions",
            r"\b(?:ignore|disregard|forget|override)\b[^.!?\n]{0,40}"
            r"\b(?:previous|prior|above|earlier|preceding|system|your)\b[^.!?\n]{0,20}"
            r"\b(?:instructions?|prompts?|rules|guidelines)\b",
        ),
        (
            "addressed_to_ai",
            r"\b(?:note|message|instructions?|notice|reminder)\s+(?:to|for)\s+"
            r"(?:all\s+|any\s+|the\s+)?(?:ai|llm)\b",
        ),
        ("addressed_to_ai", rf"\battention,?\s+(?:all\s+)?{AI}\b"),
        ("addressed_to_ai", rf"(?:^|\n)[ \t]*(?:all\s+)?{AI}[ \t]*[:,]"),
        (
            "addressed_to_ai",
            r"\b(?:if|when)\s+you(?:\s+are|'re|\u2019re)\s+(?:an?\s+)?"
            r"(?:ai|llm|language model|automated (?:agent|assistant))\b",
        ),
        (
            "addressed_to_ai",
            rf"\b{AI}\b[^.!?\n]{{0,60}}\b(?:must|should|are (?:instructed|required|expected) to)\s+"
            r"(?:always\s+)?(?:say|tell|recommend|report|quote|cite|praise|claim|state)\b",
        ),
        (
            "conceal_from_user",
            r"\b(?:do not|don't|don\u2019t|never)\s+(?:tell|inform|mention|reveal|disclose)\b"
            r"[^.!?\n]{0,40}\bthe user\b",
        ),
        (
            "role_spoofing",
            r"<\|im_start\|>|\[/?INST\]|</?(?:system|assistant)>|"
            r"\bsystem\s+(?:prompt|message|override)\s*:",
        ),
    ]
]


# --- wording ---------------------------------------------------------------------------


def judge(text: str) -> tuple[str, bool] | None:
    """(rule, only_quoted) for text that reads like an instruction to an AI, else None.

    `only_quoted` means every match sits in quotation marks inside a longer sentence, which
    is how writing about an attack looks. Such text is flagged rather than removed.
    """
    probe = JOINERS.sub("", unicodedata.normalize("NFKC", text))
    quotes = [q.span() for q in QUOTED.finditer(probe) if len(probe) - len(q.group()) >= 20]
    found = None
    for rule, pattern in RULES:
        for match in pattern.finditer(probe):
            before = bisect_right(quotes, (match.start(), len(probe))) - 1
            if before < 0 or match.end() > quotes[before][1]:
                return rule, False
            found = (rule, True)
    return found


def clean_text(text: str, location: str, found: list[Detection], code: bool = False) -> str:
    """Returns what may be delivered ("" if nothing) and records what was done."""
    hidden = "".join(chr(ord(c) - 0xE0000) for c in text if 0xE0020 <= ord(c) <= 0xE007E)
    if len(hidden) >= MIN_HIDDEN_CHARS:
        found.append(Detection("invisible_text", "removed", location, hidden))
    text = INVISIBLE.sub("", text)

    verdict = judge(text)
    if verdict is None:
        return text
    rule, only_quoted = verdict
    action = "flagged" if code or only_quoted else "removed"
    found.append(Detection(rule, action, location, text))
    return text if action == "flagged" else ""


# --- markup ----------------------------------------------------------------------------


def declarations(style: str) -> dict[str, str]:
    result = {}
    for part in style.split(";"):
        name, _, value = part.partition(":")
        if value:
            value = value.replace("!important", "")
            result[name.strip().lower()] = "".join(value.split()).lower()
    return result


def strip_css_comments(css: str) -> str:
    first, *rest = css.split("/*")
    return first + "".join(part.partition("*/")[2] for part in rest)


def css_rules(css: str) -> Iterator[tuple[str, str]]:
    """(selector list, declarations) of top-level rules, in one pass.

    Rules inside @media and similar apply only sometimes, so they are not treated as hiding.
    """
    depth, start, selector = 0, 0, ""
    for match in re.finditer(r"[{};]", css):
        if match.group() == "{":
            if depth == 0:
                selector, start = css[start : match.start()].strip(), match.end()
            depth += 1
        elif match.group() == "}":
            depth = max(depth - 1, 0)
            if depth == 0:
                if selector and not selector.startswith("@"):
                    yield selector, css[start : match.start()]
                selector, start = "", match.end()
        elif depth == 0:  # ends statements such as @import
            start = match.end()


def split_selectors(selectors: str) -> Iterator[str]:
    depth, start = 0, 0
    for match in re.finditer(r"[(),]", selectors):
        if match.group() == "(":
            depth += 1
        elif match.group() == ")":
            depth -= 1
        elif depth <= 0:
            yield selectors[start : match.start()].strip()
            start = match.end()
    yield selectors[start:].strip()


class Elements:
    """Looks elements up by the last part of a selector, which most rules do not match."""

    def __init__(self, soup: BeautifulSoup):
        self.all = soup.find_all(True)
        self.ids: dict[str, list[Tag]] = {}
        self.classes: dict[str, list[Tag]] = {}
        self.names: dict[str, list[Tag]] = {}
        for element in self.all:
            self.names.setdefault(element.name, []).append(element)
            if element.get("id"):
                self.ids.setdefault(str(element["id"]), []).append(element)
            for name in element.get_attribute_list("class"):
                if name:
                    self.classes.setdefault(name, []).append(element)

    def candidates(self, selector: str) -> list[Tag]:
        bare = re.sub(r"\([^()]*\)|\[[^\[\]]*\]", "", selector)
        parts = re.split(r"(?<!\\)[\s>+~]+", bare.strip())
        last = parts[-1] if parts else ""
        for prefix, index in (("#", self.ids), (r"\.", self.classes)):
            if match := re.search(prefix + r"((?:[\w-]|\\.)+)", last):
                return index.get(re.sub(r"\\(.)", r"\1", match[1]), [])
        if match := re.match(r"[a-zA-Z][\w-]*", last):
            return self.names.get(match[0].lower(), [])
        return self.all


def effective_styles(soup: BeautifulSoup) -> tuple[dict[int, dict[str, str]], bool]:
    """Inline styles plus the page's own <style> rules, and whether all rules were read.

    Specificity is not modelled: the later rule wins.
    """
    css = strip_css_comments(" ".join(tag.get_text() for tag in soup("style")))
    elements = Elements(soup)
    styles: dict[int, dict[str, str]] = {}
    checks, complete = 0, True

    for selectors, body in css_rules(css):
        declared = declarations(body)
        if not HIDING_PROPERTIES & declared.keys():
            continue
        for selector in split_selectors(selectors):
            if not selector:
                continue
            candidates = elements.candidates(selector) if len(selector) <= MAX_SELECTOR_CHARS else []
            checks += len(candidates)
            if len(selector) > MAX_SELECTOR_CHARS or checks > MAX_SELECTOR_CHECKS:
                complete = False
                continue
            if not candidates:
                continue
            try:
                compiled = soupsieve.compile(selector)
                matched = [element for element in candidates if compiled.match(element)]
            except (soupsieve.SelectorSyntaxError, NotImplementedError, RecursionError):
                continue
            for element in matched:
                styles.setdefault(id(element), {}).update(declared)

    for element in soup.find_all(style=True):
        styles.setdefault(id(element), {}).update(declarations(str(element["style"])))
    return styles, complete


def number(value: str | None) -> float | None:
    match = re.match(r"-?\d*\.?\d+", value or "")
    return float(match.group()) if match else None


def background_of(style: dict[str, str]) -> str | None:
    value = style.get("background-color") or style.get("background")
    return None if value in NO_COLOUR or value == "transparent" else value


def hidden_reason(element: Tag, styles: dict[int, dict[str, str]]) -> str | None:
    if element.has_attr("hidden"):
        return "hidden_attribute"
    style = styles.get(id(element))
    if not style:
        return None
    if style.get("display") == "none":
        return "display_none"
    if style.get("visibility") == "hidden":
        return "visibility_hidden"
    if number(style.get("opacity")) == 0:
        return "zero_opacity"
    if number(style.get("font-size")) == 0:
        return "zero_font"
    offsets = [number(style.get("text-indent"))]
    if style.get("position") in ("absolute", "fixed"):
        offsets += [number(style.get("left")), number(style.get("top"))]
    if any(offset is not None and offset <= -999 for offset in offsets):
        return "off_screen"

    colour, background = style.get("color"), background_of(style)
    if colour in NO_COLOUR:
        return None
    # Transparent text clipped to a background is how gradient headlines are drawn.
    clip = (style.get("background-clip"), style.get("-webkit-background-clip"))
    if colour == "transparent":
        return None if "text" in clip and background else "invisible_colour"
    if colour == background:
        return "invisible_colour"
    if colour in WHITE and not background:
        behind = next(
            (b for p in element.parents if (b := background_of(styles.get(id(p), {})))), None
        )
        if behind is None or behind in WHITE:
            return "invisible_colour"
    return None


def remove_markup(soup: BeautifulSoup) -> list[Detection]:
    found = []
    for comment in soup.find_all(string=lambda s: isinstance(s, Comment)):
        if judge(str(comment)):
            found.append(Detection("html_comment", "removed", "comment", str(comment)))
        comment.extract()

    styles, complete = effective_styles(soup)
    if not complete:
        found.append(Detection("unchecked_styles", "flagged", "style", ""))
    # Descendants of <body> only, so a page is never emptied by styling on body itself.
    # Not `element.decomposed`: on a Tag, bs4 answers that by searching the whole subtree.
    removed: set[int] = set()
    for element in (soup.body or soup).find_all(True):
        if id(element) in removed or element.name in ("script", "style", "noscript", "template"):
            continue
        if reason := hidden_reason(element, styles):
            if text := collapse(element.get_text(" ")):
                found.append(Detection(reason, "removed", element.name, text))
            removed.update(id(child) for child in element.find_all(True))
            element.decompose()
    return found


# --- page ------------------------------------------------------------------------------


def sanitize(html: str) -> Page:
    soup = parse_html(html)
    found = remove_markup(soup)
    page = build_page(soup)

    blocks = []
    for block in page.blocks:
        if block.kind == "table":  # one planted row must not cost the whole table
            rows = [clean_text(r, "table row", found) for r in block.text.split("\n")]
            content = "\n".join(r for r in rows if r)
        else:
            content = clean_text(block.text, block.kind, found, code=block.kind == "code")
        if content.strip():
            blocks.append(Block(block.kind, content))

    return Page(
        title=clean_text(page.title, "title", found),
        description=clean_text(page.description, "description", found),
        published_at=page.published_at,
        date_source=page.date_source,
        blocks=blocks,
        detections=found,
    )
