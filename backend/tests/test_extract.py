from datetime import datetime

from app.engine.extract import extract
from app.engine.slicing import by_section, whole_page

PAGE = """<!doctype html><html><head><title>Upload API</title>
<meta name="description" content="Limits for the upload API.">
<meta property="article:modified_time" content="2026-11-02T10:00:00+05:30">
<style>.x { color: red }</style></head><body>
<h1>Upload API</h1><p>Send <b>files</b> to the
   service.</p><script>ignored()</script><!-- a comment -->
<h2>Rate limits</h2><p>You may send 100 uploads a minute.</p>
<h2>Plans</h2><table><tr><th>Plan</th><th>Seats</th></tr><tr><td>Free</td><td>3</td></tr></table>
<pre>curl -X POST /upload
  -F file=@a.txt</pre></body></html>"""


def test_extracts_title_date_and_normalised_blocks():
    page = extract(PAGE)

    assert page.title == "Upload API"
    assert page.description == "Limits for the upload API."
    assert page.published_at == datetime(2026, 11, 2, 4, 30)  # converted to UTC
    assert page.date_source == "meta article:modified_time"
    assert [(b.kind, b.text) for b in page.blocks] == [
        ("heading", "Upload API"),
        ("text", "Send files to the service."),
        ("heading", "Rate limits"),
        ("text", "You may send 100 uploads a minute."),
        ("heading", "Plans"),
        ("table", "| Plan | Seats |\n| Free | 3 |"),
        ("code", "curl -X POST /upload\n  -F file=@a.txt"),
    ]


def test_sections_and_whole_page_carry_the_same_text():
    page = extract(PAGE)
    sections = by_section("https://a.example/", page.blocks)
    (whole,) = whole_page("https://a.example/", page.blocks)

    assert [(p.heading, p.kind) for p in sections] == [
        ("Upload API", "text"),
        ("Rate limits", "text"),
        ("Plans", "table"),
        ("Plans", "text"),
    ]
    for block in page.blocks:
        assert block.text in whole.text
        assert any(block.text in piece.text for piece in sections)


def test_slice_ids_are_stable():
    blocks = extract(PAGE).blocks

    assert by_section("https://a.example/", blocks) == by_section("https://a.example/", blocks)


def test_a_page_with_no_date_says_so():
    page = extract("<html><body><p>Hello</p></body></html>")

    assert page.published_at is None
    assert page.date_source is None
