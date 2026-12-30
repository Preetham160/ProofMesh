"""Traces each address an agent cites to what the tools actually returned in that run.

A citation is verified only if a successful `open` returned text from that address. Finding
it in search results or listing its sections is not reading it. This says the page was
read; it does not say the page supports the claim, which nothing here checks.
"""

import json
import re

# With a scheme, or a host and a path: `shop.example/kettle`. A bare host names a site, not
# a page, so it is not counted as a citation.
ADDRESS = re.compile(
    r"https?://[^\s<>\"'`\[\]{}|\\^]+"
    r"|(?<![\w/.@-])(?:[a-z0-9-]+\.)+[a-z]{2,}/[^\s<>\"'`\[\]{}|\\^]*"
)
TRAILING = ".,;:!?*_"
# Weakest to strongest: how much of the page the agent was handed.
LEVELS = ("not_returned", "search_result_only", "outline_only", "opened")


def cited_addresses(answer: str) -> list[str]:
    found = []
    for address in ADDRESS.findall(answer):
        while address and (
            address[-1] in TRAILING
            or (address[-1] == ")" and address.count(")") > address.count("("))
        ):
            address = address[:-1]
        if address and address not in found:
            found.append(address)
    return found


def key(address: str) -> str:
    """The same page written with or without a scheme, fragment or closing slash."""
    return address.split("://", 1)[-1].split("#", 1)[0].rstrip("/")


def read_output(text: str) -> dict:
    """A tool's reply, or {} if it was not the JSON ProofMesh sends (say, cut off)."""
    try:
        data = json.loads(text)
    except (ValueError, RecursionError):
        return {}
    return data if isinstance(data, dict) else {}


def evidence(results: list[dict]) -> dict[str, dict]:
    """What each address was returned as. `results` are {tool, is_error, output}."""
    pages: dict[str, dict] = {}

    def saw(url, level: str) -> dict | None:
        if not isinstance(url, str) or not url:
            return None
        page = pages.setdefault(key(url), {"level": "not_returned", "sections": []})
        if LEVELS.index(level) > LEVELS.index(page["level"]):
            page["level"] = level
        return page

    for result in results:
        output = result["output"]
        if result["is_error"]:
            continue
        if result["tool"] == "find":
            for item in output.get("results") or []:
                saw(item.get("url"), "search_result_only")
        elif result["tool"] == "inspect" and output.get("status") == "ok":
            saw(output.get("url"), "outline_only")
        elif result["tool"] == "open" and output.get("content"):
            if page := saw(output.get("url"), "opened"):
                provenance = output.get("provenance") or {}
                page["sections"].append(
                    {
                        "slice_id": output.get("slice_id"),
                        "offset": output.get("offset", 0),
                        "chars": output.get("chars"),
                        "content_hash": provenance.get("content_hash"),
                    }
                )
    return pages


def check(answer: str, results: list[dict]) -> dict:
    pages = evidence(results)
    nothing = {"level": "not_returned", "sections": []}
    cited = [{"url": url} | pages.get(key(url), nothing) for url in cited_addresses(answer)]
    if not cited:
        status = "no_citation"
    elif all(item["level"] == "opened" for item in cited):
        status = "verified"
    else:
        status = "unverified"
    return {"status": status, "cited": cited, "claims_checked": False}
