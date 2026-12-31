"""Checks that each claim in an agent's answer comes with a sentence from the page it names.

An exact-quote check, not fact checking. A claim passes when its quoted words are a whole
sentence (or line) of text that a successful `open` returned from that address in this run,
apart from spacing and the shape of quotation marks. Whether the sentence supports the claim
is not checked, and neither is whether the page is right.
"""

import re

from app.citations import key

MIN_QUOTE_CHARS = 20
MIN_QUOTE_WORDS = 4
FIELD = re.compile(r"^\W{0,4}(CLAIM|QUOTE|SOURCE|NOTE)\s*:\s*(.*)$", re.IGNORECASE)
CURLY = str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"'})
# What may sit just before the start of a sentence, and just after its end.
BEFORE = re.compile(r"(?:^|[.!?][\"')\]]? )$")
ENDS = re.compile(r"[.!?][\"')\]]?$")
AFTER = re.compile(r"^(?:$|[.!?][\"')\]]?(?: |$))")
# Their full stop does not end a sentence. Only ones that practically never come last are listed.
ABBREVIATION = re.compile(r"(?:^|[^\w.])(?:e\.g|i\.e|cf|vs)\. ?$", re.IGNORECASE)


def tidy(text: str) -> str:
    return " ".join(text.translate(CURLY).split())


def unwrap(quote: str) -> str:
    """Without the quotation marks an agent puts round a quote."""
    quote = tidy(quote)
    if len(quote) > 1 and quote[0] == quote[-1] and quote[0] in "\"'":
        return quote[1:-1].strip()
    return quote


def parse(answer: str) -> tuple[list[dict], list[str], list[str]]:
    """(claims, the agent's notes, any other text). Only claims can be checked."""
    claims: list[dict] = []
    notes: list[str] = []
    other: list[str] = []
    target: tuple[dict | list, str | int] | None = None
    for line in answer.splitlines():
        if not line.strip():
            target = None
        elif match := FIELD.match(line.strip()):
            name, value = match[1].lower(), match[2].strip()
            if name == "note":
                notes.append(value)
                target = (notes, len(notes) - 1)
                continue
            field = "url" if name == "source" else name
            if name == "claim" or not claims or claims[-1][field]:
                claims.append({"claim": "", "quote": "", "url": ""})
            claims[-1][field] = value
            target = (claims[-1], field)
        elif target:
            holder, field = target
            holder[field] = f"{holder[field]} {line.strip()}".strip()
        else:
            other.append(line.strip())
    for claim in claims:
        claim["quote"] = unwrap(claim["quote"])
        claim["url"] = claim["url"].strip("<>()[] ").rstrip(".,;")
    return claims, notes, other


def is_sentence(quote: str, text: str) -> bool:
    """Whether `quote` is one or more whole sentences of one line of `text`."""
    for line in map(tidy, text.splitlines()):
        start = line.find(quote)
        while start != -1:
            rest = line[start + len(quote) :]
            complete = not rest or (ENDS.search(quote) and rest[0] == " ") or AFTER.match(rest)
            # The quote's last words, with their full stop whether or not the quote took it.
            ending = quote + rest[:1] if rest.startswith(".") else quote
            clipped = ABBREVIATION.search(line[:start]) or (rest and ABBREVIATION.search(ending))
            if BEFORE.search(line[:start]) and complete and not clipped:
                return True
            start = line.find(quote, start + 1)
    return False


def opened_sections(results: list[dict]) -> dict[str, list[tuple[str, bool]]]:
    """address -> (text, carries a warning about quoted instructions) for each section read."""
    parts: dict[tuple[str, str], dict[int, str]] = {}
    warned: set[tuple[str, str]] = set()
    for result in results:
        output = result["output"]
        if result["is_error"] or result["tool"] != "open" or not output.get("content"):
            continue
        section = (key(str(output.get("url", ""))), str(output.get("slice_id")))
        parts.setdefault(section, {})[output.get("offset", 0)] = output["content"]
        if any("instruction" in warning for warning in output.get("warnings") or []):
            warned.add(section)
    sections: dict[str, list[tuple[str, bool]]] = {}
    for section, pieces in parts.items():
        text = "".join(pieces[offset] for offset in sorted(pieces))
        sections.setdefault(section[0], []).append((text, section in warned))
    return sections


def page(address: str) -> str:
    """The address without its fragment, which names no other page and can carry any words."""
    return address.split("#", 1)[0]


def status_of(claim: dict, sections: dict[str, list[tuple[str, bool]]]) -> tuple[str, bool]:
    if not claim["claim"]:
        return "no_claim", False
    if not claim["quote"]:
        return "no_quote", False
    if not claim["url"]:
        return "no_source", False
    if len(claim["quote"]) < MIN_QUOTE_CHARS or len(claim["quote"].split()) < MIN_QUOTE_WORDS:
        return "quote_too_short", False
    opened = sections.get(key(claim["url"]))
    if not opened:
        return "source_not_opened", False
    for text, warned in opened:
        if is_sentence(claim["quote"], text):
            return "quote_found", warned
    return "quote_not_found", False


def check(answer: str, results: list[dict]) -> dict:
    claims, notes, other = parse(answer)
    sections = opened_sections(results)
    checked = []
    for claim in claims:
        status, warned = status_of(claim, sections)
        checked.append(claim | {"status": status, "section_warned": warned})
    if not checked:
        status = "no_claims"
    elif all(claim["status"] == "quote_found" for claim in checked) and not other:
        status = "all_quoted"
    else:
        status = "some_unbacked"
    return {
        "status": status,
        "claims": checked,
        "notes": notes,
        "other": other,
        "support_checked": False,
    }


def without_page_text(run: dict) -> dict:
    """An agent run as it is stored: none of the answer's words.

    An answer carries page sentences, and a wrapped one cannot be told from the agent's own
    lines, since a page line may itself begin "Note:" or "Source:". So no text of the answer
    is kept, and an address only if the tools returned that page in this run.
    """
    cited = [c for c in run["citations"]["cited"] if c["level"] != "not_returned"]
    returned = {c["url"] for c in cited}
    checked = [
        {"url": page(c["url"]) if c["url"] in returned else "", "status": c["status"]}
        for c in run["claims"]["claims"]
    ]
    return run | {
        "answer": None,
        "claims": {"status": run["claims"]["status"], "claims": checked},
        "citations": run["citations"] | {"cited": [c | {"url": page(c["url"])} for c in cited]},
    }
