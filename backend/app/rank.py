"""Ordering for live results: relevance first, then freshness. A rule of thumb, shown as one."""

import re
from datetime import date

RELEVANCE_WEIGHT = 0.7
FRESHNESS_WEIGHT = 0.3
SUSPECT_PENALTY = 0.25
FRESH_DAYS = 30
STALE_DAYS = 3 * 365
UNDATED = 0.5  # neither rewarded nor punished

URL_DATE = re.compile(r"/(20\d\d)[/-](0[1-9]|1[0-2])(?:[/-](0[1-9]|[12]\d|3[01]))?(?=[/-]|$)")


def parse_day(value: str | None) -> date | None:
    try:
        return date.fromisoformat((value or "")[:10])
    except ValueError:
        return None


def url_date(url: str) -> date | None:
    if match := URL_DATE.search(url):
        try:
            return date(int(match[1]), int(match[2]), int(match[3] or 1))
        except ValueError:
            return None
    return None


def freshness(published: date | None, today: date) -> float:
    if published is None:
        return UNDATED
    age = (today - published).days
    if age <= FRESH_DAYS:
        return 1.0
    return max(0.0, 1 - (age - FRESH_DAYS) / (STALE_DAYS - FRESH_DAYS))


def relevance(position: int, count: int, terms: list[str], text: str) -> float:
    """Where the provider put it, and how many of the query's words it shows."""
    by_position = 1 - position / max(count, 1)
    lowered = text.lower()
    overlap = sum(term in lowered for term in terms) / len(terms) if terms else 0.0
    return 0.6 * by_position + 0.4 * overlap


def score(relevant: float, fresh: float, suspect: bool) -> float:
    total = RELEVANCE_WEIGHT * relevant + FRESHNESS_WEIGHT * fresh
    return round(total - (SUSPECT_PENALTY if suspect else 0.0), 3)
