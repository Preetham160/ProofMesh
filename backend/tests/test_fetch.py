import httpx
import pytest

from app.engine.fetch import MAX_BYTES, FetchError, fetch_page


def resolver(table):
    return lambda host, port: table[host]


PUBLIC = resolver({"site.example": ["93.184.216.34"], "inside.example": ["10.0.0.5"]})


def serve(handler):
    return httpx.MockTransport(handler)


def html(body, **kwargs):
    return httpx.Response(200, headers={"content-type": "text/html"}, content=body, **kwargs)


@pytest.mark.parametrize(
    "url",
    [
        "file:///etc/passwd",
        "ftp://site.example/",
        "http://user:pass@site.example/",
        "http://site.example:8100/health",
        "http://inside.example/",
        "http://[::1]/",
    ],
)
def test_refuses_urls_that_could_reach_private_things(url):
    table = {"site.example": ["93.184.216.34"], "inside.example": ["10.0.0.5"], "::1": ["::1"]}

    with pytest.raises(FetchError) as caught:
        fetch_page(url, resolve=resolver(table), transport=serve(lambda r: html(b"secret")))

    assert caught.value.status == "blocked"


@pytest.mark.parametrize(
    "address",
    ["127.0.0.1", "169.254.169.254", "192.168.1.1", "0.0.0.0", "::ffff:127.0.0.1", "fd00::1"],
)
def test_refuses_any_non_public_address(address):
    table = {"site.example": ["93.184.216.34", address]}  # one bad answer is enough

    with pytest.raises(FetchError):
        fetch_page("https://site.example/", resolve=resolver(table))


def test_connects_to_the_checked_address_and_keeps_the_host_name():
    seen = {}

    def handler(request):
        seen.update(host=request.url.host, header=request.headers["host"])
        seen["sni"] = request.extensions.get("sni_hostname")
        return html(b"<p>ok</p>")

    assert fetch_page("https://site.example/a", resolve=PUBLIC, transport=serve(handler)) == "<p>ok</p>"
    assert seen == {"host": "93.184.216.34", "header": "site.example", "sni": "site.example"}


def test_a_redirect_is_checked_again():
    def handler(request):
        return httpx.Response(302, headers={"location": "http://inside.example/admin"})

    with pytest.raises(FetchError) as caught:
        fetch_page("https://site.example/", resolve=PUBLIC, transport=serve(handler))

    assert caught.value.status == "blocked"


@pytest.mark.parametrize(
    "response, status",
    [
        (httpx.Response(401), "login_required"),
        (httpx.Response(403), "blocked"),
        (httpx.Response(500), "error"),
        (httpx.Response(200, headers={"content-type": "application/zip"}), "error"),
        (html(b"x" * (MAX_BYTES + 1)), "error"),
    ],
)
def test_reports_why_a_page_could_not_be_read(response, status):
    with pytest.raises(FetchError) as caught:
        fetch_page(
            "https://site.example/",
            resolve=PUBLIC,
            transport=serve(lambda r: response),
            sleep=lambda seconds: None,
        )

    assert caught.value.status == status


def replies(*outcomes):
    """A transport that answers each request with the next outcome, and counts requests."""
    seen = []

    def handler(request):
        seen.append(request.url.host)
        outcome = outcomes[min(len(seen), len(outcomes)) - 1]
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    return serve(handler), seen


@pytest.mark.parametrize("first", [httpx.Response(503), httpx.ConnectTimeout("slow")])
def test_a_transient_failure_is_retried(first):
    transport, seen = replies(first, html(b"<p>ok</p>"))
    waits = []

    body = fetch_page(
        "https://site.example/", resolve=PUBLIC, transport=transport, sleep=waits.append
    )

    assert body == "<p>ok</p>"
    assert len(seen) == 2 and waits == [0.25]


def test_retries_stop_after_three_attempts():
    transport, seen = replies(httpx.Response(503))

    with pytest.raises(FetchError):
        fetch_page("https://site.example/", resolve=PUBLIC, transport=transport, sleep=lambda s: None)

    assert len(seen) == 3


def test_a_refusal_is_not_retried():
    transport, seen = replies(httpx.Response(403))

    with pytest.raises(FetchError):
        fetch_page("https://site.example/", resolve=PUBLIC, transport=transport)

    assert len(seen) == 1


def test_a_wait_longer_than_the_budget_gives_up_at_once():
    transport, seen = replies(httpx.Response(429, headers={"retry-after": "3600"}))
    waits = []

    with pytest.raises(FetchError, match="busy"):
        fetch_page(
            "https://site.example/", resolve=PUBLIC, transport=transport, sleep=waits.append
        )

    assert len(seen) == 1 and waits == []


def test_a_failed_address_falls_back_to_the_next_checked_one():
    transport, seen = replies(httpx.ConnectError("down"), html(b"<p>ok</p>"))
    two = resolver({"site.example": ["93.184.216.34", "93.184.216.35"]})

    fetch_page("https://site.example/", resolve=two, transport=transport, sleep=lambda s: None)

    assert seen == ["93.184.216.34", "93.184.216.35"]


def test_a_host_name_that_cannot_be_encoded_is_an_error_not_a_crash():
    with pytest.raises(FetchError):
        fetch_page("http://" + "a" * 80 + ".com/")
