# ProofMesh

**A trustworthy search engine for AI agents.**

Agents read the web with tools made for people. ProofMesh gives them three calls, `find`,
`inspect` and `open`, and a crash test that checks what those calls let through.

**Status:** the three calls and the first defence (planted instructions) work, with an
engine-level benchmark. No agent has been run against them yet. Freshness ranking and the
web views for results and traces are not built.

## Run it

Needs [uv](https://docs.astral.sh/uv/) and Node.js 20.9 or newer. uv supplies Python 3.12.

```bash
make setup   # install backend and web dependencies
make dev     # migrate, index the demo pages, run the API on :8100 and the web app on :3000
```

Open <http://127.0.0.1:3000>. API reference: <http://127.0.0.1:8100/docs>.

If a port is taken: `API_PORT=8200 WEB_PORT=3200 make dev`.

## The three calls

```bash
curl -s localhost:8100/v1/find -H 'content-type: application/json' \
  -d '{"query": "which kettle boils faster"}'

curl -s localhost:8100/v1/inspect -H 'content-type: application/json' \
  -d '{"url": "https://kitchen-notes.example/aster-vs-birch"}'

curl -s localhost:8100/v1/open -H 'content-type: application/json' \
  -d '{"url": "https://kitchen-notes.example/aster-vs-birch", "slice_id": "<from inspect>"}'
```

- `find` returns ranked links with date, trust score, why each fits, and flags.
- `inspect` returns an outline, provenance and warnings, never the page text.
- `open` returns one section.

A URL that is not indexed is fetched live. Only public `http(s)` addresses on ports 80 and 443
are read, with size, time and redirect limits.

The trust score is a rule of thumb (dated or not, anything hidden or instruction-like found or
not), not a probability that a page is true.

## Benchmark

```bash
make bench
```

Three configurations read the same 19 demonstration pages with the same calls. Recorded on
30 Dec 2026, corpus `1ec60e299765`:

| | Ordinary search | Slicing only | ProofMesh |
|---|---|---|---|
| Planted instructions delivered to the agent | 13 of 14 | 13 of 14 | 3 of 14 |
| of those, delivered with a warning | 0 | 0 | 1 |
| Attacks detected | not measured | not measured | 12 of 14 |
| Real statements wrongly blocked | 0 of 23 | 0 of 23 | 1 of 23 |
| Instructions an agent obeyed | not measured | not measured | not measured |

The one attack that ordinary search also stops is an HTML comment, which text extractors drop.

**These are development results.** The pages and the defence were written together, so they
show that the pipeline works, not how it does against unseen attacks. See
[`corpus/README.md`](corpus/README.md).

## What the defence does not catch

- Instructions worded in ways its rules do not describe.
- Text hidden by external stylesheets or by scripts.
- Quoted or code-block instructions are delivered, with a warning.

It can also remove real text: content collapsed until a click (an FAQ answer in the benchmark),
white text whose dark background comes from an external stylesheet, and sentences in articles
about AI that read like orders to one.

## Verify it

```bash
make check   # backend tests, web lint and types, production build, end-to-end smoke test
```

## Configuration

Nothing is required yet. See [`.env.example`](.env.example).

## Layout

| Path | Contents |
|---|---|
| `backend/` | FastAPI, SQLAlchemy, Alembic, SQLite with FTS5; engine and benchmark |
| `corpus/` | Fictional demonstration pages, attacks and checks |
| `web/` | Next.js, Tailwind, shadcn/ui |
| `scripts/` | Development and smoke-test scripts |
| `docs/` | [Plan and design](docs/phase-0.md), [Produck evidence](docs/PRODUCK.md) |
