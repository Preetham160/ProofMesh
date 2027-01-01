# Hackathon readiness audit

31 Dec 2026, from commit `09458fa`, before any change in this pass. Based on reading the code,
`make check` (225 backend tests, lint, types, build, smoke test: all passed) and re-running the
three measurements (all reproduced the recorded figures).

## What works

- `find`, `inspect`, `open` over HTTP, MCP (stdio) and the web app, all through one service, so
  no door skips screening or tracing.
- Hidden-markup, invisible-character and wording screen. Ordinary search is the same engine with
  every defence off, so the comparison is not against a strawman.
- Failover across search and page services, with time budgets and a trace of every attempt.
- One visible workflow (search, read, screen, open, report) built from recorded steps.
- Report to GitHub only on approval of a named finding, after a duplicate search.
- Built-in agent with citation and exact-quote checks.

## Where each thing runs

| Route | What |
|---|---|
| Produck MCP | Tavily, Parallel and Firecrawl search; Firecrawl scrape; Tavily extract; GitHub issue search and creation |
| Direct HTTP | ProofMesh's own page fetcher |
| This machine | Screening, slicing, ranking, local index, citation and quote checks, benchmarks |
| Simulated | Only providers named in `PROOFMESH_FAIL_PROVIDERS`; they are not called and the trace says so |
| Separate process | The demonstration agent: Claude Code, headless, with ProofMesh's three tools |

**Tried against real services** (see [`PRODUCK.md`](PRODUCK.md)): the three searches, Firecrawl
scrape, the own fetcher, GitHub search and one issue creation. **Only in a probe script:** Tavily
extract. **Only against a fake:** every failure path of the GitHub write. All automated tests use
a fake Produck or none.

## Technical weaknesses

1. GitHub searches made by the "Preview a GitHub report" button, and the re-check just before a
   write, were not recorded. The record of external calls was incomplete.
2. A created issue was trusted from the reply's address alone. It was never read back.
3. Benchmark records live in `data/`, which is not committed. On this machine the third-party
   record was missing, so the reliability page showed "not run" for the headline figure.
4. A failed call's reason was visible only as a hover tooltip.

## Product weaknesses

1. **The differentiator had no screen of its own.** Ordinary retrieval against ProofMesh was
   two character counts inside one panel.
2. The first screen did not say why ordinary search is not enough.
3. The agent answer, the last step of the story, was not one of the stages shown.
4. The workflow timeline did not show what each call returned, or which needs approval.
5. A failed request offered no retry.

## Security limitations

See [`KNOWN_LIMITATIONS.md`](KNOWN_LIMITATIONS.md). The largest: visible instructions in unseen
wording are not stopped (75 of 75 on the third-party set). Nothing in this pass changes the
screen, which is frozen.

## Demo risks

- Live search spends Produck credits, varies between runs, and can rank an old page first.
- The agent needs Claude Code signed in and takes tens of seconds.
- The report repository's name appears on screen.
- The demonstration finding already has an issue, so its preview shows "duplicate" and no
  approve button. That is correct behaviour, and the script has to expect it.
- Port 8000 is taken on this machine. The app uses 8100 and 3000.
- A used database shows earlier queries on the reliability page. Record on a fresh one.

## Five improvements, in order

| # | Change | Why a judge cares | Risk |
|---|---|---|---|
| 1 | A comparison page: ordinary extraction beside ProofMesh on one page, computed by the benchmark's own code, including a miss and a false block | Shows the value, and its edge, in seconds | New code calls the frozen runner read-only |
| 2 | Show how every figure was measured; make sure the records exist | Numbers survive questions | None to the figures |
| 3 | GitHub report: read the issue back, record every search, show the stages | The one external write becomes checkable | Changes `report.py`; tested against a fake and, read-only, against the real issue |
| 4 | Workflow timeline: what each call returned, failure reasons, approval | Multi-service work becomes legible | UI only |
| 5 | Headline copy, an "Answer" stage, retry on failed reads | First impression and recovery | UI only; writes are never retried |

Left alone: the screen, slicer, extractor, benchmark code and fixtures; the database schema;
the agent's tools; no new services.

## Outcome (same evening)

All five are done. Checked afterwards:

- `make check` passes, with 10 new backend tests and one new smoke check. No existing test was
  changed.
- The screen, slicer, extractor, benchmark code, fixtures and recorded results are byte for byte
  as before.
- Browser rehearsal on a new database: comparison, search, inspect, open, report preview
  (duplicate, and awaiting approval), agent answer (10 s), workflow on local and live, and the
  reliability page. No issue was created.
- 390, 768 and 1280 px: no horizontal overflow, no console errors. Outage states checked by
  stopping the API.

Still open: no agent comparison of ordinary search against ProofMesh, no person-written holdout,
and create-then-read-back had not run for real as one operation (it did on 1 Jan 2027, see
[PRODUCK.md](PRODUCK.md)).

