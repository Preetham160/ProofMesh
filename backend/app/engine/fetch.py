"""Fetches a caller-supplied URL without letting it reach this machine or its network."""

import ipaddress
import socket
import time
from collections.abc import Callable
from urllib.parse import urljoin, urlsplit

import httpx

MAX_BYTES = 2_000_000
MAX_REDIRECTS = 3
TIMEOUT_SECONDS = 6.0  # for each network operation
TOTAL_SECONDS = 15.0  # for the whole fetch, retries and redirects included
MAX_ATTEMPTS = 3
RETRY_STATUSES = (429, 500, 502, 503, 504)
CONTENT_TYPES = ("text/html", "application/xhtml+xml", "text/plain")
NAT64 = ipaddress.ip_network("64:ff9b::/96")

Resolver = Callable[[str, int], list[str]]


class FetchError(Exception):
    def __init__(self, status: str, message: str, retryable: bool | None = None):
        super().__init__(message)
        self.status = status  # blocked, login_required, not_indexed or error
        self.message = message
        # Whether the same request could succeed later. A refusal will not change.
        self.retryable = status == "error" if retryable is None else retryable


def system_resolver(host: str, port: int) -> list[str]:
    return [info[4][0] for info in socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)]


def is_public(address: str) -> bool:
    ip = ipaddress.ip_address(address)
    ip = getattr(ip, "ipv4_mapped", None) or ip
    return ip.is_global and not ip.is_multicast and not (ip.version == 6 and ip in NAT64)


def checked_target(url: str, resolve: Resolver) -> tuple[str, list[str]]:
    """Returns (host, addresses that may be connected to), or refuses the URL."""
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError as error:
        raise FetchError("blocked", "That is not a valid URL.") from error
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise FetchError("blocked", "Only http and https URLs can be read.")
    if parts.username or parts.password or port not in (None, 80, 443):
        raise FetchError("blocked", "URLs with credentials or unusual ports are not read.")
    try:
        addresses = resolve(parts.hostname, port or (443 if parts.scheme == "https" else 80))
    except (OSError, ValueError) as error:  # ValueError covers names IDNA cannot encode
        raise FetchError("error", "The host name could not be resolved.") from error
    # Every address must be public: a mixed answer is how DNS rebinding starts.
    if not addresses or not all(is_public(a) for a in addresses):
        raise FetchError("blocked", "That address is not on the public web.")
    return parts.hostname, addresses


def retry_delay(response: httpx.Response | None, attempt: int) -> float:
    """What the server asked for, or else exponential backoff."""
    asked = response.headers.get("retry-after", "") if response is not None else ""
    return float(asked) if asked.isdigit() else 0.25 * 2**attempt


def fetch_page(
    url: str,
    resolve: Resolver = system_resolver,
    transport: httpx.BaseTransport | None = None,
    sleep: Callable[[float], None] = time.sleep,
) -> str:
    """Reads one page. Transient failures are retried; refusals are not."""
    deadline = time.monotonic() + TOTAL_SECONDS
    with httpx.Client(transport=transport, trust_env=False, timeout=TIMEOUT_SECONDS) as client:
        for _ in range(MAX_REDIRECTS + 1):
            host, addresses = checked_target(url, resolve)
            for attempt in range(MAX_ATTEMPTS):
                last = attempt == MAX_ATTEMPTS - 1
                try:
                    original = httpx.URL(url)
                    # Connect to an address that was checked, not to a second DNS answer.
                    with client.stream(
                        "GET",
                        original.copy_with(host=addresses[attempt % len(addresses)]),
                        headers={
                            "Host": original.netloc.decode(),
                            "User-Agent": "page-reader/0.1",
                            "Accept": "text/html, text/plain;q=0.9",
                        },
                        extensions={"sni_hostname": host},
                    ) as response:
                        if response.is_redirect:
                            url = urljoin(url, response.headers.get("location", ""))
                            break
                        if response.status_code not in RETRY_STATUSES or last:
                            return read_text(response, deadline)
                        wait = retry_delay(response, attempt)
                except httpx.TransportError as error:
                    if last:
                        raise FetchError("error", "The page could not be fetched.") from error
                    wait = retry_delay(None, attempt)
                except (httpx.HTTPError, httpx.InvalidURL, ValueError) as error:
                    raise FetchError("error", "The page could not be fetched.") from error
                if time.monotonic() + wait > deadline:
                    raise FetchError("error", "The site is busy or slow. Try again later.")
                sleep(wait)
    raise FetchError("error", "Too many redirects.")


def read_text(response: httpx.Response, deadline: float) -> str:
    code = response.status_code
    if code == 401:
        raise FetchError("login_required", "The page needs a login.")
    if code in (403, 429, 451):
        raise FetchError("blocked", f"The site refused the request (HTTP {code}).")
    if code >= 400:
        raise FetchError("error", f"The site answered HTTP {code}.")
    content_type = response.headers.get("content-type", "").split(";")[0].strip().lower()
    if content_type not in CONTENT_TYPES:
        raise FetchError("error", "Only HTML and plain text pages can be read.")

    body = bytearray()
    for chunk in response.iter_bytes():
        body.extend(chunk)
        if len(body) > MAX_BYTES or time.monotonic() > deadline:
            raise FetchError("error", "The page is too large or too slow.")
    try:
        return body.decode(response.charset_encoding or "utf-8", errors="replace")
    except LookupError:
        return body.decode("utf-8", errors="replace")
