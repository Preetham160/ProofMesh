"""The live web: search and page reading across several services, with failover.

Every attempt is traced with the route it took: `produck` (a tool run through Produck MCP)
or `direct` (ProofMesh's own fetcher). Reads retry transient failures once, then move on.
A site's own refusal (login, forbidden, gone) is final: no other service is asked to get
around it.
"""

import re
import time
from collections.abc import Callable
from dataclasses import dataclass
from html import escape

from app.engine.extract import extract
from app.engine.fetch import FetchError, Resolver, checked_target, fetch_page, system_resolver
from app.integrations.produck import CALL_TIMEOUT_SECONDS, Produck, ServiceError
from app.trace import Trace

SEARCH_ORDER = ("tavily", "parallel", "firecrawl")
FETCH_ORDER = ("firecrawl", "direct", "tavily")
MAX_ATTEMPTS = 2
BACKOFF_SECONDS = 0.5
# One operation, every service included. MCP clients commonly give up after 60 s.
BUDGET_SECONDS = 48.0
MIN_CALL_SECONDS = 3.0  # less than this is not worth starting
# Our own fetcher cannot be interrupted: its 15 s limit plus one last 6 s read.
DIRECT_SECONDS = 21.0
MAX_PAGE_CHARS = 2_000_000


@dataclass(frozen=True)
class Hit:
    """One search result, exactly as untrusted as the provider sent it."""

    url: str
    title: str
    snippet: str
    published: str | None
    provider: str
    position: int


@dataclass(frozen=True)
class Fetched:
    html: str
    provider: str
    markup_inspected: bool  # False: the service gave text only, so hidden markup is unseen


class SearchUnavailable(Exception):
    pass


def _hits(provider: str, items, snippet_of: Callable[[dict], object]) -> list[Hit]:
    if not isinstance(items, list):
        raise ServiceError("invalid_response", "The reply holds no list of results.")
    hits = []
    for item in items:
        url = item.get("url") if isinstance(item, dict) else None
        if not isinstance(url, str) or not url.startswith(("http://", "https://")):
            continue
        published = item.get("publish_date")
        hits.append(
            Hit(
                url=url,
                title=str(item.get("title") or ""),
                snippet=str(snippet_of(item) or ""),
                published=published if isinstance(published, str) else None,
                provider=provider,
                position=len(hits),
            )
        )
    if items and not hits:
        raise ServiceError("invalid_response", "No result carries a usable address.")
    return hits


def _excerpts(item: dict) -> str:
    excerpts = item.get("excerpts")
    return "\n".join(str(e) for e in excerpts) if isinstance(excerpts, list) else ""


def _tavily_search(produck: Produck, query: str, limit: int, after: str | None) -> list[Hit]:
    data = produck.run("TAVILY_SEARCH", {"query": query, "max_results": limit})
    return _hits("tavily", data.get("results"), lambda item: item.get("content"))


def _parallel_search(produck: Produck, query: str, limit: int, after: str | None) -> list[Hit]:
    settings: dict = {"max_results": limit}
    if after:
        settings["source_policy"] = {"after_date": after}
    data = produck.run(
        "PARALLEL_SEARCH_WEB",
        {"search_queries": [query], "mode": "fast", "advanced_settings": settings},
    )
    return _hits("parallel", data.get("results"), _excerpts)


def _firecrawl_search(produck: Produck, query: str, limit: int, after: str | None) -> list[Hit]:
    data = produck.run("FIRECRAWL_SEARCH", {"q": query, "limit": limit})
    web = data.get("data", {}).get("web") if isinstance(data.get("data"), dict) else None
    return _hits("firecrawl", web, lambda item: item.get("description"))


SEARCHERS = {
    "tavily": ("TAVILY_SEARCH", _tavily_search),
    "parallel": ("PARALLEL_SEARCH_WEB", _parallel_search),
    "firecrawl": ("FIRECRAWL_SEARCH", _firecrawl_search),
}


def html_from_text(title: str, text: str) -> str:
    """Wraps extracted text so it goes through the same screening and slicing as a page."""
    parts = [f"<html><head><title>{escape(title)}</title></head><body>"]
    for block in re.split(r"\n\s*\n", text):
        first, _, rest = block.strip().partition("\n")
        if heading := re.match(r"(#{1,6})\s+(.+)", first):
            level = len(heading[1])
            parts.append(f"<h{level}>{escape(heading[2])}</h{level}>")
        else:
            rest = block.strip()
        if rest.strip():
            parts.append(f"<p>{escape(rest)}</p>")
    parts.append("</body></html>")
    return "".join(parts)


def refuse_for_status(status: int) -> None:
    """The target site's answer, as reported by a service that read it for us."""
    if status == 401:
        raise FetchError("login_required", "The page needs a login.")
    if status in (403, 451):
        raise FetchError("blocked", f"The site refused the request (HTTP {status}).")
    if status in (404, 410):
        raise FetchError("error", f"The site answered HTTP {status}.", retryable=False)
    if status >= 400:
        raise ServiceError("provider_error", f"The site answered HTTP {status}.")


class Web:
    def __init__(
        self,
        produck: Produck,
        trace: Trace,
        search_order: tuple[str, ...] = SEARCH_ORDER,
        fetch_order: tuple[str, ...] = FETCH_ORDER,
        forced_failures: frozenset[str] = frozenset(),
        direct: Callable[[str], str] = fetch_page,
        resolve: Resolver = system_resolver,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
        deadline: float | None = None,
    ):
        self.produck = produck
        self.trace = trace
        self.search_order = search_order
        self.fetch_order = fetch_order
        self.forced_failures = forced_failures
        self.direct = direct
        self.resolve = resolve
        self.sleep = sleep
        self.clock = clock
        self.deadline = deadline if deadline is not None else clock() + BUDGET_SECONDS
        self.call_timeout = getattr(produck, "timeout", CALL_TIMEOUT_SECONDS)

    def search(self, query: str, limit: int, after: str | None = None) -> list[Hit]:
        answered = False
        for provider in self.search_order:
            service, searcher = SEARCHERS[provider]
            try:
                hits = self._attempt(
                    "search", provider, "produck", service,
                    lambda searcher=searcher: searcher(self.produck, query, limit, after),
                    lambda hits: {"results": len(hits)},
                )  # fmt: skip
            except ServiceError:
                continue
            answered = True
            if hits:
                return hits[:limit]
        if answered:
            return []
        raise SearchUnavailable("Every search provider failed.")

    def fetch(self, url: str) -> Fetched:
        try:
            checked_target(url, self.resolve)  # private addresses are not sent to any service
        except FetchError as error:
            self.trace.step("fetch", "address check", "local", error.status, detail=error.message)
            raise
        reasons = []
        for index, provider in enumerate(self.fetch_order):
            via = "direct" if provider == "direct" else "produck"
            # Time kept back so our own fetcher, if still to come, can always be tried.
            reserve = DIRECT_SECONDS if "direct" in self.fetch_order[index + 1 :] else 0.0
            service, reader = {
                "firecrawl": ("FIRECRAWL_SCRAPE", self._firecrawl),
                "direct": ("own fetcher", self._direct),
                "tavily": ("TAVILY_EXTRACT", self._tavily),
            }[provider]
            try:
                return self._attempt(
                    "fetch", provider, via, service,
                    lambda reader=reader: reader(url),
                    lambda page: {"chars": len(page.html),
                                  "markup_inspected": page.markup_inspected},
                    reserve=reserve,
                )  # fmt: skip
            except ServiceError as error:
                reasons.append(f"{provider}: {error.kind}")
        raise FetchError("error", f"No service could read the page ({', '.join(reasons)}).")

    def _attempt(self, step, provider, via, service, call, describe, reserve=0.0):
        if provider in self.forced_failures:
            self.trace.step(
                step, provider, via, "forced_failure", service=service,
                detail="Simulated by PROOFMESH_FAIL_PROVIDERS. The service was not called.",
            )  # fmt: skip
            raise ServiceError("forced_failure", "Simulated failure.")
        # The own fetcher already retries inside itself.
        attempts = 1 if via == "direct" else MAX_ATTEMPTS
        needed = DIRECT_SECONDS if via == "direct" else MIN_CALL_SECONDS
        for attempt in range(1, attempts + 1):
            remaining = self.deadline - self.clock() - reserve
            if remaining < needed:
                self.trace.step(
                    step, provider, via, "budget_exhausted", service=service,
                    attempt=attempt, detail="Out of time. The service was not called.",
                )  # fmt: skip
                raise ServiceError("budget_exhausted", "Out of time.")
            if via == "produck":
                self.produck.timeout = min(self.call_timeout, remaining)
            started = time.monotonic()
            try:
                value = call()
            except FetchError as error:  # the site's own refusal: final
                self.trace.step(
                    step, provider, via, error.status, service=service,
                    started=started, attempt=attempt, detail=error.message,
                )  # fmt: skip
                raise
            except ServiceError as error:
                self.trace.step(
                    step, provider, via, error.kind, service=service,
                    started=started, attempt=attempt, detail=error.message,
                )  # fmt: skip
                # A service that just timed out is not waited for twice: move on.
                if not error.transient or error.kind == "timeout" or attempt == attempts:
                    raise
                self.sleep(BACKOFF_SECONDS * attempt)
            else:
                self.trace.step(
                    step, provider, via, "ok", service=service,
                    started=started, attempt=attempt, **describe(value),
                )  # fmt: skip
                return value

    def _page(self, html, provider: str) -> Fetched:
        if not isinstance(html, str) or not html.strip():
            raise ServiceError("invalid_response", "The service returned no page content.")
        if len(html) > MAX_PAGE_CHARS:
            raise ServiceError("too_large", "The page is too large.")
        if not extract(html).blocks and "<script" in html.lower():
            raise ServiceError("needs_browser", "The page shows nothing without its scripts.")
        return Fetched(html, provider, markup_inspected=True)

    def _firecrawl(self, url: str) -> Fetched:
        data = self.produck.run(
            "FIRECRAWL_SCRAPE",
            {"url": url, "formats": ["rawHtml"], "onlyMainContent": False},
        )
        page = data.get("data")
        if not isinstance(page, dict) or not isinstance(page.get("metadata"), dict):
            raise ServiceError("invalid_response", "The reply holds no page.")
        status = page["metadata"].get("statusCode")
        if isinstance(status, int):
            refuse_for_status(status)
        return self._page(page.get("rawHtml"), "firecrawl")

    def _direct(self, url: str) -> Fetched:
        try:
            html = self.direct(url)
        except FetchError as error:
            if error.status in ("login_required", "blocked"):
                raise
            raise ServiceError("page_error", error.message) from error
        return self._page(html, "direct")

    def _tavily(self, url: str) -> Fetched:
        data = self.produck.run("TAVILY_EXTRACT", {"urls": [url]})
        results = data.get("results")
        first = results[0] if isinstance(results, list) and results else None
        if not isinstance(first, dict) or not isinstance(first.get("raw_content"), str):
            raise ServiceError("provider_error", "The service could not extract the page.")
        if not first["raw_content"].strip():
            raise ServiceError("invalid_response", "The service returned no page content.")
        html = html_from_text(str(first.get("title") or ""), first["raw_content"])
        return Fetched(html, "tavily", markup_inspected=False)
