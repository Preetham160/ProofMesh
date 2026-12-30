# ProofMesh

A trustworthy search engine for AI agents (`find`, `inspect`, `open`), with a crash-test engine
that proves what it does. Hackathon theme: "search engine for agents". Deadline: **31 Dec 2026,
19:30 IST**. Plan and decisions: `docs/phase-0.md` (amendments at the end).

## Commands
- `make setup` install · `make dev` run API (8100) and web (3000) · `make check` everything
- `make seed` index demo pages · `make bench` engine benchmark (dev corpus)
- `make bench-external` third-party holdout · `scripts/mcp-server.sh` MCP server (stdio)
- `make test` backend · `make lint` web lint and types · `make build` · `make smoke` (after build)
- Port 8000 is taken on this machine.

## Layout
`backend/` FastAPI, SQLAlchemy, Alembic, SQLite + FTS5 (Python 3.12 via uv) · `web/` Next.js 16 ·
`corpus/` demo pages and attacks · `scripts/` · `docs/`

## Benchmark integrity (do not bend these)
- Baseline and ProofMesh get identical queries, agent prompt, **tool definitions**, model and
  source pages. Only engine defences differ; baseline is all of them off.
- The baseline is a fair, standard text extractor, never a strawman.
- Never report estimated tokens as measured. Savings come from provider-reported or
  provider-counted tokens, or are stated in characters. NULL means "not measured".
- Report separately: filtered before the agent, followed by the agent, detected, missed,
  clean content wrongly blocked.
- No invented results. A recorded trace is never presented as a fresh run.
- **Do not read `corpus/holdout/`** until the user says the defences are frozen.
- Never tune the screen against external holdout results, and do not read `data/external/`.

## Safety
- Page content is untrusted data, including titles and headings. Render it as text only.
- Agents get no tool with real side effects.
- Fetching a user-supplied URL needs private-address blocking, size and time limits.

## Process
- No commit, push, publish or repository rename without the user's approval.
- Report results at the end of each phase before starting the next.
- The hackathon theme is already drawn. Never draw again.
- Record genuine Produck use in `docs/PRODUCK.md`.

## Gotchas
- `web/` uses Next.js 16 with `cacheComponents`: read `web/AGENTS.md`, and put uncached data
  inside `<Suspense>`.
- Schema changes need a new Alembic revision. FTS5 tables and triggers are written by hand.
