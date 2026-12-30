# ProofMesh

**A trustworthy search engine for AI agents.**

Agents read the web with tools made for people. ProofMesh gives them three calls, `find`,
`inspect` and `open`, and a crash test that checks what those calls let through.

**Status:** foundation only. The API, database, search index schema and status page run.
Search, the defences and the benchmark are not built yet.

## Run it

Needs [uv](https://docs.astral.sh/uv/) and Node.js 20.9 or newer. uv supplies Python 3.12.

```bash
make setup   # install backend and web dependencies
make dev     # migrate, then run the API on :8100 and the web app on :3000
```

Open <http://127.0.0.1:3000>. API reference: <http://127.0.0.1:8100/docs>.

If a port is taken: `API_PORT=8200 WEB_PORT=3200 make dev`.

## Verify it

```bash
make check   # backend tests, web lint and types, production build, end-to-end smoke test
```

## Configuration

Nothing is required yet. See [`.env.example`](.env.example).

## Layout

| Path | Contents |
|---|---|
| `backend/` | FastAPI, SQLAlchemy, Alembic, SQLite with FTS5 |
| `web/` | Next.js, Tailwind, shadcn/ui |
| `scripts/` | Development and smoke-test scripts |
| `docs/` | [Plan and design](docs/phase-0.md), [Produck evidence](docs/PRODUCK.md) |
