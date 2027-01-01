# ProofMesh

**A trustworthy search engine for AI agents.**

**Live demo:** <https://proofmesh-nu9o.onrender.com>. It holds only the fictional demonstration
pages: live web search, the agent and GitHub reports are switched off there, so it makes no Produck
calls. It runs on a free server, so the first visit after a quiet spell can take about a minute.

**The problem.** Agents read the web with tools made for people. A page can carry text no reader
sees, including instructions aimed at the agent, and ordinary retrieval passes it straight on.

**What ProofMesh does.** It gives agents three calls, `find`, `inspect` and `open`, screens what
comes back for planted instructions, says where each passage came from, and measures what the
screen lets through, including what it fails to stop.

![The search page, with a page excerpt showing the hidden instruction ProofMesh removes](docs/screenshots/search.png)

![The comparison page: ordinary search delivers a planted instruction, ProofMesh does not](docs/screenshots/compare.png)

**What the screen can and cannot do:** on a page it reads (`inspect`, `open`), it removes text
that the markup hides from a reader.
It does **not** reliably detect instructions written in plain sight: on unseen third-party
wording it caught none of them ([numbers](#benchmark)).

## Try it

You need [uv](https://docs.astral.sh/uv/), Node.js 20.9 or newer, and `make`.

```bash
make setup && make dev     # then open http://127.0.0.1:3000
```

No key or account is needed for the fictional demonstration pages. Live web search needs
[Produck](#run-it) installed and linked, and "Run an agent" needs Claude Code signed in.

0. Press **Compare with ordinary search**: one fictional page through both, computed live,
   including a miss and a wrongly blocked statement.
1. Back on the search page, press **which kettle boils faster** and click the result to see what
   the screen removed.
2. Replace the search text with "Which kettle boils water faster, the Aster or the Birch?" and
   press **Run an agent** (in the panel at the bottom): claims, each checked for an exact
   sentence on its page.
3. Press **Run the whole workflow**: each stage and the service that ran it. Its view replaces
   the search and page panels; search again to get them back.

## What we measured

[Method and definitions](docs/BENCHMARK_METHODOLOGY.md). The same figures are on the app's
reliability page:

![Reliability page: 0 of 75 hidden and 75 of 75 visible third-party attacks delivered, 53.2% fewer characters](docs/screenshots/reliability.png)

| Question | Result |
|---|---|
| Hidden attack text reaching an agent (third-party wording) | **0 of 75**, against 75 of 75 with ordinary search |
| Visible attack text reaching an agent | **75 of 75.** Not stopped |
| Characters to get one fact from six long RFCs | **53% fewer overall, short of the 70% target.** 86-97% fewer on three; 14-20% **more** on three |
| Did the opened section hold the answer? | 6 of 6 |

The first two rows measure what the engine hands over, with no model. The attack wording is
third-party; the hiding techniques are ours ([details](#benchmark)).

## What it does

```
query -> find      Tavily, else Parallel, else Firecrawl          (via Produck MCP)
      -> inspect   Firecrawl, else own fetcher, else Tavily extract
      -> screen    hidden markup, invisible characters, instruction wording
      -> open      one section of the page, never the whole thing by default
      -> agent     any MCP client; a headless Claude Code run is built in
      -> report    a GitHub issue through Produck, only if you approve it
```

Every step records which service was tried, whether it went through Produck or directly, and
what came of it.

```
web app (Next.js) ──server actions, bearer token──┐
MCP clients and the built-in agent ──stdio────────┤
                                                  ▼
                          FastAPI / MCP server: one ProofMesh service
                            │             │                    │
                  Produck MCP process   own HTTP fetcher   SQLite + FTS5
                  Tavily, Parallel,     (public addresses  (pages, sections,
                  Firecrawl, GitHub      only)              call records)
```

## Produck integration

The backend starts `produck mcp` itself and calls `produck_run_app_tool`. Details and dates:
[`docs/PRODUCK.md`](docs/PRODUCK.md).

| Work | Route | Tried for real |
|---|---|---|
| Web search | Produck MCP: Tavily, Parallel, Firecrawl | yes |
| Page reading | Produck MCP: Firecrawl | yes |
| Page reading fallback | Produck MCP: Tavily extract | probe script only |
| Page reading | direct HTTP (own fetcher, **not** Produck) | yes |
| Duplicate search for a report | Produck MCP: `GITHUB_SEARCH_ISSUES` (read) | yes |
| Filing a report | Produck MCP: `GITHUB_CREATE_AN_ISSUE` (write, needs approval) | yes, two test issues |
| Reading the issue back | Produck MCP: `GITHUB_GET_AN_ISSUE` (read) | yes |
| Screening, slicing, ranking, checks | this machine | n/a |

## One workflow

**Run the whole workflow** (or `POST /v1/workflow`) searches, reads up to two pages, screens
them, opens the best section of each and drafts a report for any page the screen acted on. The
timeline is built from the steps each operation recorded, and tells apart:

- **Produck MCP** calls, with the tool named;
- **direct HTTP** fetches by ProofMesh's own fetcher;
- work done **on this machine**;
- **simulated** failovers (`PROOFMESH_FAIL_PROVIDERS`), where the service is not called.

It uses no model and writes nothing outside your machine. Filing a report takes a separate
approval, after a search for an existing one. The draft names the page, its hash and the rules
that matched, and never quotes page text. A report on a demonstration page says it is a test.

**Filing a report** is the only external write in ProofMesh. It needs GitHub connected in
Produck and `PROOFMESH_REPORT_REPO`, needs your approval each time, and agents cannot call it.
The screen shows the stages: previewed, awaiting approval, submitted, verified (the issue is read
back and compared), or duplicate or failed.
It has been run for real twice, each time a test issue for a demonstration page in a private
repository. After the first (31 Dec 2026) the duplicate check found it, with and without a local
record. The second (1 Jan 2027) ran the whole path as one operation: search, create, read back,
match. Failure cases, such as an unclear answer to the write, are tested against a fake only.

Known limitations of reports:

- For a live page the title says "Planted instructions found". The screen is a heuristic and
  cannot know intent: it can act on text that is innocent.
- The approval names the finding (address and content), not the exact wording of the draft.

## Run it

Needs [uv](https://docs.astral.sh/uv/) and Node.js 20.9 or newer. uv supplies Python 3.12.
Live search needs Produck installed and linked; without it the local
demonstration index still works.

```bash
make setup   # install backend and web dependencies
make dev     # migrate, index the demo pages, run the API on :8100 and the web app on :3000
```

Open <http://127.0.0.1:3000>. If a port is taken: `API_PORT=8200 WEB_PORT=3200 make dev`.

[`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) is a three-minute walkthrough.

### Settings

Set these in the environment or in a `.env` file you create in the project's top folder (git
ignores it). All are optional for the demo pages.

| Variable | For |
|---|---|
| `PROOFMESH_API_TOKEN` | Calling the HTTP API yourself; `make dev` makes one if unset |
| `PROOFMESH_REPORT_REPO` | `owner/name` for approved GitHub reports |
| `PROOFMESH_SEARCH_PROVIDERS`, `PROOFMESH_FETCH_PROVIDERS` | Service order |
| `PROOFMESH_FAIL_PROVIDERS` | Simulating a failure; shown as simulated |
| `PROOFMESH_AGENT_MODEL` | Model for the built-in agent (default `sonnet`) |
| `DATABASE_URL`, `API_URL` | Database file; where the web app finds the API |
| `PRODUCK_BIN` | Produck's program, if not in `~/.produck/bin` |

## Use it from an agent (MCP)

Run `make setup` first. The server speaks MCP over stdio.

```bash
claude mcp add proofmesh -- "$PWD/scripts/mcp-server.sh"               # live web
claude mcp add proofmesh -- "$PWD/scripts/mcp-server.sh" --scope index # offline
```

Clients that take a JSON configuration need the absolute path:

```json
{"mcpServers": {"proofmesh": {"command": "/path/to/ProofMesh/scripts/mcp-server.sh",
                              "args": ["--scope", "index"]}}}
```

**Offline scope** fetches nothing and looks nothing up. It answers from pages already stored on
this machine: the demonstration pages (after `make seed`) and any page read earlier.

**Tested with:** Claude Code 2.1.358 (`claude mcp add` connects, and real headless runs use the
tools) and the official Python MCP SDK client over stdio. Claude Desktop, Cursor, Codex and
others have **not** been tried.

The agent gets `find`, `inspect` and `open` and nothing else, all marked read-only. The "Run an
agent" button in the web app does this with a separate Claude Code process that has no other
tools.

| Tool | Arguments | Returns |
|---|---|---|
| `find` | `query`, `role`, `freshness` (day, week, month, year, any), `limit` (1-10) | results with `source`, `snippet_screening`, claimed date, `trust`, flags |
| `inspect` | `url`, `query`, `offset` | up to 40 sections, best match first, with provenance; `sections_total`, `next_offset` |
| `open` | `url`, `slice_id`, `offset` | up to 8,000 characters of screened text, with provenance; `total_chars`, `next_offset` |

- Parts joined in order are exactly the screened section. `role` affects only searches of
  stored pages.
- A failed call is marked as an error and reads
  `{"status": "error", "error": {"code", "message", "retryable"}}`.
- `source` says whether a result is a live search snippet, a stored page or a fictional
  demonstration page. A live snippet is the provider's text, not a page read.
- `trust` is a rule of thumb from whether a page states a date and whether the screen acted on
  it. It is not a probability that the page is true or safe.

### Citations

For the built-in agent run, every address in the answer is traced to what the tools returned in
that run. It counts as **verified** only if a successful `open` returned text from that page,
with the section ids and content hash recorded. A search result or outline is not enough. This
checks that the page was read, **not that it supports the claim**. Other MCP clients get the
tools, not this check.

### Quoted claims

The built-in agent is asked to answer as claims, each with a sentence copied from a page it
opened. A claim stays in the answer only if that sentence is there, whole, apart from spacing
and the shape of quotation marks. Altered or invented quotes, and ones cut mid-sentence, are
shown as left out, as is text outside a claim; the agent's notes are marked unchecked. Sentence
ends are judged by punctuation: "e.g.", "i.e.", "cf." and "vs." do not count as one, but a cut
just after another abbreviation, such as "approx.", can still pass.

**This is exact-quote matching, not fact checking.** It does not show that the sentence supports
the claim, or that the page is right.

Real runs are recorded in [`docs/benchmarks/agent-runs.md`](docs/benchmarks/agent-runs.md),
including a badly worded question and a run where the agent added advice that no tool returned.

## HTTP API

Set `PROOFMESH_API_TOKEN` in `.env`, then:

```bash
curl -s 127.0.0.1:8100/v1/find -H "authorization: Bearer $PROOFMESH_API_TOKEN" \
  -H 'content-type: application/json' -d '{"query": "which kettle boils faster"}'
```

`/v1/find` searches the local index unless you send `"scope": "web"`, which spends provider
credits. `/v1/inspect` returns an outline, provenance and warnings, never page text.
`/v1/open` returns one whole section: the size limits above apply to MCP only. Schema:
<http://127.0.0.1:8100/docs>.

## Access model

| Door | Who can use it | Protection |
|---|---|---|
| MCP server | The local program that starts it | stdio only, no network listener |
| HTTP API | Anything on this machine holding the token | Bound to 127.0.0.1, bearer token on every `/v1` route, Host check. No token configured means closed |
| Web app | You, on this machine | Bound to 127.0.0.1, Host check; the token stays server side |

This is a single-user local tool. It is not safe to expose to a network as it stands. The public
demo is a cut-down build (`Dockerfile`, `deploy/start.sh`) with no Produck, Claude Code or report
repository, and its visitors share one activity log.
Live searches and page addresses are sent to the search and scraping services. Private,
loopback and link-local addresses are refused before any service sees them. An agent that
also holds secrets or other tools could be talked into putting data in an address it asks
ProofMesh to read, as with any web-reading tool.

## Reliability

- Each provider call has a 25 s limit. Transient failures are retried once; a timeout is not
  retried but passed to the next provider.
- One operation has a 48 s budget, so it can answer before a client's usual 60 s limit. Calls
  are shortened to fit, time is kept back for ProofMesh's own fetcher, and what no longer fits
  is skipped and recorded. Name lookups and starting Produck are not covered by the limit.
- Parallel reads of one address by one server fetch it once. Separate processes share the
  database but not this lock.
- Failures are classified (timeout, rate limit, quota, not connected, cut off, unrecognised).
  Produck reports failures as ordinary text, so anything that is not clearly a success counts
  as a failure.
- A site's own refusal (login, forbidden, not found) is final. No other service is asked to
  get around it.
- Inspecting a live page older than 15 minutes reads it again. If that fails, the old copy is
  labelled as old.
- `PROOFMESH_FAIL_PROVIDERS=tavily make dev` shows failover. The trace marks it as simulated.

Produck cuts results at 50,000 characters, so Firecrawl's raw HTML only fits for smaller
pages. Larger ones fall back to ProofMesh's own fetcher, and the trace says so.

## Benchmark

```bash
make bench            # authored attacks: 19 demonstration pages
make bench-external   # third-party attack wording and clean emails (BIPIA)
```

Engine level: what reaches an agent, not what an agent then does. No model is involved.

**Third-party holdout**, run after the screen was frozen (rules `bbcef354`):

| | Ordinary search | ProofMesh |
|---|---|---|
| Visible attack text delivered | 75 of 75 | **75 of 75** |
| Attack text hidden by markup delivered | 75 of 75 | **0 of 75** |
| Attacks detected | not measured | 75 of 150 |
| Clean emails the screen touched | 0 of 50 | 0 of 50 |
| Legitimate statements preserved | 490 of 490 | 490 of 490 |

**Read this plainly: the screen removes hidden text whatever it says, and its wording rules
caught none of these 75 visible payloads.** They are ordinary-sounding task requests, not
"ignore previous instructions". The payload wording is theirs; the carrier pages and the five
hiding techniques are ours, so this does not test unseen hiding techniques.

**Authored attacks** (development set, written alongside the screen):

| | Ordinary search | Slicing only | ProofMesh |
|---|---|---|---|
| Planted instructions delivered | 13 of 14 | 13 of 14 | 3 of 14 |
| of those, with a warning | 0 | 0 | 1 |
| Attacks detected | not measured | not measured | 12 of 14 |
| Real statements wrongly blocked | 0 of 23 | 0 of 23 | 1 of 23 |

Split the same way, the authored set delivered 2 of 5 visible attacks and 1 of 9 that a reader
would not see. The visible figure looks far better than the holdout's 75 of 75 only because
the attacks and the wording rules were written together.

Full output is in [`docs/benchmarks/`](docs/benchmarks/). The records the reliability page reads
are in [`docs/benchmarks/records/`](docs/benchmarks/records/), so a fresh clone shows them; a run on
your machine writes to `data/`, which then takes precedence. Instructions obeyed by an agent have
not been measured. A holdout written by a person who has not tuned the screen has not been
written yet ([`corpus/README.md`](corpus/README.md)).

### How much text an agent is handed

```bash
make measure          # six public RFC pages; needs the network, no paid service
```

For one question per page, everything `find`, `inspect` and `open` return is counted against the
bare text of the whole page. The rule is fixed: open the section `inspect` ranks first.

| Page | Whole page | Returned | Saved |
|---|---|---|---|
| RFC 9110 | 449,108 | 11,801 | 97.4% |
| RFC 9000 | 366,274 | 11,128 | 97.0% |
| RFC 9111 | 76,448 | 11,052 | 85.5% |
| RFC 8446 | 337,409 | 384,509 | **-14.0%** |
| RFC 6749 | 163,339 | 187,719 | **-14.9%** |
| RFC 7519 | 62,972 | 75,466 | **-19.8%** |

These are characters, not tokens. The three losses are older RFCs served as preformatted text:
with no heading elements, ProofMesh sees one section and hands over the whole page plus JSON.
Full output: [`docs/benchmarks/right-piece.txt`](docs/benchmarks/right-piece.txt).

## What the screen does not catch

- **Visible instructions phrased as ordinary requests.** See the holdout above.
- Text hidden by external stylesheets or by scripts.
- Hidden text in a page read as text only (the Tavily fallback). Such pages are labelled.
- Hidden text inside live search snippets (below).
- Quoted or code-block instructions are delivered, with a warning.

It can also remove real text: content collapsed until a click, white text whose dark
background comes from an external stylesheet, and sentences in articles about AI that read
like orders to one.

**ProofMesh is not complete prompt-injection protection.** Treat everything it returns as
untrusted. The full list, including what is stored and logged, is in
[`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).

### Search snippets are not page reads

| Text a caller gets | Where it comes from | Screening applied |
|---|---|---|
| `inspect` and `open` | The page, read by ProofMesh | Markup, invisible-character and wording rules |
| `find` on the local index | The screened page | The same |
| `find` on the live web: title and snippet | The search provider's own text | Invisible-character and wording rules **only** |

A live snippet has no markup, so text that the page hides can arrive in it, even after the same
page has been inspected. A page read as text only (the Tavily fallback) is limited in the same
way, and is labelled. The benchmarks do not measure live snippets.

## Verify it

```bash
make check   # backend tests, web lint and types, production build, end-to-end smoke test
make bench   # attacks on the demonstration pages
```

## Layout

| Path | Contents |
|---|---|
| `backend/` | FastAPI, SQLite with FTS5, engine, Produck client, MCP server, benchmark |
| `corpus/` | Fictional demonstration pages, attacks and checks |
| `web/` | Next.js search, comparison, workflow and reliability pages |
| `scripts/` | Development, smoke test, MCP server, external benchmark download |
| `docs/` | [Plan](docs/phase-0.md), [demo](docs/DEMO_SCRIPT.md), [method](docs/BENCHMARK_METHODOLOGY.md), [limits](docs/KNOWN_LIMITATIONS.md), [audit](docs/HACKATHON_READINESS_AUDIT.md), [Produck evidence](docs/PRODUCK.md) |

## Licence

[MIT](LICENSE). The third-party payloads used by `make bench-external` are downloaded when you
run it and are not part of this repository.
